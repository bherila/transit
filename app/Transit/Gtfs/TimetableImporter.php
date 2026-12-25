<?php

namespace App\Transit\Gtfs;

use App\Transit\Agency;
use Generator;
use Illuminate\Support\Facades\DB;
use RuntimeException;
use ZipArchive;

/** Replaces one agency's stops, lines and trips from its GTFS zip, in one transaction. */
final class TimetableImporter
{
    private const ROWS_PER_INSERT = 500;

    /** @return array{lines: int, stops: int, trips: int, line_stops: int} */
    public function import(Agency $agency, string $zip, ?string $stopCodesZip = null): array
    {
        $feedStops = [];
        if ($stopCodesZip !== null) {
            foreach ($this->rows($stopCodesZip, 'stops.txt') as $row) {
                $feedStops[$row['stop_code'] ?? ''] = $row['stop_id'];
            }
        }

        $lines = [];
        $lineOfRoute = [];
        foreach ($this->rows($zip, 'routes.txt') as $row) {
            $short = trim($row['route_short_name'] ?? '');
            $line = $agency->line($row['route_id']);
            $lineOfRoute[$row['route_id']] = $line;
            $color = $this->color($row['route_color'] ?? '', '5B6670');
            $lines[$line] ??= [
                'agency' => $agency->key,
                'code' => $line,
                // Two directions published as two routes have two names; the line needs one.
                'name' => $line !== $row['route_id'] ? "$line Line" : $this->title(trim($row['route_long_name'] ?? '') ?: $short ?: $line),
                'color' => $color,
                'text_color' => $this->readableOn($color),
                'mode' => (int) ($row['route_type'] ?? 3),
            ];
        }

        $trips = [];
        $directions = [];
        $patterns = [];
        $headsigns = [];
        foreach ($this->rows($zip, 'trips.txt') as $row) {
            $line = $lineOfRoute[$row['route_id']] ?? null;
            if ($line === null) {
                continue;
            }

            $direction = (int) ($row['direction_id'] ?? 0) === 1 ? 1 : 0;
            $headsign = $this->title(trim($row['trip_headsign'] ?? '')) ?: $lines[$line]['name'];
            $service = $row['service_id'] ?? '';
            $directions[$row['trip_id']] = $patterns[$line][$direction][$service] ??= [$line, $direction, $service];
            $trips[] = ['agency' => $agency->key, 'trip' => $row['trip_id'], 'line' => $line, 'direction' => $direction, 'headsign' => $headsign, 'last_stop' => null];
        }

        $calendar = [];
        foreach ($this->rows($zip, 'calendar.txt', optional: true) as $row) {
            $calendar[$row['service_id']]['week'] = $row;
        }
        foreach ($this->rows($zip, 'calendar_dates.txt', optional: true) as $row) {
            $calendar[$row['service_id']]['dates'][$row['date']] = $row['exception_type'] === '1';
        }

        $packedTimes = [];
        $served = [];
        $last = [];
        foreach ($this->rows($zip, 'stop_times.txt', ['trip_id', 'stop_id', 'stop_sequence', 'departure_time', 'pickup_type']) as $row) {
            $trip = $directions[$row['trip_id']] ?? null;
            if ($trip !== null) {
                $served[$row['stop_id']][$trip[0]][$trip[1]] = true;
                $sequence = (int) ($row['stop_sequence'] ?? 0);
                // Hold back the highest sequence, even for unsorted trips. Only a stop
                // with a later stop on that trip can have a boardable departure.
                $candidate = [$sequence, $row['stop_id'], ($row['pickup_type'] ?? '0') === '1' ? '' : ($row['departure_time'] ?? '')];
                $previous = $last[$row['trip_id']] ?? null;
                if ($previous === null || $sequence >= $previous[0]) {
                    $last[$row['trip_id']] = $candidate;
                    $candidate = $previous;
                }
                if ($candidate !== null && $candidate[2] !== '' && isset($calendar[$trip[2]])) {
                    $parts = explode(':', $candidate[2]);
                    if (count($parts) === 3) {
                        $seconds = (int) $parts[0] * 3600 + (int) $parts[1] * 60 + (int) $parts[2];
                        // Four bytes per departure while streaming millions of stop times.
                        $packedTimes[$candidate[1]][$trip[0]][$trip[1]][$trip[2]] ??= '';
                        $packedTimes[$candidate[1]][$trip[0]][$trip[1]][$trip[2]] .= pack('N', $seconds);
                    }
                }
            }
        }

        unset($directions, $patterns);
        foreach ($trips as &$trip) {
            $trip['last_stop'] = $last[$trip['trip']][1] ?? null;
        }
        unset($trip, $last);

        $stops = [];
        $lineStops = [];
        foreach ($this->rows($zip, 'stops.txt') as $row) {
            $id = $row['stop_id'];
            if (! isset($served[$id])) {
                continue;
            }

            $stops[] = [
                'agency' => $agency->key,
                'stop' => $id,
                'feed_stop' => $feedStops[$row['stop_code'] ?? ''] ?? $id,
                'name' => trim($row['stop_name']),
                'latitude' => round((float) $row['stop_lat'], 6),
                'longitude' => round((float) $row['stop_lon'], 6),
            ];

            foreach ($served[$id] as $line => $ways) {
                foreach (array_keys($ways) as $direction) {
                    $departures = [];
                    foreach ($packedTimes[$id][$line][$direction] ?? [] as $service => $packed) {
                        $offsets = unpack('N*', $packed) ?: [];
                        sort($offsets, SORT_NUMERIC);
                        $departures[$service] = $offsets;
                    }
                    $lineStops[] = ['agency' => $agency->key, 'line' => (string) $line, 'direction' => $direction, 'stop' => $id, 'departures' => json_encode((object) $departures, JSON_THROW_ON_ERROR)];
                }
            }
            unset($packedTimes[$id]);
        }

        unset($served, $packedTimes);
        $names = array_column($stops, 'name', 'stop');
        foreach ($trips as &$trip) {
            $name = $names[$trip['last_stop'] ?? ''] ?? null;
            if ($agency->lastStopNames !== null && $name !== null) {
                $trip['headsign'] = $agency->lastStopNames[$name] ?? $name;
            }
            $headsigns[$trip['line']][$trip['direction']][$trip['headsign']] = ($headsigns[$trip['line']][$trip['direction']][$trip['headsign']] ?? 0) + 1;
        }
        unset($trip);

        $lines = array_values(array_filter($lines, fn (array $line): bool => isset($headsigns[$line['code']])));
        foreach ($lines as &$line) {
            $line['headsigns'] = json_encode((object) array_map(function (array $counts): string {
                arsort($counts);

                return (string) array_key_first($counts);
            }, $headsigns[$line['code']]), JSON_THROW_ON_ERROR);
        }
        unset($line);

        if ($lines === [] || $stops === [] || $trips === []) {
            throw new RuntimeException("The {$agency->name} timetable has no lines, stops or trips.");
        }

        DB::transaction(function () use ($agency, $zip, $lines, $stops, $trips, $lineStops, $calendar): void {
            foreach (['transit_lines' => $lines, 'transit_stops' => $stops, 'transit_trips' => $trips, 'transit_line_stops' => $lineStops] as $table => $rows) {
                DB::table($table)->where('agency', $agency->key)->delete();
                foreach (array_chunk($rows, self::ROWS_PER_INSERT) as $chunk) {
                    DB::table($table)->insert($chunk);
                }
            }

            DB::table('transit_imports')->updateOrInsert(
                ['agency' => $agency->key],
                ['calendar' => json_encode($calendar, JSON_THROW_ON_ERROR), 'version' => substr((string) hash_file('sha256', $zip), 0, 16), 'imported_at' => now()],
            );
        });

        return ['lines' => count($lines), 'stops' => count($stops), 'trips' => count($trips), 'line_stops' => count($lineStops)];
    }

