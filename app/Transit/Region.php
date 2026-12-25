<?php

namespace App\Transit;

final readonly class Region
{
    /**
     * @param  array{float, float, float, float}  $bounds  south, west, north, east
     * @param  array{text: string, url: string}  $credit
     * @param  array{source: string|null, url: string, refresh_seconds: int}|null  $alerts
     * @param  array<string, Agency>  $agencies
     */
    public function __construct(
        public string $key,
        public string $name,
        public string $timezone,
        public array $bounds,
        public array $credit,
        public ?array $alerts,
        public array $agencies,
    ) {}

    /** @return array<string, self> */
    public static function all(): array
    {
        /** @var array<string, array<string, mixed>> $regions */
        $regions = config('transit.regions');

        $all = [];
        foreach ($regions as $key => $config) {
            $all[$key] = self::fromConfig($key, $config);
        }

        return $all;
    }

    public static function find(string $key): ?self
    {
        return self::all()[$key] ?? null;
    }

    /** @param  array<string, mixed>  $config */
    private static function fromConfig(string $key, array $config): self
    {
        $agencies = [];
        foreach ($config['agencies'] as $id => $agency) {
            $agencies[$id] = new Agency(
                key: $id,
                name: $agency['name'],
                source: $agency['source'] ?? null,
                timetable: $agency['timetable'],
                stopCodes: $agency['stop_codes'] ?? null,
                feed: $agency['feed'],
                feedSource: array_key_exists('feed_source', $agency) ? $agency['feed_source'] : ($agency['source'] ?? null),
                refreshSeconds: $agency['refresh_seconds'],
                lineSuffix: $agency['line_suffix'] ?? null,
                lastStopNames: $agency['last_stop_names'] ?? null,
            );
        }

        return new self($key, $config['name'], $config['timezone'], $config['bounds'], $config['credit'], $config['alerts'] ?? null, $agencies);
    }
}
