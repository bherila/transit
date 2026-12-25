<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('user_pins', function (Blueprint $table): void {
            $table->json('targets')->nullable();
            $table->unsignedBigInteger('revision')->default(0);
        });
    }

    public function down(): void
    {
        Schema::table('user_pins', fn (Blueprint $table) => $table->dropColumn(['targets', 'revision']));
    }
};
