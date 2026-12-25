<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\LiveTimesRequest;
use App\Transit\Activity;
use App\Transit\Agency;
use App\Transit\FeedRefresher;
use App\Transit\LiveStore;
use App\Transit\Region;
use App\Transit\RegionIndex;
use App\Transit\ServiceAlerts;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * What the app reads. Everything comes from the cache or the imported timetable; no request
 * here reaches an agency. The phone works out what is nearby from the index, so its location
 * is never sent.
 */
final class TransitController extends Controller
{
    public function __construct(private readonly LiveStore $live) {}

    /** Every stop and line in the region. It changes when a timetable is imported. */
    public function index(Request $request, string $region): Response
    {
        $json = RegionIndex::json($this->region($region));
        $response = new Response($json, 200, ['Content-Type' => 'application/json']);
        $response->setEtag(hash('xxh128', $json))->setPublic()->setMaxAge(3600);
        $response->isNotModified($request);

        return $response;
    }

    /** Arrivals at the stops asked for. */
    public function live(LiveTimesRequest $request, string $region): JsonResponse
    {
        $region = $this->region($region);
        $snapshot = $this->live->snapshot($region);
        $stops = [];
        foreach ($request->byAgency() as $agency => $ids) {
            if (isset($region->agencies[$agency])) {
                foreach ($snapshot->arrivals($agency, $ids) as $stop => $arrivals) {
                    $stops["$agency:$stop"] = $arrivals;
                }
            }
        }

        return $this->answer($region, $snapshot, ['stops' => (object) $stops]);
    }

    /** Every train, tram and cable car, with its remaining stops: the copy kept for offline use. */
    public function rail(string $region): JsonResponse
    {
        $region = $this->region($region);
        $snapshot = $this->live->snapshot($region);

        // `ends` is missing from what an earlier release cached, until the next refresh.
        return $this->answer($region, $snapshot, ['trips' => (object) array_map(
            fn (array $trips): array => array_map(fn (array $t): array => [$t['trip'], $t['line'], $t['direction'], $t['headsign'], $t['stops'], $t['ends'] ?? true], $trips),
            array_filter(array_map(fn ($agency): array => $snapshot->rail($agency->key), $region->agencies)),
        )]);
    }

    /** A monitor must never call answer(): doing so keeps every feed at full speed. */
    public function health(string $region): JsonResponse
    {
        $now = now()->getTimestamp();
        $unhealthy = [];
        foreach ($this->region($region)->agencies as $agency) {
            $updated = $this->live->updated($agency->key);
            // Allow an idle poll plus five minutes of upstream lag and scheduler jitter.
            // Check the producer's timestamp even when the feed has no trips overnight.
            if ($updated === null || $updated < $now - Activity::IDLE_REFRESH_SECONDS - 300 || $updated > $now + LiveStore::MAX_CLOCK_SKEW) {
                $unhealthy[] = $agency->key;
            }
        }

        $ok = $unhealthy === [];

        return response()->json(['ok' => $ok, 'unhealthy' => $unhealthy], $ok ? 200 : 503)
            ->header('Cache-Control', 'no-store');
    }

    /** One vehicle's remaining stops. */
    public function trip(string $region, string $agency, string $trip): JsonResponse
    {
        $region = $this->region($region);
        $snapshot = $this->live->snapshot($region);
        abort_unless(isset($region->agencies[$agency]), 404);
        $found = $snapshot->trip($agency, $trip);
        abort_if($found === null, 404);

        return $this->answer($region, $snapshot, ['trip' => $found]);
    }

    /** How the lines asked for are running, wherever the person is. */
    public function status(LiveTimesRequest $request, string $region): JsonResponse
    {
        $region = $this->region($region);
        $snapshot = $this->live->snapshot($region);
        $alerts = ServiceAlerts::active($region);
        $lines = [];

        foreach ($request->byAgency() as $agency => $codes) {
            if (! isset($region->agencies[$agency])) {
                continue;
            }

            $running = $snapshot->status($agency);
            foreach ($codes as $code) {
                $lines["$agency:$code"] = [
                    'running' => $running[$code] ?? null,
                    'alerts' => array_values(array_map(
                        fn (array $a): array => [...array_intersect_key($a, array_flip(['severe', 'title', 'text', 'url'])), 'at_stops' => $a['stops'] !== []],
                        array_filter($alerts, fn (array $a): bool => $a['agency'] === $agency
                            && ($a['lines'] === [] ? $a['stops'] === [] : in_array($code, $a['lines'], true))),
                    )),
                ];
            }
        }

        return $this->answer($region, $snapshot, ['lines' => (object) $lines]);
    }

    private function region(string $key): Region
    {
        return Region::find($key) ?? abort(404);
    }

    /** @param  array<string, mixed>  $data */
    private function answer(Region $region, LiveStore $snapshot, array $data): JsonResponse
    {
        Activity::seen();

        return response()->json([
            'now' => now()->getTimestamp(),
            // Phones ask again just after the server has something new.
            'next' => min([PHP_INT_MAX, ...array_values(array_map(FeedRefresher::next(...), $region->agencies))]),
            'updated' => array_map(fn (Agency $agency): ?int => $snapshot->updated($agency->key), $region->agencies),
            'stale' => array_map(fn (Agency $agency): int => $agency->staleSeconds(), $region->agencies),
            ...$data,
        ])->header('Cache-Control', 'no-store');
    }
}
