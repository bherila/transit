<?php

namespace Tests\Support;

use App\Transit\Agency;
use App\Transit\Gtfs\TimetableImporter;
use App\Transit\Region;
use ZipArchive;

/** Small GTFS timetables, and an encoder for the GTFS-realtime messages the app reads. */
final class TransitFixtures
{
    public static function region(): Region
    {
        return Region::find('bay-area') ?? throw new \LogicException('No region.');
    }

    public static function agency(string $key): Agency
    {
        return self::region()->agencies[$key];
    }

    /** Muni's J (tram) and 14 (bus), and BART's Yellow line published as two routes. */
    public static function importAll(): void
    {
        $importer = new TimetableImporter;

        $importer->import(self::agency('SF'), self::zip([
            'routes.txt' => "\xEF\xBB\xBFroute_id,route_short_name,route_long_name,route_color,route_type\nJ,J,CHURCH,A96614,0\n14,14,MISSION & 24TH,005B95,3\nX,X,NEVER RUNS,,3\n",
            'trips.txt' => "route_id,trip_id,trip_headsign,direction_id\nJ,j1,Balboa Park,0\nJ,j2,Embarcadero Station,1\n14,b1,\"Ferry, Plaza\",1\n",
            'stops.txt' => "stop_id,stop_code,stop_name,stop_lat,stop_lon\ns1,s1,Church St & 24th St,37.7516,-122.4274\ns2,s2,Church St & 30th St,37.7422,-122.4266\ns3,s3,Mission St & 24th St,37.7522,-122.4186\ns9,s9,Closed,37.7,-122.4\n",
            'stop_times.txt' => "trip_id,arrival_time,departure_time,stop_id,stop_sequence\nj1,08:00:00,08:00:00,s1,1\nj1,08:05:00,08:05:00,s2,2\nj2,08:00:00,08:00:00,s2,1\nj2,08:05:00,08:05:00,s1,2\nb1,08:00:00,08:00:00,s3,1\nb1,08:09:00,08:09:00,s1,2\n",
        ]));

        $importer->import(self::agency('BA'), self::zip([
            'routes.txt' => "route_id,route_short_name,route_long_name,route_color,route_type\nYellow-N,Yellow-N,Millbrae to Antioch,FFFF33,1\nYellow-S,Yellow-S,Antioch to Millbrae,FFFF33,1\n",
            'trips.txt' => "route_id,trip_id,trip_headsign,direction_id\nYellow-N,y1,Antioch,0\nYellow-S,y2,SFO,1\n",
            'stops.txt' => "stop_id,stop_code,stop_name,stop_lat,stop_lon\n901,901,24th St Mission,37.7523,-122.4184\n902,902,16th St Mission,37.7651,-122.4197\n",
            'stop_times.txt' => "trip_id,stop_id\ny1,901\ny1,902\ny2,902\ny2,901\n",
        ]), self::zip(['stops.txt' => "stop_id,stop_code,stop_name,stop_lat,stop_lon\nM20-1,901,24th St Mission,0,0\nM10-1,902,16th St Mission,0,0\n"]));
    }

    /** @param  array<string, string>  $files */
    public static function zip(array $files): string
    {
        $path = (string) tempnam(sys_get_temp_dir(), 'gtfs-test');
        $zip = new ZipArchive;
        $zip->open($path, ZipArchive::OVERWRITE);
        foreach ($files as $name => $contents) {
            $zip->addFromString($name, $contents);
        }
        $zip->close();

        return $path;
    }

    /** @param  list<string>  $entities */
    public static function feed(int $timestamp, array $entities): string
    {
        $data = self::bytes(1, self::bytes(1, '2.0').self::number(3, $timestamp));
        foreach ($entities as $index => $entity) {
            $data .= self::bytes(2, self::bytes(1, "e$index").$entity);
        }

        return $data;
    }

    /**
     * @param  list<array{string, int, 2?: int|null, 3?: int}>  $stops  stop, time, delay, schedule relationship
     * @param  int  $relationship  3 is canceled
     */
    public static function tripUpdate(string $trip, array $stops, int $relationship = 0): string
    {
        $data = self::bytes(1, self::bytes(1, $trip).self::number(4, $relationship));
        foreach ($stops as $stop) {
            $event = (isset($stop[2]) ? self::number(1, $stop[2]) : '').self::number(2, $stop[1]);
            $data .= self::bytes(2, self::bytes(2, $event).self::bytes(4, $stop[0]).self::number(5, $stop[3] ?? 0));
        }

        return self::bytes(3, $data);
    }

    /** @param  list<array{agency?: string, route?: string, stop?: string}>  $entities */
    public static function alert(string $title, array $entities, int $effect = 0, int $start = 0, int $end = 0): string
    {
        $data = $start === 0 && $end === 0 ? '' : self::bytes(1, self::number(1, $start).self::number(2, $end));
        foreach ($entities as $entity) {
            $data .= self::bytes(5, self::bytes(1, $entity['agency'] ?? '').self::bytes(2, $entity['route'] ?? '').self::bytes(5, $entity['stop'] ?? ''));
        }

        return self::bytes(5, $data.self::number(7, $effect).self::bytes(10, self::bytes(1, self::bytes(1, $title).self::bytes(2, 'en'))));
    }

    private static function bytes(int $field, string $value): string
    {
        return self::varint($field << 3 | 2).self::varint(strlen($value)).$value;
    }

    private static function number(int $field, int $value): string
    {
        return self::varint($field << 3).self::varint($value);
    }

    private static function varint(int $value): string
    {
        $bytes = '';
        do {
            $byte = $value & 0x7F;
            // A logical shift, so a negative number takes ten bytes as protobuf writes it.
            $value = ($value >> 7) & PHP_INT_MAX >> 6;
            $bytes .= chr($value === 0 ? $byte : $byte | 0x80);
        } while ($value !== 0);

        return $bytes;
    }
}
