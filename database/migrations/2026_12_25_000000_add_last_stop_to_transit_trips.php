<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Where each trip ends. Null until the agency's timetable is next imported. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('transit_trips', fn (Blueprint $table) => $table->string('last_stop', 64)->nullable());
    }

    public function down(): void
    {
        Schema::table('transit_trips', fn (Blueprint $table) => $table->dropColumn('last_stop'));
    }
};
