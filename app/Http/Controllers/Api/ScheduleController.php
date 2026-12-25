<?php

namespace App\Http\Controllers\Api;

use App\Http\Requests\LiveTimesRequest;
use App\Transit\Region;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;

final class ScheduleController
{
    public function __invoke(LiveTimesRequest $request, string $region): JsonResponse
    {
        $area = Region::find($region) ?? abort(404);
        $today = now($area->timezone)->setTime(12, 0);
        $days = [];
        $stops = [];
        foreach ($request->byAgency() as $agency => $ids) {
            if (! isset($area->agencies[$agency])) {
                continue;
            }

            $calendar = DB::table('transit_imports')->where('agency', $agency)->value('calendar');
            if ($calendar === null) {
                continue;
            }

            // GTFS offsets count from local noon minus twelve elapsed hours. On a
            // daylight-saving transition this need not be civil midnight.
            $services = json_decode($calendar, true, flags: JSON_THROW_ON_ERROR);
            for ($delta = -9; $delta <= 9; $delta++) {
                $noon = $today->copy()->addDays($delta);
                $date = $noon->format('Ymd');
                $weekday = strtolower($noon->format('l'));
                foreach ($services as $service => $rule) {
                    $week = $rule['week'] ?? [];
                    $regular = ($week[$weekday] ?? '0') === '1' && $week['start_date'] <= $date && $date <= $week['end_date'];
                    if ($rule['dates'][$date] ?? $regular) {
                        $days["$agency:$service"][] = $noon->getTimestamp() - 43200;
                    }
                }
            }

            foreach (DB::table('transit_line_stops')->where('agency', $agency)->whereIn('stop', $ids)->whereNotNull('departures')->get() as $row) {
                foreach (json_decode($row->departures, true, flags: JSON_THROW_ON_ERROR) as $service => $times) {
                    if (isset($days["$agency:$service"])) {
                        $stops["$agency:$row->stop"][] = ["$agency:$row->line", (int) $row->direction, "$agency:$service", $times];
                    }
                }
            }
        }

        return response()->json(['days' => (object) $days, 'stops' => (object) $stops])->header('Cache-Control', 'private, max-age=900');
    }
}
