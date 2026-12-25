<?php

use App\Http\Controllers\Api\ScheduleController;
use App\Http\Controllers\Api\TransitController;
use App\Transit\Region;
use Illuminate\Support\Facades\Route;

/*
| Public and read-only: nearby times work without an account.
*/

Route::middleware('throttle:transit')->group(function (): void {
    Route::get('regions', fn () => response()->json(['regions' => array_values(array_map(
        fn (Region $region): array => ['key' => $region->key, 'name' => $region->name, 'bounds' => $region->bounds, 'agencies' => array_values(array_map(fn ($agency): string => $agency->name, $region->agencies))],
        Region::all(),
    )), 'planned' => config('transit.planned')]));

    Route::get('regions/{region}/schedule', ScheduleController::class);
    Route::controller(TransitController::class)->prefix('regions/{region}')->group(function (): void {
        Route::get('index', 'index');
        Route::get('live', 'live');
        Route::get('rail', 'rail');
        Route::get('health', 'health');
        Route::get('status', 'status');
        Route::get('trips/{agency}/{trip}', 'trip')->where('trip', '[^/]{1,96}');
    });
});
