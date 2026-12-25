<?php

namespace App\Transit\Gtfs;

use UnexpectedValueException;

/**
 * Decodes the parts of a GTFS-realtime FeedMessage this app uses: trip updates and alerts.
 * Field numbers are from gtfs-realtime.proto.
 *
 * @phpstan-type StopTime array{stop: string, time: int, delay: int|null}
 * @phpstan-type TripUpdate array{trip: string, route: string, direction: int|null, canceled: bool, stops: list<StopTime>}
 * @phpstan-type InformedEntity array{agency: string, route: string, stop: string}
 * @phpstan-type Alert array{id: string, periods: list<array{start: int, end: int}>, entities: list<InformedEntity>, effect: int, header: string, description: string, url: string}
 */
final readonly class RealtimeFeed
{
    private const TRIP_CANCELED = 3;

    private const TRIP_DELETED = 7;

    private const STOP_SKIPPED = 1;

    private const STOP_NO_DATA = 2;

    /**
     * @param  list<TripUpdate>  $trips
     * @param  list<Alert>  $alerts
     */
    private function __construct(public int $timestamp, public array $trips, public array $alerts) {}

    public static function decode(string $data): self
    {
        $timestamp = 0;
        $trips = [];
        $alerts = [];
        $feed = ProtobufReader::of($data);

        while ($field = $feed->next()) {
            if ($field === 1) {
                $header = $feed->message();
                while ($part = $header->next()) {
                    $part === 3 ? $timestamp = $header->varint() : $header->skip();
                }
            } elseif ($field === 2) {
                self::entity($feed->message(), $trips, $alerts);
            } else {
                $feed->skip();
            }
        }

        if ($timestamp <= 0) {
            throw new UnexpectedValueException('The feed has no usable timestamp.');
        }

        return new self($timestamp, $trips, $alerts);
    }

    /**
     * @param  list<TripUpdate>  $trips
     * @param  list<Alert>  $alerts
     */
    private static function entity(ProtobufReader $entity, array &$trips, array &$alerts): void
    {
        $id = '';
        $deleted = false;
        $trip = null;
        $alert = null;

        while ($field = $entity->next()) {
            match ($field) {
                1 => $id = $entity->string(),
                2 => $deleted = $entity->varint() === 1,
                3 => $trip = self::tripUpdate($entity->message()),
                5 => $alert = self::alert($entity->message()),
                default => $entity->skip(),
            };
        }

        if ($deleted) {
            return;
        }

        if ($trip !== null) {
            $trips[] = $trip;
        }

        if ($alert !== null) {
            $alerts[] = ['id' => $id, ...$alert];
        }
    }

    /** @return TripUpdate */
    private static function tripUpdate(ProtobufReader $update): array
    {
        $trip = ['trip' => '', 'route' => '', 'direction' => null, 'canceled' => false, 'stops' => []];

        while ($field = $update->next()) {
            if ($field === 1) {
                $descriptor = $update->message();
                while ($part = $descriptor->next()) {
                    match ($part) {
                        1 => $trip['trip'] = $descriptor->string(),
                        4 => $trip['canceled'] = in_array($descriptor->varint(), [self::TRIP_CANCELED, self::TRIP_DELETED], true),
                        5 => $trip['route'] = $descriptor->string(),
                        6 => $trip['direction'] = $descriptor->varint(),
                        default => $descriptor->skip(),
                    };
                }
            } elseif ($field === 2) {
                $stop = self::stopTime($update->message());
                if ($stop !== null) {
                    $trip['stops'][] = $stop;
                }
            } else {
                $update->skip();
            }
        }

        return $trip;
    }

    /** @return StopTime|null */
    private static function stopTime(ProtobufReader $update): ?array
    {
        $stop = '';
        $skipped = false;
        $arrival = [0, null];
        $departure = [0, null];

        while ($field = $update->next()) {
            match ($field) {
                2 => $arrival = self::event($update->message()),
                3 => $departure = self::event($update->message()),
                4 => $stop = $update->string(),
                5 => $skipped = in_array($update->varint(), [self::STOP_SKIPPED, self::STOP_NO_DATA], true),
                default => $update->skip(),
            };
        }

        // A rider can board until it leaves, so the departure is the time that matters.
        [$time, $delay] = $departure[0] > 0 ? $departure : $arrival;

        return $skipped || $stop === '' || $time <= 0
            ? null
            : ['stop' => $stop, 'time' => $time, 'delay' => $delay ?? $arrival[1]];
    }

    /** @return array{int, int|null} */
    private static function event(ProtobufReader $event): array
    {
        $time = 0;
        $delay = null;

        while ($field = $event->next()) {
            match ($field) {
                1 => $delay = $event->varint(),
                2 => $time = $event->varint(),
                default => $event->skip(),
            };
        }

        return [$time, $delay];
    }

    /** @return array{periods: list<array{start: int, end: int}>, entities: list<InformedEntity>, effect: int, header: string, description: string, url: string} */
    private static function alert(ProtobufReader $data): array
    {
        $alert = ['periods' => [], 'entities' => [], 'effect' => 0, 'header' => '', 'description' => '', 'url' => ''];

        while ($field = $data->next()) {
            match ($field) {
                1 => $alert['periods'][] = self::period($data->message()),
                5 => $alert['entities'][] = self::informed($data->message()),
                7 => $alert['effect'] = $data->varint(),
                8 => $alert['url'] = self::text($data->message()),
                10 => $alert['header'] = self::text($data->message()),
                11 => $alert['description'] = self::text($data->message()),
                default => $data->skip(),
            };
        }

        return $alert;
    }

    /** @return array{start: int, end: int} */
    private static function period(ProtobufReader $data): array
    {
        $period = ['start' => 0, 'end' => 0];

        while ($field = $data->next()) {
            match ($field) {
                1 => $period['start'] = $data->varint(),
                2 => $period['end'] = $data->varint(),
                default => $data->skip(),
            };
        }

        return $period;
    }

    /** @return InformedEntity */
    private static function informed(ProtobufReader $data): array
    {
        $entity = ['agency' => '', 'route' => '', 'stop' => ''];

        while ($field = $data->next()) {
            match ($field) {
                1 => $entity['agency'] = $data->string(),
                2 => $entity['route'] = $data->string(),
                5 => $entity['stop'] = $data->string(),
                default => $data->skip(),
            };
        }

        return $entity;
    }

    /** The English translation, or the first one. */
    private static function text(ProtobufReader $data): string
    {
        $first = null;

        while ($field = $data->next()) {
            if ($field !== 1) {
                $data->skip();

                continue;
            }

            $text = '';
            $language = '';
            $translation = $data->message();
            while ($part = $translation->next()) {
                match ($part) {
                    1 => $text = $translation->string(),
                    2 => $language = $translation->string(),
                    default => $translation->skip(),
                };
            }

            if (str_starts_with(strtolower($language), 'en')) {
                return trim($text);
            }

            $first ??= $text;
        }

        return trim($first ?? '');
    }
}
