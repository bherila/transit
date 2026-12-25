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
        $row = $user === null ? null : DB::table('user_pins')->where('user_id', $user->id)->first();

        return response()->json([
            'user' => $user === null ? null : ['id' => (string) $user->id, 'name' => $user->name],
            'pins' => (object) json_decode($row->pins ?? '{}'),
            'targets' => (object) json_decode($row->targets ?? '{}'),
            'revision' => $user === null ? null : $user->id.':'.($row->revision ?? 0),
            'sign_in_url' => SignIn::available() ? route('oauth.redirect', ['redirect' => '/'], false) : null,
            'csrf' => csrf_token(),
        ])->header('Cache-Control', 'private, no-store');
    }

    public function savePins(SavePinsRequest $request, #[CurrentUser] User $user): Response
    {
        DB::transaction(function () use ($request, $user): void {
            // Serialize even the first two writes, when there is no pins row to lock yet.
            User::whereKey($user->id)->lockForUpdate()->firstOrFail();
            $row = DB::table('user_pins')->where('user_id', $user->id)->first();
            $revision = (int) ($row->revision ?? 0);
            $pins = $request->validated('pins');
            $targets = $request->validated('targets');
            if ($targets === null) {
                // Legacy clients know only line ids. Keep the stop on every retained line.
                $saved = json_decode($row->targets ?? '{}', true, flags: JSON_THROW_ON_ERROR);
                $targets = [];
                foreach ($pins as $region => $lines) {
                    foreach ($lines as $line) {
                        $id = $line === 'CT:Local Weekend' ? 'CT:Local Weekday' : $line;
                        if (isset($saved[$region][$id])) {
                            $targets[$region][$id] = $saved[$region][$id];
                        }
                    }
                }
            } else {
                abort_unless($request->validated('revision') === $user->id.':'.$revision, 409);
            }

            DB::table('user_pins')->upsert([[
                'user_id' => $user->id,
                'pins' => json_encode((object) $pins, JSON_THROW_ON_ERROR),
                'targets' => json_encode((object) array_filter($targets), JSON_THROW_ON_ERROR),
                'revision' => $revision + 1,
                'created_at' => now(),
                'updated_at' => now(),
            ]], ['user_id'], ['pins', 'targets', 'revision', 'updated_at']);
        });

        return response()->noContent();
    }
}
