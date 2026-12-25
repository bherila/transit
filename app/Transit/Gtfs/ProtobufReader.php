<?php

namespace App\Transit\Gtfs;

use UnexpectedValueException;

/**
 * Reads the protobuf wire format from a slice of a string, without copying it. Only what
 * GTFS-realtime needs: varints, length-delimited fields, and skipping everything else.
 */
final class ProtobufReader
{
    private const VARINT = 0;

    private const FIXED64 = 1;

    private const BYTES = 2;

    private const FIXED32 = 5;

    private int $wire = 0;

    public function __construct(
        private readonly string $data,
        private int $position,
        private readonly int $end,
    ) {}

    public static function of(string $data): self
    {
        return new self($data, 0, strlen($data));
    }

    /** The next field number, or 0 at the end of the message. */
    public function next(): int
    {
        if ($this->position >= $this->end) {
            return 0;
        }

        $tag = $this->varint();
        $this->wire = $tag & 7;

        return $tag >> 3;
    }

    /** A varint value. int32 and int64 fields hold negatives as 64-bit two's complement. */
    public function varint(): int
    {
        $value = 0;

        for ($shift = 0; $shift < 70; $shift += 7) {
            if ($this->position >= $this->end) {
                throw new UnexpectedValueException('The feed ends inside a number.');
            }

            $byte = ord($this->data[$this->position++]);
            $value |= ($byte & 0x7F) << $shift;

            if ($byte < 0x80) {
                return $value;
            }
        }

        throw new UnexpectedValueException('A number in the feed is too long.');
    }

    public function string(): string
    {
        $start = $this->bytes();

        return substr($this->data, $start, $this->position - $start);
    }

    public function message(): self
    {
        $start = $this->bytes();

        return new self($this->data, $start, $this->position);
    }

    public function skip(): void
    {
        match ($this->wire) {
            self::VARINT => $this->varint(),
            self::FIXED64 => $this->advance(8),
            self::BYTES => $this->bytes(),
            self::FIXED32 => $this->advance(4),
            default => throw new UnexpectedValueException('The feed has an unknown field type.'),
        };
    }

    /** Moves past a length-delimited value and returns where it started. */
    private function bytes(): int
    {
        if ($this->wire !== self::BYTES) {
            throw new UnexpectedValueException('The feed has a field of the wrong type.');
        }

        $length = $this->varint();
        $start = $this->position;
        $this->advance($length);

        return $start;
    }

    private function advance(int $length): void
    {
        if ($length < 0 || $length > $this->end - $this->position) {
            throw new UnexpectedValueException('The feed ends inside a field.');
        }

        $this->position += $length;
    }
}
