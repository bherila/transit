<?php

namespace App\Console\Commands;

use App\Transit\FeedRefresher;
use App\Transit\Region;
use App\Transit\SourceUnavailable;
use Closure;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Log;
use UnexpectedValueException;

final class RefreshLiveFeeds extends Command
{
    protected $signature = 'transit:refresh';

    protected $description = 'Fetch the live feeds that are due';

    public function handle(FeedRefresher $refresher): int
    {
        foreach (Region::all() as $region) {
            foreach ($region->agencies as $agency) {
                $this->attempt($agency->name, fn (): ?int => $refresher->refresh($agency));
            }

            $this->attempt("{$region->name} alerts", fn (): ?int => $refresher->refreshAlerts($region));
        }

        return self::SUCCESS;
    }

    /** @param  Closure(): (int|null)  $refresh */
    private function attempt(string $what, Closure $refresh): void
    {
        try {
            $count = $refresh();
            $this->line($count === null ? "$what: not due" : "$what: $count");
        } catch (SourceUnavailable|UnexpectedValueException $e) {
            // The last good data stays in place, and the app shows its age.
            Log::warning("Live feed: $what: {$e->getMessage()}");
            $this->warn("$what: {$e->getMessage()}");
        }
    }
}
