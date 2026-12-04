<?php

namespace App\Services;

use Pusher\Pusher;
use App\Models\EnterpriseConfig;
use Illuminate\Support\Facades\Log;

class PusherService
{
    /**
     * Broadcast an event to the Project Pusher channel.
     * Standalone and failsafe: if Pusher fails (network/quota/invalid keys),
     * it logs a warning and returns FALSE, NEVER stopping or throwing an error in Laravel.
     *
     * @param string $channel e.g. 'project-channel'
     * @param string $event e.g. 'event-project-updated'
     * @param array $data Event payload
     * @return bool
     */
    public static function broadcastProject(string $channel, string $event, array $data = []): bool
    {
        try {
            $key = EnterpriseConfig::get('pusher_project_key') ?: env('PUSHER_APP_KEY', '8946887373959785369f');
            $secret = EnterpriseConfig::get('pusher_project_secret') ?: env('PUSHER_APP_SECRET', '4ce2b3c5c21f23cdac8b');
            $appId = EnterpriseConfig::get('pusher_project_app_id') ?: env('PUSHER_APP_ID', '2213858');
            $cluster = EnterpriseConfig::get('pusher_project_cluster') ?: env('PUSHER_APP_CLUSTER', 'ap1');

            if (!$key || !$secret || !$appId) {
                Log::warning("PusherService: Missing project Pusher credentials in enterprise_configs.");
                return false;
            }

            $options = [
                'cluster' => $cluster,
                'useTLS' => true,
            ];

            // 5 second timeout with non-blocking Guzzle client
            $client = new \GuzzleHttp\Client([
                'timeout' => 5,
                'connect_timeout' => 3,
                'verify' => false,
            ]);

            $pusher = new Pusher($key, $secret, $appId, $options, $client);
            $pusher->trigger($channel, $event, $data);

            return true;
        } catch (\Throwable $e) {
            // Standalone failsafe: NEVER break caller execution
            Log::warning("PusherService Project broadcast failed (non-blocking): " . $e->getMessage());
            return false;
        }
    }

    /**
     * Broadcast an event to the Tracker Pusher channel.
     *
     * @param string $channel e.g. 'tracker-status-channel'
     * @param string $event e.g. 'event-screenshot-captured'
     * @param array $data Event payload
     * @return bool
     */
    public static function broadcastTracker(string $channel, string $event, array $data = []): bool
    {
        try {
            // First check if dedicated tracker keys exist in enterprise_configs
            $key = EnterpriseConfig::get('pusher_tracker_key');
            $secret = EnterpriseConfig::get('pusher_tracker_secret');
            $appId = EnterpriseConfig::get('pusher_tracker_app_id');
            $cluster = EnterpriseConfig::get('pusher_tracker_cluster');

            // Fallback to primary project pusher keys if tracker keys are empty
            if (!$key || !$secret || !$appId) {
                $key = EnterpriseConfig::get('pusher_project_key') ?: env('PUSHER_APP_KEY', '8946887373959785369f');
                $secret = EnterpriseConfig::get('pusher_project_secret') ?: env('PUSHER_APP_SECRET', '4ce2b3c5c21f23cdac8b');
                $appId = EnterpriseConfig::get('pusher_project_app_id') ?: env('PUSHER_APP_ID', '2213858');
                $cluster = EnterpriseConfig::get('pusher_project_cluster') ?: env('PUSHER_APP_CLUSTER', 'ap1');
            }

            if (!$key || !$secret || !$appId) {
                Log::warning("PusherService: Missing tracker Pusher credentials in enterprise_configs.");
                return false;
            }

            $options = [
                'cluster' => $cluster ?: 'ap1',
                'useTLS' => true,
            ];

            $client = new \GuzzleHttp\Client([
                'timeout' => 5,
                'connect_timeout' => 3,
                'verify' => false,
            ]);

            $pusher = new Pusher($key, $secret, $appId, $options, $client);
            $pusher->trigger($channel, $event, $data);

            return true;
        } catch (\Throwable $e) {
            Log::warning("PusherService Tracker broadcast failed (non-blocking): " . $e->getMessage());
            return false;
        }
    }

    /**
     * Test connection for given Pusher credentials.
     *
     * @param string $appId
     * @param string $key
     * @param string $secret
     * @param string $cluster
     * @return array [success => bool, message => string]
     */
    public static function testConnection(string $appId, string $key, string $secret, string $cluster): array
    {
        try {
            $options = [
                'cluster' => $cluster ?: 'ap1',
                'useTLS' => true,
            ];

            $client = new \GuzzleHttp\Client([
                'timeout' => 5,
                'connect_timeout' => 3,
                'verify' => false,
            ]);

            $pusher = new Pusher($key, $secret, $appId, $options, $client);
            
            // Sending a test ping event on a test channel
            $result = $pusher->trigger('test-ping-channel', 'ping-event', ['time' => time(), 'status' => 'online']);
            
            return [
                'success' => true,
                'message' => 'Successfully connected to Pusher and sent test ping!'
            ];
        } catch (\Throwable $e) {
            return [
                'success' => false,
                'message' => 'Pusher connection failed: ' . $e->getMessage()
            ];
        }
    }
}
