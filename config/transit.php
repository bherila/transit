<?php

/*
| Regions and the agencies in them. Adding a region is mostly an entry here: its bounds, time
| zone, credit line and agencies, each with a GTFS timetable and a GTFS-realtime feed.
|
| `{key}` in a URL is replaced with the source's API key when it is fetched, and never logged.
*/

$source511 = 'https://api.511.org/transit';

return [

    // Requests to one source in any hour, across every feed. 511.org allows 60 by default. The
    // intervals below use 56 (Muni 40, Caltrain 10, alerts 6), leaving room for one timetable.
    'sources' => [
        '511' => [
            'key' => env('TRANSIT_511_API_KEY'),
            'hourly_limit' => (int) env('TRANSIT_511_HOURLY_LIMIT', 58),
        ],
    ],

    // Shown in the region list as not ready yet.
    'planned' => [
        ['name' => 'Seattle', 'note' => ''],
        ['name' => 'New York and New Jersey', 'note' => 'MTA and NJ Transit.'],
    ],

    'regions' => [
        'bay-area' => [
            'name' => 'SF Bay Area',
            'timezone' => 'America/Los_Angeles',
            // South, west, north, east.
            'bounds' => [36.9, -123.1, 38.6, -121.2],
            'credit' => ['text' => 'Data provided by 511.org', 'url' => 'https://511.org'],
            'alerts' => [
                'source' => '511',
                'url' => $source511.'/servicealerts?agency=RG&api_key={key}',
                'refresh_seconds' => (int) env('TRANSIT_ALERTS_REFRESH_SECONDS', 600),
            ],
            'agencies' => [
                'SF' => [
                    'name' => 'Muni',
                    'source' => '511',
                    'timetable' => $source511.'/datafeeds?operator_id=SF&api_key={key}',
                    'feed' => $source511.'/tripupdates?agency=SF&api_key={key}',
                    'refresh_seconds' => (int) env('TRANSIT_MUNI_REFRESH_SECONDS', 90),
                ],
                'BA' => [
                    'name' => 'BART',
                    'source' => '511',
                    'timetable' => $source511.'/datafeeds?operator_id=BA&api_key={key}',
                    // BART's own feed needs no key. It numbers platforms its own way, so its
                    // stop codes link them to the timetable above.
                    'stop_codes' => 'https://www.bart.gov/dev/schedules/google_transit.zip',
                    'feed' => 'https://api.bart.gov/gtfsrt/tripupdate.aspx',
                    'feed_source' => null,
                    'refresh_seconds' => 60,
                    // Yellow-N and Yellow-S are the two directions of one line.
                    'line_suffix' => '/-[NS]$/',
                    // Trains to Antioch are published as "SFO / SF / Antioch", so they are named
                    // after their last stop. These are the ones people know by a shorter name.
                    'last_stop_names' => [
                        'San Francisco International Airport' => 'SFO Airport',
                        'Millbrae (Caltrain Transfer Platform)' => 'Millbrae',
                    ],
                ],
                'CT' => [
                    'name' => 'Caltrain',
                    'source' => '511',
                    'timetable' => $source511.'/datafeeds?operator_id=CT&api_key={key}',
                    'feed' => $source511.'/tripupdates?agency=CT&api_key={key}',
                    'refresh_seconds' => (int) env('TRANSIT_CALTRAIN_REFRESH_SECONDS', 360),
                ],
            ],
        ],
    ],

];
