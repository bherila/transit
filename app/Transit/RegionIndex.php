<?php

namespace App\Transit;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

/** A region's lines and stops as compact JSON, built once per timetable import. */
final class RegionIndex
{
    public static function json(Region $region): string
    {
        return Cache::rememberForever("transit:index:{$region->key}", fn (): string => json_encode(self::build($region), JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
    }

    /** @return array<string, mixed> */
    private static function build(Region $region): array
    {
        $agencies = array_keys($region->agencies);
        $lines = [];
        $position = [];

        foreach (DB::table('transit_lines')->whereIn('agency', $agencies)->orderBy('agency')->orderBy('code')->get() as $line) {
            $position["{$line->agency}:{$line->code}"] = count($lines);
            $lines[] = [
                'agency' => $line->agency, 'code' => $line->code, 'name' => $line->name, 'color' => $line->color,
                'text' => $line->text_color, 'mode' => (int) $line->mode, 'headsigns' => json_decode($line->headsigns),
            ];
        }

        $serves = [];
        foreach (DB::table('transit_line_stops')->select('agency', 'stop', 'line', 'direction')->whereIn('agency', $agencies)->orderBy('id')->get() as $row) {
            // Even for direction 0 and odd for direction 1, to keep the file small.
            $serves["{$row->agency}:{$row->stop}"][] = $position["{$row->agency}:{$row->line}"] * 2 + (int) $row->direction;
        }

        $stops = [];
        foreach (DB::table('transit_stops')->whereIn('agency', $agencies)->orderBy('id')->get() as $stop) {
            $id = "{$stop->agency}:{$stop->stop}";
            $stops[] = [$id, $stop->name, (float) $stop->latitude, (float) $stop->longitude, $serves[$id] ?? []];
        }

        return [
            'region' => $region->key,
            'name' => $region->name,
            'timezone' => $region->timezone,
            'credit' => $region->credit,
            'agencies' => array_map(fn (Agency $agency): string => $agency->name, $region->agencies),
            'lines' => $lines,
            'stops' => $stops,
        ];
    }
}
