<?php

namespace Tests\Feature\Transit;

use App\Transit\Gtfs\TimetableImporter;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use RuntimeException;
use Tests\Support\TransitFixtures as Fixtures;
use Tests\TestCase;

final class TimetableImportTest extends TestCase
{
    use RefreshDatabase;

    public function test_it_keeps_what_runs_and_cleans_up_names_and_colors(): void
    {
        Fixtures::importAll();

        $this->assertSame(['14', 'J'], DB::table('transit_lines')->where('agency', 'SF')->orderBy('code')->pluck('code')->all());
        $this->assertSame('Mission & 24th', DB::table('transit_lines')->where('code', '14')->value('name'));
        $this->assertSame('FFFFFF', DB::table('transit_lines')->where('code', 'J')->value('text_color'));
        $this->assertSame('Ferry, Plaza', DB::table('transit_trips')->where('trip', 'b1')->value('headsign'));
        $this->assertDatabaseMissing('transit_stops', ['stop' => 's9']);
    }

    public function test_two_directions_published_as_two_routes_become_one_line(): void
    {
        config(['transit.regions.bay-area.agencies.BA.last_stop_names' => ['24th St Mission' => '24th St']]);
        Fixtures::importAll();

        $line = DB::table('transit_lines')->where('agency', 'BA')->sole();
        $this->assertSame(['Yellow', 'Yellow Line', '000000'], [$line->code, $line->name, $line->text_color]);
        $this->assertSame(['0' => '16th St Mission', '1' => '24th St'], (array) json_decode($line->headsigns), 'named after where each ends');
        $this->assertDatabaseHas('transit_trips', ['trip' => 'y1', 'last_stop' => '902', 'headsign' => '16th St Mission']);
        $this->assertDatabaseHas('transit_trips', ['trip' => 'j1', 'last_stop' => 's2', 'headsign' => 'Balboa Park']);
        $this->assertDatabaseHas('transit_stops', ['agency' => 'BA', 'stop' => '901', 'feed_stop' => 'M20-1']);
    }

    public function test_duplicate_trip_ids_cannot_silently_overwrite_a_direction(): void
    {
        Fixtures::importAll();
        try {
            (new TimetableImporter)->import(Fixtures::agency('SF'), Fixtures::zip([
                'routes.txt' => "route_id,route_type\nJ,0\n",
                'trips.txt' => "route_id,trip_id,direction_id\nJ,1,0\nJ,1,1\n",
            ]));
            $this->fail('A duplicate trip was accepted.');
        } catch (RuntimeException $error) {
            $this->assertStringContainsString('Duplicate trip', $error->getMessage());
        }
        $this->assertDatabaseHas('transit_trips', ['trip' => 'j1', 'last_stop' => 's2']);
    }

    public function test_a_bad_timetable_leaves_the_last_one_in_place(): void
    {
        Fixtures::importAll();
        $before = DB::table('transit_trips')->count();

        try {
            (new TimetableImporter)->import(Fixtures::agency('SF'), Fixtures::zip([
                'routes.txt' => "route_id,route_type\n", 'trips.txt' => "route_id,trip_id\n",
                'stops.txt' => "stop_id,stop_name,stop_lat,stop_lon\n", 'stop_times.txt' => "trip_id,stop_id\n",
            ]));
            $this->fail('An empty timetable was accepted.');
        } catch (RuntimeException) {
            $this->assertSame($before, DB::table('transit_trips')->count());
        }
    }
}
