<?php

namespace App\Console\Commands;

use App\Transit\Agency;
use App\Transit\Gtfs\TimetableImporter;
use App\Transit\Region;
use App\Transit\SourceClient;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Cache;
use Throwable;

final class ImportTimetables extends Command
{
    protected $signature = 'transit:import {agency?* : Agency keys, or every agency}
        {--from= : Read <agency>.zip (and <agency>-codes.zip) from this directory instead of downloading}';

    protected $description = 'Import stops, lines and trips from each agency\'s GTFS timetable';

    public function handle(SourceClient $client, TimetableImporter $importer): int
    {
        $wanted = (array) $this->argument('agency');
        $failed = false;

        foreach (Region::all() as $region) {
            foreach ($region->agencies as $agency) {
                if ($wanted !== [] && ! in_array($agency->key, $wanted, true)) {
                    continue;
                }

                try {
                    $counts = $this->import($agency, $client, $importer);
                    $this->info("{$agency->name}: ".collect($counts)->map(fn (int $n, string $what): string => "$n ".str_replace('_', ' ', $what))->implode(', '));
                } catch (Throwable $e) {
                    // One agency failing keeps its last timetable and does not stop the others.
                    $failed = true;
                    report($e);
                    $this->error("{$agency->name}: {$e->getMessage()}");
                }
            }

            Cache::forget("transit:index:{$region->key}");
        }

        return $failed ? self::FAILURE : self::SUCCESS;
    }

    /** @return array<string, int> */
    private function import(Agency $agency, SourceClient $client, TimetableImporter $importer): array
    {
        $from = $this->option('from');
        if (is_string($from)) {
            $codes = "$from/{$agency->key}-codes.zip";

            return $importer->import($agency, "$from/{$agency->key}.zip", is_file($codes) ? $codes : null);
        }

        $zip = (string) tempnam(sys_get_temp_dir(), 'gtfs');
        $codes = $agency->stopCodes === null ? null : (string) tempnam(sys_get_temp_dir(), 'gtfs');

        try {
            $client->download($agency->timetable, $agency->source, $zip);
            if ($codes !== null) {
                $client->download((string) $agency->stopCodes, null, $codes);
            }

            return $importer->import($agency, $zip, $codes);
        } finally {
            @unlink($zip);
            if ($codes !== null) {
                @unlink($codes);
            }
        }
    }
}
