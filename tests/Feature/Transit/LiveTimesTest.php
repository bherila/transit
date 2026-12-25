<?php

namespace Tests\Feature\Transit;

use App\Transit\Activity;
use App\Transit\LiveStore;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Factory;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Tests\Support\TransitFixtures as Fixtures;
use Tests\TestCase;
use UnexpectedValueException;

final class LiveTimesTest extends TestCase
{
    use RefreshDatabase;

    private const NOW = 1_798_176_700;

    private const KEY = 'test-key-not-real';

    protected function setUp(): void
    {
        parent::setUp();

        Carbon::setTestNow(Carbon::createFromTimestamp(self::NOW));
        config(['transit.sources.511.key' => self::KEY]);
        Http::preventStrayRequests();
        Fixtures::importAll();
    }

    public function test_arrivals_come_in_time_order_and_leave_out_what_nobody_can_board(): void
    {
        $this->feeds(muni: [
            Fixtures::tripUpdate('b1', [['s3', self::NOW + 60], ['s1', self::NOW + 600]]),
            Fixtures::tripUpdate('j1', [['s1', self::NOW + 240, 400], ['s2', self::NOW + 500]]),
            Fixtures::tripUpdate('j2', [['s1', self::NOW + 100]], 3),
            Fixtures::tripUpdate('unknown', [['s1', self::NOW + 90], ['s2', self::NOW + 95]]),
        ]);

        // b1 ends at s1, so it is not a departure there; j2 is canceled; "unknown" has no timetable.
        $this->getJson('/api/regions/bay-area/live?stops=SF:s1,SF:s3,SF:nowhere')
            ->assertOk()
            ->assertJsonPath('now', self::NOW)
            ->assertJsonPath('updated.SF', self::NOW - 20)
            ->assertJsonPath('stale', ['SF' => 300, 'BA' => 300, 'CT' => 720])
            ->assertJsonPath('stops.SF:s1', [['J', 0, 'Balboa Park', self::NOW + 240, 'j1']])
            ->assertJsonPath('stops.SF:s3', [['14', 1, 'Ferry, Plaza', self::NOW + 60, 'b1']])
            ->assertJsonPath('stops.SF:nowhere', []);
    }

    public function test_a_feed_with_part_of_a_trip_keeps_the_last_stop_it_lists(): void
    {
        $this->feeds(muni: [Fixtures::tripUpdate('j1', [['s1', self::NOW + 240]])]);

        $this->getJson('/api/regions/bay-area/live?stops=SF:s1')->assertJsonPath('stops.SF:s1.0.4', 'j1');
        $this->getJson('/api/regions/bay-area/rail')->assertJsonPath('trips.SF.0.5', false);
    }

    public function test_bart_platform_ids_are_linked_to_the_timetable(): void
    {
        $this->feeds(bart: [Fixtures::tripUpdate('y1', [['M20-1', self::NOW + 120], ['M10-1', self::NOW + 240]])]);

        $this->getJson('/api/regions/bay-area/live?stops=BA:901')
            ->assertJsonPath('stops.BA:901', [['Yellow', 0, '16th St Mission', self::NOW + 120, 'y1']]);
    }

    public function test_the_offline_copy_has_trains_but_not_buses(): void
    {
        $this->feeds(
            muni: [
                Fixtures::tripUpdate('b1', [['s3', self::NOW + 60], ['s1', self::NOW + 600]]),
                Fixtures::tripUpdate('j1', [['s1', self::NOW + 240], ['s2', self::NOW + 500]]),
            ],
            bart: [Fixtures::tripUpdate('y1', [['M20-1', self::NOW + 120], ['M10-1', self::NOW + 240]])],
        );

        $this->getJson('/api/regions/bay-area/rail')
            ->assertJsonPath('trips.SF', [['j1', 'J', 0, 'Balboa Park', [['s1', self::NOW + 240], ['s2', self::NOW + 500]], true]])
            ->assertJsonPath('trips.BA.0.0', 'y1');
        $this->getJson('/api/regions/bay-area/trips/SF/b1')->assertJsonPath('trip.stops.1', ['s1', self::NOW + 600]);
        $this->getJson('/api/regions/bay-area/trips/SF/gone')->assertNotFound();
    }

