<?php

namespace App\Transit;

use Illuminate\Support\Facades\Cache;

/**
 * The latest arrivals from each agency, in the cache. A refresh writes a complete new version
 * and then points at it, so a reader never sees half of one. If a feed stops, the last version
 * stays readable for KEEP_SECONDS and the app says how old it is. Only two versions are kept:
 * the current one, and the one a reader may still be part way through.
 *
 * @phpstan-type Arrival array{string, int, string, int, string}
 * @phpstan-type Trip array{trip: string, line: string, direction: int, headsign: string, stops: list<array{string, int}>, ends?: bool}
 * @phpstan-type LineStatus array{trips: int, late: int, worst: int}
 */
final class LiveStore
{
    private const KEEP_SECONDS = 1200;

    /**
     * @param  array<string, list<Arrival>>  $stops  by stop: line, direction, headsign, time, trip
     * @param  array<string, Trip>  $trips
     * @param  list<Trip>  $rail
     * @param  array<string, LineStatus>  $status  by line
     */
    public function put(string $agency, int $updated, array $stops, array $trips, array $rail, array $status): void
    {
        $version = dechex((int) (microtime(true) * 1000));
        $values = ["transit:live:$agency:$version:rail" => $rail, "transit:live:$agency:$version:status" => $status];

        foreach ($stops as $stop => $arrivals) {
            $values["transit:live:$agency:$version:stop:$stop"] = $arrivals;
        }
        foreach ($trips as $id => $trip) {
            $values["transit:live:$agency:$version:trip:$id"] = $trip;
        }

        $previous = $this->current($agency)['version'] ?? null;
        $keys = array_keys($values);
        $values["transit:live:$agency:$version:keys"] = [$previous, $keys];

        foreach (array_chunk($values, 500, true) as $chunk) {
            Cache::putMany($chunk, self::KEEP_SECONDS + 60);
        }

        Cache::put("transit:live:$agency", ['version' => $version, 'updated' => $updated], self::KEEP_SECONDS);

        if ($previous !== null) {
            $this->forgetBefore($agency, $previous);
        }
    }

    /** Drops the version that `$version` replaced. */
    private function forgetBefore(string $agency, string $version): void
    {
        [$older] = Cache::get("transit:live:$agency:$version:keys") ?? [null];
        if ($older === null) {
            return;
        }

        [, $keys] = Cache::get("transit:live:$agency:$older:keys") ?? [null, []];
        foreach (array_chunk($keys, 500) as $chunk) {
            Cache::deleteMultiple($chunk);
        }
        Cache::forget("transit:live:$agency:$older:keys");
    }

    /** When the agency's own data was made, or null when there is nothing recent. */
    public function updated(string $agency): ?int
    {
        return $this->current($agency)['updated'] ?? null;
    }

    /**
     * @param  list<string>  $stops
     * @return array<string, list<Arrival>>
     */
    public function arrivals(string $agency, array $stops): array
    {
        $version = $this->current($agency)['version'] ?? null;
        if ($version === null || $stops === []) {
            return [];
        }

        $keys = [];
        foreach ($stops as $stop) {
            $keys["transit:live:$agency:$version:stop:$stop"] = $stop;
        }

        $found = [];
        foreach (Cache::many(array_keys($keys)) as $key => $arrivals) {
            $found[$keys[$key]] = $arrivals ?? [];
        }

        return $found;
    }

    /** @return Trip|null */
    public function trip(string $agency, string $trip): ?array
    {
        return $this->read($agency, "trip:$trip");
    }

    /** @return list<Trip> */
    public function rail(string $agency): array
    {
        return $this->read($agency, 'rail') ?? [];
    }

    /** @return array<string, LineStatus> */
    public function status(string $agency): array
    {
        return $this->read($agency, 'status') ?? [];
    }

    private function read(string $agency, string $what): mixed
    {
        $version = $this->current($agency)['version'] ?? null;

        return $version === null ? null : Cache::get("transit:live:$agency:$version:$what");
    }

    /** @return array{version: string, updated: int}|null */
    private function current(string $agency): ?array
    {
        return Cache::get("transit:live:$agency");
    }
}
