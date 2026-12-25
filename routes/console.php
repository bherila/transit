<?php

use App\Transit\Region;
use Illuminate\Support\Facades\Schedule;

// Each feed has its own interval (config/transit.php); this asks which are due.
Schedule::command('transit:refresh')->everyThirtySeconds()->withoutOverlapping(2);

// Timetables change every few weeks. One agency an hour, overnight in the region, because each
// download counts towards the same hourly limit as the live feeds.
foreach (Region::all() as $region) {
    foreach (array_keys($region->agencies) as $position => $agency) {
        Schedule::command('transit:import', [$agency])
            ->timezone($region->timezone)
            ->dailyAt(sprintf('%02d:40', 1 + $position % 4))
            ->withoutOverlapping(30);
    }
}
