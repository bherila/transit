<?php

namespace App\Transit;

use App\Transit\Gtfs\RealtimeFeed;
use Illuminate\Support\Facades\Cache;

/**
 * Service alerts for a region's agencies, kept in the cache and filtered to those in force.
 *
 * @phpstan-type StoredAlert array{agency: string, lines: list<string>, stops: list<string>, severe: bool, title: string, text: string, url: string, periods: list<array{start: int, end: int}>}
 */
final class ServiceAlerts
{
    private const KEEP_SECONDS = 7200;

    /** GTFS effects that change whether or when a line runs: none, reduced, delayed. */
    private const SEVERE_EFFECTS = [1, 2, 3];

    /** Standing notices that only point at a web page, such as "Visit example.com/elevators for info". */
    private const POINTER = '/\bvisit:?\s+\S+\.(com|org|gov)\b/i';

    public static function store(Region $region, RealtimeFeed $feed): int
    {
        $alerts = [];

        foreach ($feed->alerts as $alert) {
            $lines = [];
            $stops = [];
            foreach ($alert['entities'] as $entity) {
                // 511 writes a route as "SF:J" and names the agency separately or not at all.
                [$prefix, $route] = str_contains($entity['route'], ':') ? explode(':', $entity['route'], 2) : ['', $entity['route']];
                $agency = $region->agencies[$entity['agency'] ?: $prefix] ?? null;
                if ($agency === null) {
                    continue;
                }

                $lines[$agency->key] ??= [];
                $stops[$agency->key] ??= [];
                if ($route !== '') {
                    $lines[$agency->key][$agency->line($route)] = true;
                }
                if ($entity['stop'] !== '') {
                    $stops[$agency->key][$entity['stop']] = true;
                }
            }

            $title = self::clean($alert['header']);
            $text = self::clean($alert['description']);
            if (! in_array($alert['effect'], self::SEVERE_EFFECTS, true) && mb_strlen($title) < 90 && preg_match(self::POINTER, $title) === 1) {
                continue;
            }

            foreach (array_keys($lines) as $agency) {
                $alerts[] = [
                    'agency' => $agency,
                    'lines' => array_map(strval(...), array_keys($lines[$agency])),
                    'stops' => array_map(strval(...), array_keys($stops[$agency])),
                    'severe' => $stops[$agency] === [] && (in_array($alert['effect'], self::SEVERE_EFFECTS, true) || preg_match('/\b(delay|no service|suspended|shut ?down)/i', "$title $text") === 1),
                    'title' => $title,
                    'text' => $text === $title ? '' : $text,
                    'url' => str_starts_with($alert['url'], 'http') ? $alert['url'] : '',
                    'periods' => $alert['periods'],
                ];
            }
        }

        Cache::put("transit:alerts:{$region->key}", $alerts, self::KEEP_SECONDS);

        return count($alerts);
    }

    /** @return list<StoredAlert> */
    public static function active(Region $region): array
    {
        $now = now()->getTimestamp();
        /** @var list<StoredAlert> $alerts */
        $alerts = Cache::get("transit:alerts:{$region->key}", []);

        return array_values(array_filter($alerts, function (array $alert) use ($now): bool {
            foreach ($alert['periods'] as $period) {
                if ($period['start'] <= $now && ($period['end'] === 0 || $period['end'] >= $now)) {
                    return true;
                }
            }

            return $alert['periods'] === [];
        }));
    }

    private static function clean(string $text): string
    {
        return trim((string) preg_replace('/\s+/u', ' ', $text));
    }
}