    public function test_a_line_status_counts_late_vehicles_and_shows_alerts_in_force(): void
    {
        $this->feeds(
            muni: [
                Fixtures::tripUpdate('j1', [['s1', self::NOW + 240, 571], ['s2', self::NOW + 500, 571]]),
                Fixtures::tripUpdate('j2', [['s2', self::NOW + 60, 30], ['s1', self::NOW + 400, 30]]),
            ],
            alerts: [
                Fixtures::alert('Trains delayed 20 min', [['route' => 'SF:J']]),
                Fixtures::alert('Elevator out', [['agency' => 'SF', 'route' => 'J', 'stop' => 's1']], 1),
                Fixtures::alert('Over', [['agency' => 'SF', 'route' => 'J']], 1, self::NOW - 900, self::NOW - 60),
                Fixtures::alert('30-minute delays', [['agency' => 'BA']]),
                Fixtures::alert('Another agency', [['agency' => 'AC']]),
                Fixtures::alert('Visit SFMTA.com/Elevators for subway elevator info', [['route' => 'SF:J']]),
                Fixtures::alert('For weather-related service impacts, visit: SFMTA.com/Weather', [['route' => 'SF:J']]),
            ],
        );

        $this->getJson('/api/regions/bay-area/status?lines=SF:J,SF:14,BA:Yellow')
            ->assertJsonPath('lines.SF:J.running', ['trips' => 2, 'late' => 1, 'worst' => 571])
            ->assertJsonPath('lines.SF:J.alerts.*.title', ['Trains delayed 20 min', 'Elevator out'])
            ->assertJsonPath('lines.SF:J.alerts.*.severe', [true, false])
            ->assertJsonPath('lines.SF:14', ['running' => null, 'alerts' => []])
            ->assertJsonPath('lines.BA:Yellow.alerts.0.severe', true);
    }

    public function test_an_unreported_delay_is_unknown_even_when_another_vehicle_is_on_time(): void
    {
        $this->feeds(muni: [
            Fixtures::tripUpdate('j1', [['s1', self::NOW + 240]]),
            Fixtures::tripUpdate('j2', [['s2', self::NOW + 60, 0]]),
            Fixtures::tripUpdate('b1', [['s3', self::NOW + 300, 0]]),
        ]);
        $this->getJson('/api/regions/bay-area/status?lines=SF:J,SF:14')
            ->assertJsonPath('lines.SF:J.running.unknown', true)
            ->assertJsonPath('lines.SF:J.running.trips', 2)
            ->assertJsonMissingPath('lines.SF:14.running.unknown');
    }

    public function test_only_two_versions_of_the_times_are_kept(): void
    {
        $store = new LiveStore;
        $versions = [];
        for ($n = 0; $n < 4; $n++) {
            $store->put('SF', self::NOW + $n, ['s1' => [['J', 0, 'Balboa Park', self::NOW + $n, 'j1']]], [], [], []);
            $versions[] = Cache::get('transit:live:SF')['version'];
        }

        $kept = array_map(fn (string $version): bool => Cache::has("transit:live:SF:$version:stop:s1"), $versions);
        $this->assertSame([false, false, true, true], $kept);
        $this->assertSame(self::NOW + 3, $store->arrivals('SF', ['s1'])['s1'][0][3]);
    }

    public function test_a_refresh_does_not_change_the_age_of_a_response_being_read(): void
    {
        $store = new LiveStore;
        $store->put('SF', self::NOW, ['s1' => [['J', 0, 'Park', self::NOW + 300, 'j1']]], [], [], []);
        $snapshot = $store->snapshot(Fixtures::region());
        $store->put('SF', self::NOW + 1, [], [], [], []);
        $store->put('BA', self::NOW + 1, [], [], [], []);

        $this->assertSame('j1', $snapshot->arrivals('SF', ['s1'])['s1'][0][4]);
        $this->assertSame(self::NOW, $snapshot->updated('SF'));
        $this->assertNull($snapshot->updated('BA'));
        $this->assertSame(self::NOW + 1, $store->updated('SF'));
    }

