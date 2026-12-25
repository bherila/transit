<?php

namespace Tests\Feature\Transit;

use App\Transit\Gtfs\TimetableImporter;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Support\TransitFixtures as Fixtures;
use Tests\TestCase;

final class ScheduleTest extends TestCase
{
    use RefreshDatabase;

    public function test_exceptions_override_weekdays_and_only_boardable_stops_are_sent(): void
    {
        $this->travelTo('2026-03-08 20:00:00');
        (new TimetableImporter)->import(Fixtures::agency('SF'), Fixtures::zip([
            'routes.txt' => "route_id,route_type\nA,3\n",
            'trips.txt' => "route_id,trip_id,service_id\nA,t,regular\nA,u,special\n",
            'stops.txt' => "stop_id,stop_name,stop_lat,stop_lon\na,Park,0,0\nb,Lake,1,1\nc,Pond,2,2\n",
            'stop_times.txt' => "trip_id,stop_id,stop_sequence,departure_time,pickup_type\nt,c,3,26:00:00,0\nt,b,2,25:30:00,1\nt,a,1,25:00:00,0\nu,a,1,04:00:00,0\nu,c,2,05:00:00,0\n",
            'calendar.txt' => "service_id,saturday,sunday,start_date,end_date\nregular,1,1,20260307,20260308\n",
            'calendar_dates.txt' => "service_id,date,exception_type\nregular,20260308,2\nspecial,20260308,1\n",
        ]));
        $result = $this->getJson('/api/regions/bay-area/schedule?stops=SF:a,SF:b,SF:c')->assertOk()->json();
        $this->assertSame([strtotime('2026-03-07 08:00 UTC')], $result['days']['SF:regular']);
        $this->assertSame([strtotime('2026-03-08 07:00 UTC')], $result['days']['SF:special']);
        $this->assertSame(['SF:a' => [['SF:A', 0, 'SF:regular', [90000]], ['SF:A', 0, 'SF:special', [14400]]]], $result['stops']);
    }
}
