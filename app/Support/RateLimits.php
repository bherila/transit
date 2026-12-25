<?php

namespace App\Support;

use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;

/**
 * Named rate limiters, registered from AppServiceProvider::boot(). Each keys its own bucket:
 * an unprefixed `throttle:N,M` shares one per-user (or per-IP) counter with every other
 * unprefixed throttle, so routes use one of these or a prefixed throttle
 * (tests/Feature/Security/RouteThrottleCensusTest.php).
 */
final class RateLimits
{
    /** Writes one account (or, for a guest, one address) may make across the web app per minute. */
    public const WEB_WRITES_PER_MINUTE = 300;

    /** Sign-in starts and callbacks one address may make per minute. */
    public const SIGN_IN_PER_MINUTE = 20;

    /** Sign-outs one account (or, signed out already, one address) may make per minute. */
    public const SIGN_OUT_PER_MINUTE = 20;

    /** Saves of one account's pins per minute. */
    public const PIN_SAVES_PER_MINUTE = 60;

    /** Reads of stops and live times one address may make per minute. An open app makes about four. */
    public const TRANSIT_READS_PER_MINUTE = 240;

    public static function register(): void
    {
        RateLimiter::for('pins', fn (Request $request): Limit => Limit::perMinute(self::PIN_SAVES_PER_MINUTE)
            ->by(self::actor($request)));

        // Generous, because phones on one mobile network can share an address.
        RateLimiter::for('transit', fn (Request $request): Limit => Limit::perMinute(self::TRANSIT_READS_PER_MINUTE)
            ->by('ip:'.$request->ip()));

        // The backstop on every web route (bootstrap/app.php): a write with no limiter of its
        // own still cannot be repeated without bound. Its bucket is separate from every
        // route's own limiter, and generous, so no ordinary session reaches it. Reads are
        // not counted. Routes that send mail, notify others or are expensive still need a
        // tighter limiter of their own.
        RateLimiter::for('web-writes', function (Request $request): Limit {
            if (in_array($request->method(), ['GET', 'HEAD', 'OPTIONS'], true)) {
                return Limit::none();
            }

            return Limit::perMinute(self::WEB_WRITES_PER_MINUTE)->by(self::actor($request));
        });

        // /oauth/redirect and /oauth/callback: each round trip costs a provider token
        // exchange and an identity request.
        RateLimiter::for('sign-in', fn (Request $request): Limit => Limit::perMinute(self::SIGN_IN_PER_MINUTE)
            ->by('ip:'.$request->ip()));

        RateLimiter::for('sign-out', fn (Request $request): Limit => Limit::perMinute(self::SIGN_OUT_PER_MINUTE)
            ->by(self::actor($request)));
    }

    private static function actor(Request $request): string
    {
        $user = $request->user();

        return $user !== null ? 'user:'.$user->getAuthIdentifier() : 'ip:'.$request->ip();
    }
}
