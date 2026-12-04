<?php

namespace App\Services;

use App\Models\EnterpriseConfig;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

/**
 * Production Ably REST & TokenRequest service for Enterprise Tracker.
 * - Uses Token Auth (clientId = 'enterprise-server') so it satisfies Ably's
 *   strict "Identified clients only" channel rule on tenant:*.
 * - Reads `tracker_ably_api_key` from EnterpriseConfig (changeable from Dashboard) with .env fallback.
 */
class AblyService
{
    private string $keyName = '';
    private string $keySecret = '';
    private static ?string $cachedToken = null;
    private static int $cachedTokenExpiresAt = 0;

    public function __construct()
    {
        $raw = '';
        try {
            $raw = (string) (EnterpriseConfig::get('tracker_ably_api_key') ?: '');
        } catch (\Throwable) {
            $raw = '';
        }
        if ($raw === '') {
            $raw = (string) env('ABLY_API_KEY', '');
        }
        if (str_contains($raw, ':')) {
            [$this->keyName, $this->keySecret] = explode(':', $raw, 2);
        }
    }

    public function isConfigured(): bool
    {
        return $this->keyName !== '' && $this->keySecret !== '';
    }

    private function httpClient(int $timeout = 8)
    {
        $client = Http::timeout($timeout);
        if (app()->environment('local') || !ini_get('curl.cainfo')) {
            $client = $client->withoutVerifying();
        }
        return $client;
    }

    private function getServerAccessToken(): ?string
    {
        if (self::$cachedToken && time() < self::$cachedTokenExpiresAt) {
            return self::$cachedToken;
        }

        $tokenReq = $this->createTokenRequest('enterprise-server', ['tenant:*' => ['publish', 'subscribe', 'presence']]);
        if (empty($tokenReq['configured'])) {
            return null;
        }

        try {
            $resp = $this->httpClient(8)->post(
                'https://rest.ably.io/keys/' . rawurlencode($tokenReq['keyName']) . '/requestToken',
                [
                    'keyName' => $tokenReq['keyName'],
                    'ttl' => $tokenReq['ttl'],
                    'timestamp' => $tokenReq['timestamp'],
                    'capability' => $tokenReq['capability'],
                    'clientId' => $tokenReq['clientId'],
                    'nonce' => $tokenReq['nonce'],
                    'mac' => $tokenReq['mac'],
                ]
            );
            if ($resp->successful()) {
                self::$cachedToken = $resp->json('token');
                self::$cachedTokenExpiresAt = time() + 3000;
                return self::$cachedToken;
            }
            Log::warning('[Enterprise AblyService] Server token exchange failed: ' . $resp->body());
        } catch (\Throwable $e) {
            Log::warning('[Enterprise AblyService] Server token exchange error: ' . $e->getMessage());
        }

        return null;
    }

    public function createTokenRequest(string $clientId, array $capability, int $ttlMs = 3600000): array
    {
        if (!$this->isConfigured()) {
            return ['configured' => false, 'message' => 'ABLY_API_KEY not configured'];
        }

        $timestamp = (int) round(microtime(true) * 1000);
        $nonce = Str::random(16);
        $capJson = json_encode($capability, JSON_UNESCAPED_SLASHES);

        $signText = implode("\n", [
            $this->keyName,
            (string) $ttlMs,
            $capJson,
            $clientId,
            (string) $timestamp,
            $nonce,
            '',
        ]);

        $mac = base64_encode(hash_hmac('sha256', $signText, $this->keySecret, true));

        return [
            'configured' => true,
            'keyName' => $this->keyName,
            'ttl' => $ttlMs,
            'timestamp' => $timestamp,
            'capability' => $capJson,
            'clientId' => $clientId,
            'nonce' => $nonce,
            'mac' => $mac,
        ];
    }

    public function publish(string $channel, string $eventName, array $data = []): bool
    {
        $token = $this->getServerAccessToken();
        if (!$token) {
            return false;
        }

        try {
            $encodedChannel = rawurlencode($channel);
            $resp = $this->httpClient(6)
                ->withToken($token)
                ->post("https://rest.ably.io/channels/{$encodedChannel}/messages", [
                    'name' => $eventName,
                    'clientId' => 'enterprise-server',
                    'data' => $data,
                ]);
            if (!$resp->successful()) {
                Log::warning("Enterprise Ably publish HTTP {$resp->status()} on {$channel}: " . $resp->body());
            }
            return $resp->successful();
        } catch (\Throwable $e) {
            Log::warning("Enterprise Ably publish failed on {$channel}: " . $e->getMessage());
            return false;
        }
    }

    public function publishWithRetry(string $channel, string $eventName, array $data = [], int $maxAttempts = 2): array
    {
        $attempts = 0;
        $max = max(1, min(3, $maxAttempts));
        while ($attempts < $max) {
            $attempts++;
            if ($this->publish($channel, $eventName, $data)) {
                return ['ok' => true, 'attempts' => $attempts];
            }
            if ($attempts < $max) {
                usleep(300000);
            }
        }
        return ['ok' => false, 'attempts' => $attempts];
    }
}
