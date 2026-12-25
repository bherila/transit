<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * The parts of each agency's GTFS timetable the app needs. stop_times is not stored: live feeds
 * carry the times, and transit_line_stops keeps which lines serve which stops.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('transit_lines', function (Blueprint $table): void {
            $table->id();
            $table->string('agency', 16);
            $table->string('code', 64);
            $table->string('name');
            $table->string('color', 6);
            $table->string('text_color', 6);
            $table->unsignedSmallInteger('mode');
            $table->json('headsigns');
            $table->unique(['agency', 'code']);
        });

        Schema::create('transit_stops', function (Blueprint $table): void {
            $table->id();
            $table->string('agency', 16);
            $table->string('stop', 64);
            $table->string('feed_stop', 64);
            $table->string('name');
            $table->decimal('latitude', 9, 6);
            $table->decimal('longitude', 9, 6);
            $table->unique(['agency', 'stop']);
        });

        Schema::create('transit_trips', function (Blueprint $table): void {
            $table->id();
            $table->string('agency', 16);
            $table->string('trip', 96);
            $table->string('line', 64);
            $table->unsignedTinyInteger('direction');
            $table->string('headsign');
            $table->unique(['agency', 'trip']);
        });

        Schema::create('transit_line_stops', function (Blueprint $table): void {
            $table->id();
            $table->string('agency', 16);
            $table->string('line', 64);
            $table->unsignedTinyInteger('direction');
            $table->string('stop', 64);
            $table->unique(['agency', 'line', 'direction', 'stop']);
        });

        Schema::create('transit_imports', function (Blueprint $table): void {
            $table->string('agency', 16)->primary();
            $table->string('version', 64);
            $table->timestamp('imported_at');
        });
    }

    public function down(): void
    {
        foreach (['transit_imports', 'transit_line_stops', 'transit_trips', 'transit_stops', 'transit_lines'] as $table) {
            Schema::dropIfExists($table);
        }
    }
};
