<?php

namespace App\Transit\Gtfs;

/** One record per trip while streaming stop_times, including its tentative terminus. */
final class ImportTrip
{
    private int $sequence = -1;

    public private(set) ?string $lastStop = null;

    private string $departure = '';

    public function __construct(
        public readonly string $id,
        public readonly string $line,
        public readonly int $direction,
        public readonly string $service,
        public string $headsign,
    ) {}

    /**
     * Hold back the highest sequence, even for unsorted trips. Only a stop
     * with a later stop on that trip can have a boardable departure.
     *
     * @return array{string, string}|null
     */
    public function visit(int $sequence, string $stop, string $departure): ?array
    {
        if ($this->lastStop === null || $sequence >= $this->sequence) {
            $previous = $this->lastStop === null || $this->departure === '' ? null : [$this->lastStop, $this->departure];
            $this->sequence = $sequence;
            $this->lastStop = $stop;
            $this->departure = $departure;

            return $previous;
        }

        return $departure === '' ? null : [$stop, $departure];
    }

    /** @return array<string, int|string|null> */
    public function row(string $agency): array
    {
        return ['agency' => $agency, 'trip' => $this->id, 'line' => $this->line, 'direction' => $this->direction, 'headsign' => $this->headsign, 'last_stop' => $this->lastStop];
    }
}
