<?php

namespace Tests\Feature\Transit;

use Illuminate\Support\Facades\Schedule;
use Tests\Support\TransitFixtures;
use Tests\TestCase;

final class ImportScheduleTest extends TestCase
{
    public function test_only_the_overnight_import_processes_get_the_larger_limit(): void
    {
        $imports = [];
        $refresh = false;
        foreach (Schedule::events() as $event) {
            $command = (string) $event->command;
            if (str_contains($command, 'transit:import')) {
                $this->assertStringContainsString(' -d memory_limit=1G ', $command);
                $this->assertTrue($event->withoutOverlapping);
                $imports[] = trim(explode('transit:import ', $command)[1], "'\"");
            } elseif (str_contains($command, 'transit:refresh')) {
                $this->assertStringNotContainsString('memory_limit', $command);
                $refresh = true;
            }
        }
        $this->assertTrue($refresh);
        $this->assertSame(array_keys(TransitFixtures::region()->agencies), $imports);
    }
}
