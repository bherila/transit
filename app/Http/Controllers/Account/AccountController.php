<?php

namespace App\Http\Controllers\Account;

use App\Http\Controllers\Controller;
use App\Http\Requests\SavePinsRequest;
use App\Models\User;
use App\Support\SignIn;
use Illuminate\Container\Attributes\CurrentUser;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;

/** Signing in is optional: all it adds is the same pins on every device. */
final class AccountController extends Controller
{
    /** Asked when the app opens. The page itself is the same for everyone, so this is not in it. */
    public function show(#[CurrentUser] ?User $user): JsonResponse
    {
        $pins = $user === null ? null : DB::table('user_pins')->where('user_id', $user->id)->value('pins');

        return response()->json([
            'user' => $user === null ? null : ['id' => (string) $user->id, 'name' => $user->name],
            'pins' => (object) (is_string($pins) ? json_decode($pins, true) : []),
            'sign_in_url' => SignIn::available() ? route('oauth.redirect', ['redirect' => '/'], false) : null,
            'csrf' => csrf_token(),
        ])->header('Cache-Control', 'private, no-store');
    }

    public function savePins(SavePinsRequest $request, #[CurrentUser] User $user): Response
    {
        DB::table('user_pins')->upsert(
            [['user_id' => $user->id, 'pins' => json_encode((object) $request->validated('pins'), JSON_THROW_ON_ERROR), 'created_at' => now(), 'updated_at' => now()]],
            ['user_id'],
            ['pins', 'updated_at'],
        );

        return response()->noContent();
    }
}
