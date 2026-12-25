<?php

namespace App\Transit;

use App\Transit\Gtfs\RealtimeFeed;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use UnexpectedValueException;

/** Fetches a live feed when it is due and turns it into what the app reads (LiveStore). */
final readonly class FeedRefresher
{
    /** Bus, in GTFS route types. Every other mode is saved whole for use without a connection. */
    private const BUS = 3;

    /** A trip counts towards its line's status if it reaches its next stop this soon. */
    private const STATUS_WINDOW_SECONDS = 900;

    private const LATE_SECONDS = 300;

    public function __construct(private SourceClient $client, private LiveStore $store) {}

    /** @return int|null the trips read, or null if the feed was not due */
    public function refresh(Agency $agency): ?int
    {
        if (! $this->due($agency->key, $agency->refreshSeconds)) {
            return null;
        }

        return $this->store($agency, RealtimeFeed::decode($this->client->get($agency->feed, $agency->feedSource)));
    }

    public function refreshAlerts(Region $region): ?int
    {
        if ($region->alerts === null || ! $this->due("alerts:{$region->key}", $region->alerts['refresh_seconds'])) {
            return null;
        }

        $feed = RealtimeFeed::decode($this->client->get($region->alerts['url'], $region->alerts['source']));

        return ServiceAlerts::store($region, $feed);
    }

    public function store(Agency $agency, RealtimeFeed $feed): int
    {
        $now = now()->getTimestamp();
        if ($feed->timestamp > $now + LiveStore::MAX_CLOCK_SKEW) {
            throw new UnexpectedValueException('The feed is dated in the future.');
        }
        $known = $this->trips($agency, array_column($feed->trips, 'trip'));
        $stopIds = DB::table('transit_stops')->where('agency', $agency->key)->pluck('stop', 'feed_stop');
        $rail = DB::table('transit_lines')->where('agency', $agency->key)->where('mode', '!=', self::BUS)->pluck('mode', 'code');

        $stops = [];
        $trips = [];
        $railTrips = [];
        $status = [];

        foreach ($feed->trips as $update) {
            $trip = $known[$update['trip']] ?? null;
            if ($trip === null || $update['canceled']) {
                continue;
            }

            $calls = [];
            $next = null;
            foreach ($update['stops'] as $call) {
                $stop = $stopIds[$call['stop']] ?? null;
                if ($stop === null || $call['time'] < $now - 60) {
                    continue;
                }

                $calls[] = [$stop, $call['time']];
                $next ??= $call;
            }

            if ($next === null) {
                continue;
            }

            // A feed may list only part of a trip, so the timetable says whether this is where it ends.
            $lastStop = $trip['last_stop'];
            unset($trip['last_stop']);
            $ends = $lastStop === null || $calls[count($calls) - 1][0] === $lastStop;

            $trips[$update['trip']] = ['trip' => $update['trip'], ...$trip, 'stops' => $calls, 'ends' => $ends];
            if (isset($rail[$trip['line']])) {
                $railTrips[] = $trips[$update['trip']];
            }

            // Nobody waits for it where it ends.
            foreach ($ends ? array_slice($calls, 0, -1) : $calls as [$stop, $time]) {
                $stops[$stop][] = [$trip['line'], $trip['direction'], $trip['headsign'], $time, $update['trip']];
            }

            if ($next['time'] <= $now + self::STATUS_WINDOW_SECONDS) {
                $delay = $next['delay'] ?? 0;
                $line = $status[$trip['line']] ?? ['trips' => 0, 'late' => 0, 'worst' => 0];
                $status[$trip['line']] = [
                    'trips' => $line['trips'] + 1,
                    'late' => $line['late'] + ($delay >= self::LATE_SECONDS ? 1 : 0),
                    'worst' => max($line['worst'], $delay),
                ];
                if ($next['delay'] === null || isset($line['unknown'])) {
                    $status[$trip['line']]['unknown'] = true;
                }
            }
        }

        foreach ($stops as &$arrivals) {
            usort($arrivals, fn (array $a, array $b): int => $a[3] <=> $b[3]);
        }
        unset($arrivals);

        $this->store->put($agency->key, $feed->timestamp, $stops, $trips, $railTrips, $status);

        return count($trips);
    }

    /**
     * @param  list<string>  $ids
     * @return array<string, array{line: string, direction: int, headsign: string, last_stop: string|null}>
     */
    private function trips(Agency $agency, array $ids): array
    {
        $trips = [];
        foreach (array_chunk(array_values(array_unique($ids)), 500) as $chunk) {
            $rows = DB::table('transit_trips')->where('agency', $agency->key)->whereIn('trip', $chunk)->get(['trip', 'line', 'direction', 'headsign', 'last_stop']);
            foreach ($rows as $row) {
                $trips[$row->trip] = ['line' => $row->line, 'direction' => (int) $row->direction, 'headsign' => $row->headsign, 'last_stop' => $row->last_stop];
            }
        }

        return $trips;
    }

    /** When a feed is next read, for phones to ask just after. */
    public static function next(Agency $agency): int
    {
        return (int) Cache::get("transit:fetched:{$agency->key}", 0) + Activity::interval($agency->refreshSeconds);
    }

    /** Claims the next fetch. The five seconds let a job that runs slightly early still count. */
    private function due(string $feed, int $seconds): bool
    {
        $now = now()->getTimestamp();
        $last = (int) Cache::get("transit:fetched:$feed", 0);

        // The claim stops the schedule and a waking request from reading the same feed at once.
        if ($now - $last < Activity::interval($seconds) - 5 || ! Cache::add("transit:claim:$feed", true, 20)) {
            return false;
        }

        // Recorded before the fetch, so a feed that is down is not asked again any sooner.
        Cache::put("transit:fetched:$feed", $now, 86400);

        return true;
    }
}