    /**
     * @param  list<string>|null  $only  the columns to read, for a file with millions of rows
     * @return Generator<int, array<string, string>>
     */
    private function rows(string $path, string $file, ?array $only = null, bool $optional = false): Generator
    {
        $zip = new ZipArchive;
        if ($zip->open($path) !== true) {
            throw new RuntimeException('The timetable is not a zip file.');
        }

        if ($optional && $zip->locateName($file) === false) {
            $zip->close();

            return;
        }

        $stream = $zip->getStream($file);
        if ($stream === false) {
            throw new RuntimeException("The timetable has no $file.");
        }

        try {
            $header = fgetcsv($stream, escape: '');
            if ($header === false) {
                throw new RuntimeException("The timetable's $file is empty.");
            }

            $header[0] = (string) preg_replace('/^\xEF\xBB\xBF/', '', (string) $header[0]);
            $columns = array_flip(array_map(fn (?string $name): string => trim((string) $name), $header));
            if ($only !== null) {
                $columns = array_intersect_key($columns, array_flip($only));
            }

            while (($row = fgetcsv($stream, escape: '')) !== false) {
                $values = [];
                foreach ($columns as $name => $index) {
                    $values[$name] = (string) ($row[$index] ?? '');
                }

                yield $values;
            }
        } finally {
            fclose($stream);
            $zip->close();
        }
    }

    /** Muni publishes some names in capitals: "OCEAN VIEW" reads better as "Ocean View". */
    private function title(string $name): string
    {
        return preg_match('/[a-z]/', $name) === 1 || preg_match('/[A-Z]{4}/', $name) !== 1
            ? $name
            : (string) preg_replace_callback('/\d(St|Nd|Rd|Th)\b/', fn (array $m): string => strtolower($m[0]), mb_convert_case($name, MB_CASE_TITLE));
    }

    private function color(string $color, string $default): string
    {
        return preg_match('/^[0-9a-f]{6}$/i', $color) === 1 ? strtoupper($color) : $default;
    }

    /** White where it is readable at badge size (3:1), else black: published text colours often are not. */
    private function readableOn(string $color): string
    {
        $luminance = 0.0;
        foreach ([0.2126, 0.7152, 0.0722] as $index => $weight) {
            $channel = hexdec(substr($color, $index * 2, 2)) / 255;
            $luminance += $weight * ($channel <= 0.04045 ? $channel / 12.92 : (($channel + 0.055) / 1.055) ** 2.4);
        }

        return 1.05 / ($luminance + 0.05) >= 3 ? 'FFFFFF' : '000000';
    }
}
