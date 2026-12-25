<?php

namespace App\Transit;

final readonly class Agency
{
    /** @param  array<string, string>|null  $lastStopNames  short names, when trips are named after their last stop */
    public function __construct(
        public string $key,
        public string $name,
        public ?string $source,
        public string $timetable,
        public ?string $stopCodes,
        public string $feed,
        public ?string $feedSource,
        public int $refreshSeconds,
        public ?string $lineSuffix,
        public ?array $lastStopNames,
    ) {}

    /** Older than this, the times may no longer be right: two refreshes missed, and at least five minutes. */
    public function staleSeconds(): int
    {
        return max(300, 2 * $this->refreshSeconds);
    }

    /** The line a GTFS route belongs to: some agencies publish each direction as a route. */
    public function line(string $route): string
    {
        return $this->lineSuffix === null ? $route : (string) preg_replace($this->lineSuffix, '', $route);
    }
}
