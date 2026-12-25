<?php

namespace App\Transit;

final readonly class Agency
{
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
    ) {}

    /** The line a GTFS route belongs to: some agencies publish each direction as a route. */
    public function line(string $route): string
    {
        return $this->lineSuffix === null ? $route : (string) preg_replace($this->lineSuffix, '', $route);
    }
}
