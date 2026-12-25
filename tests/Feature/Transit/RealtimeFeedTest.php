<?php

namespace Tests\Feature\Transit;

use App\Transit\Gtfs\RealtimeFeed;
use Tests\Support\TransitFixtures as Fixtures;
use Tests\TestCase;
use UnexpectedValueException;

final class RealtimeFeedTest extends TestCase
{
    public function test_it_reads_trips_and_early_or_late_times(): void
    {
        $feed = RealtimeFeed::decode(Fixtures::feed(1_798_176_680, [
            Fixtures::tripUpdate('t1', [['a', 1_798_176_700, -95], ['b', 1_798_176_900, 340]]),
        ]));

        $this->assertSame(1_798_176_680, $feed->timestamp);
        $this->assertSame([
            ['stop' => 'a', 'time' => 1_798_176_700, 'delay' => -95],
            ['stop' => 'b', 'time' => 1_798_176_900, 'delay' => 340],
        ], $feed->trips[0]['stops']);
    }

    public function test_it_drops_skipped_stops_and_marks_canceled_trips(): void
    {
        $feed = RealtimeFeed::decode(Fixtures::feed(1, [
            Fixtures::tripUpdate('t1', [['a', 100, 0, 1], ['b', 200, 0, 2], ['c', 300]]),
            Fixtures::tripUpdate('t2', [['a', 100]], 3),
        ]));

        $this->assertSame(['c'], array_column($feed->trips[0]['stops'], 'stop'));
        $this->assertSame([false, true], array_column($feed->trips, 'canceled'));
    }

    public function test_a_feed_cut_short_is_refused_wherever_it_is_cut(): void
    {
        $data = Fixtures::feed(1_798_176_680, [Fixtures::tripUpdate('t1', [['a', 1_798_176_700, 60]])]);
        $header = strlen(Fixtures::feed(1_798_176_680, []));

        for ($length = $header + 1; $length < strlen($data); $length++) {
            try {
                RealtimeFeed::decode(substr($data, 0, $length));
                $this->fail("A feed cut at $length bytes was accepted.");
            } catch (UnexpectedValueException) {
                $this->addToAssertionCount(1);
            }
        }
    }

    public function test_a_blank_success_response_is_not_an_empty_timetable(): void
    {
        $this->expectException(UnexpectedValueException::class);
        RealtimeFeed::decode('');
    }

    public function test_an_error_page_is_refused(): void
    {
        $this->expectException(UnexpectedValueException::class);

        RealtimeFeed::decode('<!DOCTYPE html><html><body>Service unavailable</body></html>');
    }
}
