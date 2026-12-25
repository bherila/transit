<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** A signed-in person's pinned lines, by region, so their devices agree. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('user_pins', function (Blueprint $table): void {
            $table->foreignId('user_id')->primary()->constrained()->cascadeOnDelete();
            $table->json('pins');
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('user_pins');
    }
};
