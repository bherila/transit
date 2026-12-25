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
}
