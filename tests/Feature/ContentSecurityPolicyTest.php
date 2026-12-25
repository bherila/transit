<?php

namespace Tests\Feature;

use Tests\TestCase;

/**
 * The layout's inline scripts must carry the policy's nonce. Without it, the enforced
 * policy blocks them in the browser while every server-side check still passes.
 */
class ContentSecurityPolicyTest extends TestCase
{
    public function test_pages_send_the_enforced_policy(): void
    {
        $this->withoutVite();

        $policy = (string) $this->get('/')->assertOk()->headers->get('Content-Security-Policy');

        $this->assertStringContainsString("default-src 'self'", $policy);
        $this->assertStringContainsString("object-src 'none'", $policy);
        $this->assertStringContainsString("frame-ancestors 'none'", $policy);
        $this->assertMatchesRegularExpression("/script-src 'self'[^;]*static\\.cloudflareinsights\\.com/", $policy);
        $this->assertMatchesRegularExpression('/connect-src [^;]*cloudflareinsights\.com/', $policy);
    }

    public function test_every_inline_script_carries_the_request_nonce(): void
    {
        $this->withoutVite();

        $response = $this->get('/')->assertOk();
        $policy = (string) $response->headers->get('Content-Security-Policy');

        if (preg_match("/script-src [^;]*'nonce-([^']+)'/", $policy, $nonce) !== 1) {
            $this->fail("script-src has no nonce: {$policy}");
        }
        // Vite's own tags are left out here, so what remains is what the page itself wrote.
        preg_match_all('/<script\b[^>]*>/i', (string) $response->getContent(), $tags);
        $this->assertSame([], preg_grep('/nonce="'.preg_quote($nonce[1], '/').'"/', $tags[0], PREG_GREP_INVERT));
    }
}