    public function test_an_older_update_and_an_empty_response_preserve_the_last_good_times(): void
    {
        $store = new LiveStore;
        $store->put('SF', self::NOW, ['s1' => [['J', 0, 'Park', self::NOW + 600, 'j1']]], [], [], []);
        try {
            $store->put('SF', self::NOW - 10, [], [], [], []);
            $this->fail('Accepted an older snapshot.');
        } catch (UnexpectedValueException $error) {
            $this->assertStringContainsString('older', $error->getMessage());
        }
        $this->assertSame(self::NOW, $store->updated('SF'));

        Http::fake(['*' => Http::response('', 200)]);
        Artisan::call('transit:refresh');
        $this->assertSame(self::NOW, (new LiveStore)->updated('SF'));
        $this->assertSame('j1', $store->arrivals('SF', ['s1'])['s1'][0][4]);

        // An empty service with a valid, current header is authoritative.
        $store->put('SF', self::NOW + 1, [], [], [], []);
        $this->assertSame([], $store->arrivals('SF', ['s1'])['s1']);
    }

    public function test_a_future_timestamp_does_not_replace_or_block_real_updates(): void
    {
        $store = new LiveStore;
        $store->put('SF', self::NOW + 3600, [], [], [], []);
        $store->put('SF', self::NOW, [], [], [], []);
        Http::fake(['*' => Http::response(Fixtures::feed(self::NOW + 3600, []))]);
        Artisan::call('transit:refresh');
        $this->assertSame(self::NOW, $store->updated('SF'));
    }

    public function test_an_outage_keeps_the_last_times_with_their_age(): void
    {
        $this->feeds(muni: [Fixtures::tripUpdate('j1', [['s1', self::NOW + 900], ['s2', self::NOW + 990]])]);

        Carbon::setTestNow(Carbon::createFromTimestamp(self::NOW + 300));
        Http::swap(new Factory);
        Http::fake(['*' => Http::response('<html>down</html>', 503)]);
        $this->assertSame(0, Artisan::call('transit:refresh'));

        $this->getJson('/api/regions/bay-area/live?stops=SF:s1')
            ->assertJsonPath('updated.SF', self::NOW - 20)
            ->assertJsonPath('stops.SF:s1.0.3', self::NOW + 900);
    }

    public function test_the_key_is_sent_but_never_logged_even_when_the_connection_fails(): void
    {
        $log = Log::spy();
        $urls = [];
        Http::fake(function (Request $request) use (&$urls): never {
            $urls[] = $request->url();
            throw new ConnectionException('cURL error 28 for '.$request->url());
        });

        $this->assertSame(0, Artisan::call('transit:refresh'));

        $this->assertCount(3, array_filter($urls, fn (string $url): bool => str_contains($url, self::KEY)));
        $log->shouldHaveReceived('warning')->times(4)->withArgs(fn (string $message): bool => ! str_contains($message, self::KEY));
    }

    public function test_feeds_are_fetched_only_when_due_and_within_the_hourly_limit(): void
    {
        $requests = ['511' => 0, 'bart' => 0];
        Http::fake(function (Request $request) use (&$requests) {
            $requests[str_contains($request->url(), '511.org') ? '511' : 'bart']++;

            return Http::response(Fixtures::feed(now()->getTimestamp(), []));
        });

        for ($second = 0; $second < 3600; $second += 30) {
            Carbon::setTestNow(Carbon::createFromTimestamp(self::NOW + $second));
            Activity::seen();
            Artisan::call('transit:refresh');
        }
        // Leaves room under 511.org's 60 for the one timetable imported in the same hour.
        $this->assertSame(['511' => 40 + 10 + 6, 'bart' => 60], $requests);
    }

