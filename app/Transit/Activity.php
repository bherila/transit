<?php

namespace App\Transit;

use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;

use function Illuminate\Support\defer;

/**
 * Whether anyone is using the app. With nobody there, the feeds are read only often enough to
 * have something to show; the first request after that brings everything up to date at once.
 */
final class Activity
{
    public const IDLE_REFRESH_SECONDS = 900;

    private const ACTIVE_SECONDS = 600;

    private const KEY = 'transit:active';

    public static function seen(): void
    {
        // add() succeeds for one request only, so a burst of them starts one refresh.
        if (Cache::add(self::KEY, true, self::ACTIVE_SECONDS)) {
            defer(fn (): int => Artisan::call('transit:refresh'));
        } else {
            Cache::put(self::KEY, true, self::ACTIVE_SECONDS);
        }
    }

    /** How long to leave a feed alone, given how often it is read while the app is in use. */
    public static function interval(int $seconds): int
    {
        return Cache::has(self::KEY) ? $seconds : max($seconds, self::IDLE_REFRESH_SECONDS);
    }
}
