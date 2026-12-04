<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use App\Models\EnterpriseConfig;
use App\Services\PusherService;

class EnterpriseSettingController extends Controller
{
    /**
     * Display the General Settings Page (Pusher & Real-time Configurations)
     */
    public function index()
    {
        return inertia('Pages/Settings/EnterpriseSettings');
    }

    /**
     * Get all Pusher & system configurations
     */
    public function getPusherSettings()
    {
        return response()->json([
            'success' => true,
            'data' => [
                // Project Pusher (Pusher is used only for project events; tracker uses Ably)
                'pusher_project_app_id' => EnterpriseConfig::get('pusher_project_app_id', env('PUSHER_APP_ID', '2213858')),
                'pusher_project_key' => EnterpriseConfig::get('pusher_project_key', env('PUSHER_APP_KEY', '8946887373959785369f')),
                'pusher_project_secret' => EnterpriseConfig::get('pusher_project_secret', env('PUSHER_APP_SECRET', '4ce2b3c5c21f23cdac8b')),
                'pusher_project_cluster' => EnterpriseConfig::get('pusher_project_cluster', env('PUSHER_APP_CLUSTER', 'ap1')),
            ]
        ]);
    }

    /**
     * Update Pusher settings for project and/or tracker
     */
    public function updatePusherSettings(Request $request)
    {
        $validated = $request->validate([
            'pusher_project_app_id' => 'required',
            'pusher_project_key' => 'required',
            'pusher_project_secret' => 'required',
            'pusher_project_cluster' => 'required',
        ]);

        foreach ($validated as $key => $val) {
            EnterpriseConfig::set($key, (string)$val);
        }

        return response()->json([
            'success' => true,
            'message' => 'Pusher real-time configuration updated successfully.'
        ]);
    }

    /**
     * Test connection for Pusher credentials
     */
    public function testPusherConnection(Request $request)
    {
        $appId = trim((string)$request->input('app_id', ''));
        $key = trim((string)$request->input('key', ''));
        $secret = trim((string)$request->input('secret', ''));
        $cluster = trim((string)$request->input('cluster', 'ap1'));

        if (!$appId || !$key || !$secret) {
            return response()->json([
                'success' => false,
                'message' => 'App ID, Key, and Secret are required to test connection.'
            ], 422);
        }

        $res = PusherService::testConnection($appId, $key, $secret, $cluster);

        return response()->json($res, $res['success'] ? 200 : 400);
    }
}