    public function test_the_hourly_limit_holds_whatever_the_intervals_say(): void
    {
        $requests = 0;
        Http::fake(function (Request $request) use (&$requests) {
            $requests += str_contains($request->url(), '511.org') ? 1 : 0;

            return Http::response(Fixtures::feed(now()->getTimestamp(), []));
        });
        config(['transit.regions.bay-area.agencies.SF.refresh_seconds' => 30]);

        for ($second = 0; $second < 3600; $second += 30) {
            Carbon::setTestNow(Carbon::createFromTimestamp(self::NOW + $second));
            Activity::seen();
            Artisan::call('transit:refresh');
        }

        $this->assertSame(58, $requests);
    }

    public function test_with_nobody_there_it_backs_off_and_the_first_request_wakes_it(): void
    {
        $requests = 0;
        Http::fake(function (Request $request) use (&$requests) {
            $requests += str_contains($request->url(), '511.org') ? 1 : 0;

            return Http::response(Fixtures::feed(now()->getTimestamp(), []));
        });

        for ($second = 0; $second < 3600; $second += 30) {
            Carbon::setTestNow(Carbon::createFromTimestamp(self::NOW + $second));
            Artisan::call('transit:refresh');
        }
        $this->assertSame(3 * 4, $requests);

        Carbon::setTestNow(Carbon::createFromTimestamp(self::NOW + 3570));
        $opened = $this->getJson('/api/regions/bay-area/rail')->assertOk();
        $this->assertLessThan(self::NOW + 3570 - 600, $opened->json('updated.SF'));
        // Answered from the cache first, then both 511.org feeds and the alerts were read once.
        $this->assertSame(3 * 4 + 3, $requests);

        $this->getJson('/api/regions/bay-area/rail')
            ->assertJsonPath('updated.SF', self::NOW + 3570)
            ->assertJsonPath('next', self::NOW + 3570 + 60);
        $this->assertSame(3 * 4 + 3, $requests);
    }

    public function test_requests_are_bounded(): void
    {
        $this->getJson('/api/regions/bay-area/live')->assertUnprocessable();
        $this->getJson('/api/regions/bay-area/live?stops=nonsense')->assertUnprocessable();
        $this->getJson('/api/regions/bay-area/live?stops[]=SF:s1')->assertUnprocessable();
        $this->getJson('/api/regions/bay-area/live?stops='.implode(',', array_map(fn (int $n): string => "SF:$n", range(1, 81))))->assertUnprocessable();
        $this->getJson('/api/regions/atlantis/rail')->assertNotFound();
    }

    public function test_the_index_lists_what_each_stop_serves_and_is_not_sent_twice(): void
    {
        $response = $this->getJson('/api/regions/bay-area/index')->assertOk();
        $lines = $response->json('lines');
        $stops = array_column($response->json('stops'), null, 0);

        $serves = array_map(fn (int $n): string => $lines[intdiv($n, 2)]['code'].'/'.$n % 2, $stops['SF:s1'][4]);
        $this->assertEqualsCanonicalizing(['J/0', 'J/1', '14/1'], $serves);

        $this->getJson('/api/regions/bay-area/index', ['If-None-Match' => (string) $response->headers->get('ETag')])->assertStatus(304);
    }

    /**
     * @param  list<string>  $muni
     * @param  list<string>  $bart
     * @param  list<string>  $alerts
     */
    private function feeds(array $muni = [], array $bart = [], array $alerts = []): void
    {
        Http::fake([
            '*/tripupdates?agency=SF*' => Http::response(Fixtures::feed(self::NOW - 20, $muni)),
            '*/tripupdates?agency=CT*' => Http::response(Fixtures::feed(self::NOW - 20, [])),
            '*/servicealerts*' => Http::response(Fixtures::feed(self::NOW - 20, $alerts)),
            'https://api.bart.gov/*' => Http::response(Fixtures::feed(self::NOW - 20, $bart)),
        ]);
        $this->assertSame(0, Artisan::call('transit:refresh'));
    }
}
