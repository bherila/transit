<?php

use App\Transit\Region;
use Illuminate\Console\Application;
use Illuminate\Support\Facades\Schedule;

// Each feed has its own interval (config/transit.php); this asks which are due.
Schedule::command('transit:refresh')->everyThirtySeconds()->withoutOverlapping(2);

// Timetables change every few weeks. One agency an hour, overnight in the region, because each
// download counts towards the same hourly limit as the live feeds.
// Each command starts a new PHP process. CLI flags on the scheduler do not carry over.
$import = Application::phpBinary().' -d memory_limit=1G '.Application::artisanBinary().' transit:import';
foreach (Region::all() as $region) {
    foreach (array_keys($region->agencies) as $position => $agency) {
        Schedule::exec($import, [$agency])
            ->timezone($region->timezone)
            ->dailyAt(sprintf('%02d:40', 1 + $position % 4))
            ->withoutOverlapping(30);
    }
}

// Moves accounts here when two accounts of one person are merged at the identity provider.
Schedule::command('bherila-auth:consume-identity-merges')->everyFiveMinutes()->withoutOverlapping(30)->runInBackground();
