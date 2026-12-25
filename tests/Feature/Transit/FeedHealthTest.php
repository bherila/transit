<?php

namespace Tests\Feature\Transit;

use App\Transit\Activity;
use App\Transit\LiveStore;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

final class FeedHealthTest extends TestCase
{
    private const URL = '/api/regions/bay-area/health';

    public function test_monitoring_does_not_wake_idle_feeds_or_count_quiet_lines_as_an_outage(): void
    {
        Http::fake();
        $this->freezeTime();
        $store = new LiveStore;
        foreach (['SF', 'BA', 'CT'] as $agency) {
            $store->put($agency, now()->getTimestamp() - Activity::IDLE_REFRESH_SECONDS - 60, [], [], [], []);
        }

        $response = $this->getJson(self::URL)->assertOk()->assertExactJson(['ok' => true, 'unhealthy' => []]);
        $this->assertTrue($response->headers->hasCacheControlDirective('no-store'));
        $this->assertSame(Activity::IDLE_REFRESH_SECONDS, Activity::interval(60));
        Http::assertNothingSent();
    }

    public function test_a_missing_or_frozen_source_fails_even_if_the_cache_was_just_written(): void
    {
        $this->freezeTime();
        $store = new LiveStore;
        $store->put('SF', now()->getTimestamp(), [], [], [], []);
        $store->put('BA', now()->getTimestamp() - 1201, [], [], [], []);

        $response = $this->getJson(self::URL)->assertServiceUnavailable()
            ->assertExactJson(['ok' => false, 'unhealthy' => ['BA', 'CT']]);
        $this->assertTrue($response->headers->hasCacheControlDirective('no-store'));

        foreach (['BA', 'CT'] as $agency) {
            $store->put($agency, now()->getTimestamp(), [], [], [], []);
        }
        $this->getJson(self::URL)->assertOk();
        $this->travel(21)->minutes();
        $this->getJson(self::URL)->assertServiceUnavailable();
    }

    public function test_future_dated_feeds_cannot_mask_an_outage(): void
    {
        $store = new LiveStore;
        $store->put('SF', now()->addHour()->getTimestamp(), [], [], [], []);
        $this->getJson(self::URL)->assertServiceUnavailable()->assertJsonPath('unhealthy', ['SF', 'BA', 'CT']);
        $this->getJson('/api/regions/unknown/health')->assertNotFound();
    }
}
