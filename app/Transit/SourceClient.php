<?php

namespace App\Transit;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\RateLimiter;

/** Fetches agency data, within each source's hourly limit and without leaking its API key. */
final class SourceClient
{
    /** @throws SourceUnavailable */
    public function get(string $url, ?string $source): string
    {
        return $this->send($url, $source, 20, null)->body();
    }

    /** @throws SourceUnavailable */
    public function download(string $url, ?string $source, string $path): void
    {
        $this->send($url, $source, 120, $path);
    }

    private function send(string $url, ?string $source, int $timeout, ?string $path): Response
    {
        $host = (string) parse_url($url, PHP_URL_HOST);

        if ($source !== null) {
            $key = config("transit.sources.$source.key");
            if (! is_string($key) || $key === '') {
                throw new SourceUnavailable("No API key is set for $source.");
            }

            $limit = (int) config("transit.sources.$source.hourly_limit");
            if (! RateLimiter::attempt("transit-source:$source", $limit, fn (): bool => true, 3600)) {
                throw new SourceUnavailable("The hourly limit for $source is used up.");
            }

            $url = str_replace('{key}', rawurlencode($key), $url);
        }

        try {
            $request = Http::timeout($timeout)->connectTimeout(10)->withHeaders(['Accept-Encoding' => 'gzip']);
            $response = ($path === null ? $request : $request->sink($path))->get($url);
        } catch (ConnectionException) {
            // Not chained: the original message holds the full URL.
            throw new SourceUnavailable("Could not reach $host.");
        }

        if (! $response->successful()) {
            throw new SourceUnavailable("$host answered {$response->status()}.");
        }

        return $response;
    }
}
