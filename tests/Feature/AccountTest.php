<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

final class AccountTest extends TestCase
{
    use RefreshDatabase;

    public function test_signed_out_there_is_nothing_personal_and_sign_in_is_offered_only_when_set_up(): void
    {
        $this->getJson('/account')->assertOk()->assertJsonPath('user', null)->assertJsonPath('sign_in_url', null);

        config(['bherila-auth.oauth_client.provider' => 'example-id', 'bherila-auth.oauth_client.base_url' => 'https://id.example.test', 'bherila-auth.oauth_client.client_id' => 'client']);
        $this->getJson('/account')->assertJsonPath('sign_in_url', '/oauth/redirect?redirect=%2F');
        $this->putJson('/account/pins', ['pins' => []])->assertUnauthorized();
    }

    public function test_pins_belong_to_the_person_who_saved_them(): void
    {
        [$one, $two] = User::factory()->count(2)->create();

        $this->actingAs($one)->putJson('/account/pins', ['pins' => ['bay-area' => ['SF:J', 'BA:Yellow']]])->assertNoContent();
        $this->actingAs($one)->putJson('/account/pins', ['pins' => ['bay-area' => ['SF:J']]])->assertNoContent();

        $this->actingAs($one)->getJson('/account')->assertJsonPath('user.name', $one->name)->assertJsonPath('pins.bay-area', ['SF:J']);
        $this->assertSame('{}', json_encode($this->actingAs($two)->getJson('/account')->json('pins') ?: (object) []));
    }

    public function test_pins_are_bounded(): void
    {
        $this->actingAs(User::factory()->create());

        foreach ([['atlantis' => ['SF:J']], ['bay-area' => ['nonsense']], ['bay-area' => ['a' => 'SF:J']], ['bay-area' => array_map(fn (int $n): string => "SF:$n", range(1, 51))]] as $pins) {
            $this->putJson('/account/pins', ['pins' => $pins])->assertUnprocessable();
        }
    }

    public function test_old_phones_keep_targets_only_for_retained_pins_including_aliases(): void
    {
        $this->actingAs(User::factory()->create());
        $revision = $this->getJson('/account')->json('revision');
        $target = ['stopId' => 'CT:station', 'direction' => 0];
        $this->putJson('/account/pins', [
            'pins' => ['bay-area' => ['SF:J', 'CT:Local Weekday']],
            'targets' => ['bay-area' => ['SF:J' => ['stopId' => 'SF:s1', 'direction' => 1], 'CT:Local Weekday' => $target]],
            'revision' => $revision,
        ])->assertNoContent();
        $this->getJson('/account')->assertJsonPath('targets.bay-area.SF:J.direction', 1);

        $this->putJson('/account/pins', ['pins' => ['bay-area' => ['CT:Local Weekend', 'BA:Yellow']]])->assertNoContent();
        $this->getJson('/account')->assertJsonPath('targets.bay-area', ['CT:Local Weekday' => $target])
            ->assertJsonPath('pins.bay-area', ['CT:Local Weekend', 'BA:Yellow']);
    }

    public function test_a_concurrent_legacy_write_or_account_switch_invalidates_the_revision(): void
    {
        [$one, $two] = User::factory()->count(2)->create();
        $revision = $this->actingAs($one)->getJson('/account')->json('revision');
        $edit = ['pins' => [], 'targets' => [], 'revision' => $revision];
        $this->actingAs($two)->putJson('/account/pins', $edit)->assertConflict();
        $this->actingAs($one)->putJson('/account/pins', ['pins' => ['bay-area' => ['SF:J']]])->assertNoContent();
        $this->putJson('/account/pins', $edit)->assertConflict();
        $this->getJson('/account')->assertJsonPath('pins.bay-area', ['SF:J']);
    }

    public function test_targets_are_bounded_and_match_the_pinned_line_and_agency(): void
    {
        $this->actingAs(User::factory()->create());
        $pins = ['bay-area' => ['SF:J']];
        $revision = $this->getJson('/account')->json('revision');
        $this->putJson('/account/pins', ['pins' => $pins, 'targets' => []])->assertUnprocessable();
        foreach ([
            ['stopId' => 'SF:s1', 'direction' => 2],
            ['stopId' => 'SF:s1', 'direction' => '1'],
            ['stopId' => 'SF:s1', 'direction' => 1, 'extra' => true],
            ['stopId' => 'SF:a,b', 'direction' => 1],
            ['stopId' => 'BA:s1', 'direction' => 1],
            ['stopId' => 'SF:'.str_repeat('x', 100), 'direction' => 1],
            ['stopId' => 'SF:s1'],
        ] as $target) {
            $this->putJson('/account/pins', compact('pins', 'revision') + ['targets' => ['bay-area' => ['SF:J' => $target]]])->assertUnprocessable();
        }

        $this->putJson('/account/pins', compact('pins', 'revision') + [
            'targets' => ['bay-area' => ['SF:K' => ['stopId' => 'SF:s1', 'direction' => 1]]],
        ])->assertUnprocessable();
    }
}
