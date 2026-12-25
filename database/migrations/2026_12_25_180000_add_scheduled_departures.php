<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('transit_imports', fn (Blueprint $table) => $table->json('calendar')->nullable());
        Schema::table('transit_line_stops', function (Blueprint $table): void {
            $table->mediumText('departures')->nullable();
            $table->index(['agency', 'stop']);
        });
    }

    public function down(): void
    {
        Schema::table('transit_line_stops', function (Blueprint $table): void {
            $table->dropIndex(['agency', 'stop']);
            $table->dropColumn('departures');
        });
        Schema::table('transit_imports', fn (Blueprint $table) => $table->dropColumn('calendar'));
    }
};
