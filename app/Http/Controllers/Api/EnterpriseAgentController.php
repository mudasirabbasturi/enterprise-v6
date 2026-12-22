<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\CompanyNotification;
use App\Models\DeviceCommandQueue;
use App\Models\EnterpriseConfig;
use App\Models\TrackerMachine;
use App\Models\TrackerRelease;
use App\Models\User;
use App\Models\UserActivity;
use App\Models\UserScreenshot;
use App\Services\AblyService;
use App\Services\GoogleDriveService;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;

class EnterpriseAgentController extends Controller
{
    public const CHANNEL_PREFIX = 'tenant:1';

    public static function getSettings(): array
    {
        $saved = EnterpriseConfig::get('tracker_settings', []);
        if (!is_array($saved)) {
            $saved = [];
        }
        return array_merge([
            'screenshot_interval' => 120,
            'standby_poll_interval_sec' => 30,
            'webp_quality' => 75,
            'deduplication_enabled' => true,
            'default_capture_mode' => 'combined',
            'screenshot_storage' => 'google_drive_fallback',
            'call_mode' => 'auto_connect',
            'notification_retention_days' => 7,
            'notification_sound_enabled' => true,
            'notification_sound' => 'chime',
            'remote_api_base_url' => null,
            'idle_threshold_mins' => 5,
            'break_threshold_mins' => 15,
            'admin_logout_password' => 'Admin@2026',
            'global_allowed_ips' => [],
            'sensitive_apps' => ['1Password', 'Bitwarden', 'KeePass'],
        ], $saved);
    }

    public function ping()
    {
        return response()->json([
            'status' => 'ok',
            'service' => 'Bidwinners Enterprise Tracker API',
            'time' => now()->toIso8601String(),
        ]);
    }

    public function registerMachine(Request $request)
    {
        $data = $request->validate([
            'machine_id' => 'required|string|max:100',
            'hostname' => 'nullable|string|max:120',
            'os' => 'nullable|string|max:120',
            'mac_address' => 'nullable|string|max:64',
            'app_version' => 'nullable|string|max:32',
        ]);

        $machine = TrackerMachine::updateOrCreate(
            ['machine_id' => $data['machine_id']],
            [
                'hostname' => $data['hostname'] ?? 'WORKSTATION',
                'os' => $data['os'] ?? 'Windows',
                'mac_address' => $data['mac_address'] ?? null,
                'ip_address' => $request->ip(),
                'app_version' => $data['app_version'] ?? '3.2.1',
                'runner_status' => 'standby_polling',
                'last_ping_at' => now(),
            ]
        );

        $settings = self::getSettings();
        return response()->json([
            'ok' => true,
            'machine' => $machine,
            'standby_poll_interval_sec' => $settings['standby_poll_interval_sec'],
        ]);
    }

    public function standbyPing(Request $request)
    {
        $data = $request->validate([
            'machine_id' => 'required|string|max:100',
            'hostname' => 'nullable|string|max:120',
            'os' => 'nullable|string|max:120',
            'mac_address' => 'nullable|string|max:64',
            'app_version' => 'nullable|string|max:32',
        ]);

        $machine = TrackerMachine::firstOrCreate(
            ['machine_id' => $data['machine_id']],
            [
                'hostname' => $data['hostname'] ?? 'WORKSTATION',
                'os' => $data['os'] ?? 'Windows',
                'mac_address' => $data['mac_address'] ?? null,
                'ip_address' => $request->ip(),
                'app_version' => $data['app_version'] ?? '3.2.1',
                'runner_status' => 'standby_polling',
                'last_ping_at' => now(),
            ]
        );

        $command = $machine->pending_command;
        $updateFields = [
            'ip_address' => $request->ip(),
            'last_ping_at' => now(),
            'pending_command' => null,
        ];
        if (!empty($data['hostname'])) $updateFields['hostname'] = $data['hostname'];
        if (!empty($data['os'])) $updateFields['os'] = $data['os'];
        if (!empty($data['mac_address'])) $updateFields['mac_address'] = $data['mac_address'];
        if (!empty($data['app_version'])) $updateFields['app_version'] = $data['app_version'];
        $machine->update($updateFields);

        if (is_array($command) && !empty($command['action'])) {
            DeviceCommandQueue::where('machine_id', $machine->machine_id)
                ->where('action', $command['action'])
                ->where('status', 'pending')
                ->update(['status' => 'delivered', 'delivered_at' => now()]);
        }

        $settings = self::getSettings();
        return response()->json([
            'ok' => true,
            'standby_poll_interval_sec' => $settings['standby_poll_interval_sec'],
            'command' => $command,
        ]);
    }

    public function login(Request $request)
    {
        $data = $request->validate([
            'email' => 'required|email',
            'password' => 'required|string',
            'machine_id' => 'required|string|max:100',
            'hostname' => 'nullable|string|max:120',
            'mac_address' => 'nullable|string|max:64',
            'os' => 'nullable|string|max:120',
            'app_version' => 'nullable|string|max:32',
        ]);

        $user = User::where('email', $data['email'])->first();
        if (!$user || !Hash::check($data['password'], $user->password)) {
            return response()->json(['message' => 'Invalid email or password'], 401);
        }

        $clientIp = $request->ip();
        if (!$this->isIpAllowed($user, $clientIp)) {
            return response()->json([
                'message' => "Login blocked by IP Policy. Your IP ({$clientIp}) is not whitelisted.",
                'blocked_ip' => $clientIp,
            ], 403);
        }

        $machine = TrackerMachine::updateOrCreate(
            ['machine_id' => $data['machine_id']],
            [
                'user_id' => $user->id,
                'hostname' => $data['hostname'] ?? 'WORKSTATION',
                'os' => $data['os'] ?? 'Windows',
                'mac_address' => $data['mac_address'] ?? null,
                'ip_address' => $clientIp,
                'app_version' => $data['app_version'] ?? '3.2.1',
                'runner_status' => 'active_socket',
                'pending_command' => null,
                'last_ping_at' => now(),
            ]
        );

        $token = $user->createToken("enterprise-tracker:{$machine->machine_id}")->plainTextToken;

        return response()->json([
            'token' => $token,
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'subscriber_id' => 1, // Single-company channel compatibility
            ],
            'config' => $this->buildAgentConfig($user, $machine),
        ]);
    }

    public function config(Request $request)
    {
        $user = $request->user();
        $machineId = $request->query('machine_id');
        $machine = $machineId ? TrackerMachine::where('machine_id', $machineId)->first() : null;

        if ($machine) {
            $machinePatch = [
                'last_ping_at' => now(),
                'ip_address' => $request->ip(),
                'runner_status' => 'active_socket',
            ];
            $appVer = trim((string) $request->query('app_version', ''));
            if ($appVer !== '') {
                $machinePatch['app_version'] = mb_substr($appVer, 0, 32);
            }
            $machine->update($machinePatch);
        }

        $cfg = $this->buildAgentConfig($user, $machine);

        if ($machine && is_array($machine->pending_command)) {
            $pendingAction = $machine->pending_command['action'] ?? null;
            if ($pendingAction === 'force_logout') {
                $cfg['force_logout'] = true;
                $machine->update(['pending_command' => null]);
                DeviceCommandQueue::where('machine_id', $machine->machine_id)
                    ->where('action', 'force_logout')
                    ->where('status', 'pending')
                    ->update(['status' => 'delivered', 'delivered_at' => now()]);
            } elseif ($pendingAction === 'update_tracker') {
                $cfg['update_tracker'] = $machine->pending_command;
                $machine->update(['pending_command' => null]);
                DeviceCommandQueue::where('machine_id', $machine->machine_id)
                    ->where('action', 'update_tracker')
                    ->where('status', 'pending')
                    ->update(['status' => 'delivered', 'delivered_at' => now()]);
            }
        }

        return response()->json($cfg);
    }

    public function latestRelease()
    {
        $release = TrackerRelease::where('is_active', true)->latest('id')->first();
        if (!$release) {
            return response()->json(['available' => false, 'release' => null]);
        }

        return response()->json([
            'available' => true,
            'release' => [
                'id' => $release->id,
                'version' => $release->version,
                'package_type' => $release->package_type,
                'download_url' => $release->download_url,
                'sha256' => $release->sha256,
                'release_notes' => $release->release_notes,
                'is_mandatory' => (bool) $release->is_mandatory,
                'created_at' => $release->created_at?->toIso8601String(),
            ],
        ]);
    }

    public function notifications(Request $request)
    {
        $user = $request->user();
        $settings = self::getSettings();
        $retentionDays = max(1, (int) ($settings['notification_retention_days'] ?? 7));

        CompanyNotification::where(function ($q) use ($retentionDays) {
            $q->where(function ($q2) {
                $q2->whereNotNull('expires_at')->where('expires_at', '<', now());
            })->orWhere('created_at', '<', now()->subDays($retentionDays));
        })->delete();

        $rows = CompanyNotification::latest('id')
            ->limit(100)
            ->get()
            ->filter(function ($n) use ($user) {
                if ($n->target_type === 'all') return true;
                $ids = array_map('intval', $n->target_user_ids ?? []);
                return in_array((int) $user->id, $ids, true);
            })
            ->values()
            ->map(fn ($n) => [
                'id' => $n->id,
                'title' => $n->title,
                'message' => $n->message,
                'priority' => $n->priority,
                'sound' => $n->sound ?? 'default',
                'show_on_top' => (bool) ($n->show_on_top ?? false),
                'created_by' => $n->created_by ?? 'Admin',
                'created_at' => $n->created_at?->toIso8601String(),
                'expires_at' => $n->expires_at?->toIso8601String(),
            ]);

        $dueTodayRows = \App\Services\ProjectDueNotifier::getDueTodayForUser((int) $user->id);
        $merged = array_merge($dueTodayRows, $rows->all());

        return response()->json([
            'retention_days' => $retentionDays,
            'notifications' => $merged,
        ]);
    }

    public function ablyToken(Request $request, AblyService $ably)
    {
        $user = $request->user();
        $machineId = $request->query('machine_id', 'unknown');
        $prefix = self::CHANNEL_PREFIX;

        $capability = [
            "{$prefix}:device:{$machineId}" => ['subscribe', 'publish'],
            "{$prefix}:config" => ['subscribe'],
            "{$prefix}:monitor" => ['subscribe', 'publish', 'presence'],
            "{$prefix}:admin-calls" => ['publish'],
        ];

        return response()->json($ably->createTokenRequest("user-{$user->id}-{$machineId}", $capability));
    }

    public function uploadScreenshot(Request $request, AblyService $ably)
    {
        $data = $request->validate([
            'screenshot_id' => 'required|string|max:100',
            'machine_id' => 'required|string|max:100',
            'screenshot' => 'required|file|mimes:webp,jpg,jpeg,png|max:6144',
            'captured_at' => 'nullable|date',
            'capture_mode' => 'nullable|string',
            'monitor' => 'nullable|integer|min:1|max:8',
            'app_name' => 'nullable|string|max:120',
            'window_title' => 'nullable|string|max:255',
            'url' => 'nullable|string|max:512',
            'clicks' => 'nullable|integer|min:0',
            'keystrokes' => 'nullable|integer|min:0',
            'activity_pct' => 'nullable|integer|min:0|max:100',
            'queue_pending' => 'nullable|integer|min:0',
            'queue_failed' => 'nullable|integer|min:0',
        ]);

        if ($existing = UserScreenshot::where('screenshot_id', $data['screenshot_id'])->first()) {
            return response()->json(['ok' => true, 'duplicate' => true, 'screenshot' => $existing]);
        }

        $user = $request->user();
        $file = $request->file('screenshot');
        $ext = $file->getClientOriginalExtension() ?: 'webp';
        $filename = $data['screenshot_id'] . '.' . $ext;
        $sizeKb = max(1, (int) round($file->getSize() / 1024));

        $settings = self::getSettings();
        $storageMode = $settings['screenshot_storage'] ?? 'google_drive_fallback';

        $binaryContent = file_get_contents($file->getRealPath());
        $mime = $file->getMimeType() ?: 'image/webp';

        $driveFileId = null;
        $thumbnailUrl = null;
        $webViewLink = null;
        $localPath = null;

        // 1. Try Enterprise's GoogleDriveService first (unless storage mode is set to 'local')
        if ($storageMode !== 'local') {
            try {
                $gdrive = GoogleDriveService::fromDatabase();
                $quota = $gdrive->getStorageQuota();
                if ($quota && ($quota['is_full'] || ($quota['free'] !== null && $quota['free'] < (strlen($binaryContent) + 1048576)))) {
                    Log::warning('[EnterpriseAgent] Google Drive out of space — auto-falling back to local folder.');
                } else {
                    $uploaded = $gdrive->uploadFile($binaryContent, $filename, $mime);
                    $driveFileId = $uploaded['id'] ?? $uploaded['file_id'] ?? null;
                    $thumbnailUrl = $uploaded['thumbnailLink'] ?? null;
                    $webViewLink = $uploaded['webViewLink'] ?? null;
                }
            } catch (\Throwable $e) {
                Log::warning('[EnterpriseAgent] Google Drive upload fallback to local disk: ' . $e->getMessage());
            }
        }

        // 2. Save to local public/uploads/screenshots/ if mode is 'local' or Drive isn't configured / out of space / failed
        if (!$driveFileId) {
            $relDir = 'uploads/screenshots/' . now()->format('Y-m') . '/user_' . $user->id;
            $absDir = public_path($relDir);
            if (!is_dir($absDir)) {
                @mkdir($absDir, 0775, true);
            }
            file_put_contents($absDir . DIRECTORY_SEPARATOR . $filename, $binaryContent);
            $localPath = $relDir . '/' . $filename;
        }

        $capturedAt = !empty($data['captured_at'])
            ? Carbon::parse($data['captured_at'])->setTimezone(config('app.timezone'))
            : now();

        $shot = UserScreenshot::create([
            'user_id' => $user->id,
            'screenshot_id' => $data['screenshot_id'],
            'machine_id' => $data['machine_id'],
            'file_path' => $localPath,
            'drive_file_id' => $driveFileId,
            'thumbnail_url' => $thumbnailUrl,
            'web_view_link' => $webViewLink,
            'screenshot_time' => $capturedAt,
            'app_name' => $data['app_name'] ?? 'Desktop',
            'window_title' => $data['window_title'] ?? null,
            'url' => $data['url'] ?? null,
            'capture_mode' => $data['capture_mode'] ?? ($user->capture_mode ?? 'combined'),
            'monitor' => $data['monitor'] ?? 1,
            'size_kb' => $sizeKb,
            'clicks' => (int) ($data['clicks'] ?? 0),
            'keystrokes' => (int) ($data['keystrokes'] ?? 0),
            'activity_pct' => (int) ($data['activity_pct'] ?? 0),
            'blurred' => (bool) ($user->privacy_blur ?? false),
        ]);

        TrackerMachine::where('machine_id', $data['machine_id'])->update([
            'queue_pending' => (int) ($data['queue_pending'] ?? 0),
            'queue_failed' => (int) ($data['queue_failed'] ?? 0),
            'last_ping_at' => now(),
            'runner_status' => 'active_socket',
        ]);

        $imageUrl = $driveFileId
            ? '/api/track/screenshot/image/' . $driveFileId
            : ($localPath ? '/' . ltrim($localPath, '/') : '');

        $ably->publish(self::CHANNEL_PREFIX . ':monitor', 'screenshot_uploaded', [
            'id' => $shot->id,
            'user_id' => $user->id,
            'user_name' => $user->name,
            'machine_id' => $data['machine_id'],
            'app_name' => $shot->app_name,
            'window_title' => $shot->window_title,
            'image_url' => $imageUrl,
            'captured_at' => $capturedAt->toIso8601String(),
        ]);

        return response()->json([
            'ok' => true,
            'id' => $shot->id,
            'image_url' => $imageUrl,
        ], 201);
    }

    public function syncActivity(Request $request)
    {
        $data = $request->validate([
            'machine_id' => 'required|string|max:100',
            'segments' => 'required|array',
        ]);

        $user = $request->user();
        if (is_array($request->input('audio_info'))) {
            self::saveUserAudioInfo((int) $user->id, $request->input('audio_info'));
        }
        $appVer = trim((string) $request->input('app_version', ''));
        if ($appVer !== '' && !empty($data['machine_id'])) {
            TrackerMachine::where('machine_id', $data['machine_id'])->update([
                'app_version' => mb_substr($appVer, 0, 32),
                'last_ping_at' => now(),
            ]);
        }
        foreach ($data['segments'] as $seg) {
            try {
                $isIdle = isset($seg['is_idle'])
                    ? (bool) $seg['is_idle']
                    : ((int) ($seg['idle_mins'] ?? 0) > 0);

                UserActivity::create([
                    'user_id' => $user->id,
                    'app_name' => $seg['app_name'] ?? 'Desktop',
                    'window_title' => $seg['window_title'] ?? null,
                    'url' => $seg['url'] ?? null,
                    'clicks' => (int) ($seg['clicks'] ?? 0),
                    'keystrokes' => (int) ($seg['keystrokes'] ?? 0),
                    'is_idle' => $isIdle,
                    'tracked_at' => !empty($seg['tracked_at'])
                        ? Carbon::parse($seg['tracked_at'])->setTimezone(config('app.timezone'))
                        : now(),
                ]);
            } catch (\Throwable $e) {
                Log::warning('[EnterpriseAgent] syncActivity failed: ' . $e->getMessage());
            }
        }

        return response()->json(['ok' => true]);
    }

    public function logBreak(Request $request)
    {
        // Standalone Enterprise Attendance is untouched; acknowledge break cleanly for tracker state
        return response()->json(['ok' => true, 'action' => $request->input('action', 'start')]);
    }

    public static function getUserActionModes(int $userId, ?string $screenshotConsent = null): array
    {
        $all = EnterpriseConfig::get('tracker_user_action_modes', []);
        $saved = is_array($all) && isset($all[(string) $userId]) && is_array($all[(string) $userId])
            ? $all[(string) $userId]
            : [];

        $fallbackShot = in_array($saved['screenshot'] ?? null, ['silent', 'notify', 'ask'], true)
            ? $saved['screenshot']
            : (in_array($screenshotConsent, ['silent', 'notify', 'ask'], true) ? $screenshotConsent : 'silent');

        $periodic = in_array($saved['periodic_screenshot'] ?? null, ['silent', 'notify', 'ask'], true)
            ? $saved['periodic_screenshot']
            : $fallbackShot;
        $instant = in_array($saved['instant_screenshot'] ?? null, ['silent', 'notify', 'ask'], true)
            ? $saved['instant_screenshot']
            : $fallbackShot;

        return [
            'periodic_screenshot' => $periodic,
            'instant_screenshot' => $instant,
            'live_screen' => in_array($saved['live_screen'] ?? null, ['silent', 'notify', 'ask'], true) ? $saved['live_screen'] : 'silent',
            'voice_call' => in_array($saved['voice_call'] ?? null, ['silent', 'notify', 'ask'], true) ? $saved['voice_call'] : 'silent',
            'remote_listen' => in_array($saved['remote_listen'] ?? null, ['silent', 'notify', 'ask'], true) ? $saved['remote_listen'] : 'silent',
        ];
    }

    public static function saveUserActionModes(int $userId, array $modes): array
    {
        $all = EnterpriseConfig::get('tracker_user_action_modes', []);
        if (!is_array($all)) {
            $all = [];
        }
        $clean = [
            'periodic_screenshot' => in_array($modes['periodic_screenshot'] ?? null, ['silent', 'notify', 'ask'], true) ? $modes['periodic_screenshot'] : 'silent',
            'instant_screenshot' => in_array($modes['instant_screenshot'] ?? null, ['silent', 'notify', 'ask'], true) ? $modes['instant_screenshot'] : 'silent',
            'live_screen' => in_array($modes['live_screen'] ?? null, ['silent', 'notify', 'ask'], true) ? $modes['live_screen'] : 'silent',
            'voice_call' => in_array($modes['voice_call'] ?? null, ['silent', 'notify', 'ask'], true) ? $modes['voice_call'] : 'silent',
            'remote_listen' => in_array($modes['remote_listen'] ?? null, ['silent', 'notify', 'ask'], true) ? $modes['remote_listen'] : 'silent',
        ];
        $all[(string) $userId] = $clean;
        EnterpriseConfig::set('tracker_user_action_modes', $all);
        return $clean;
    }

    /**
     * Per-user standalone overrides (screenshot_interval, preferred_input_device, preferred_output_device).
     * Stored in enterprise_configs so zero DB schema migrations are required.
     */
    public static function getUserOverrides(int $userId): array
    {
        $all = EnterpriseConfig::get('tracker_user_overrides', []);
        $saved = is_array($all) && isset($all[(string) $userId]) && is_array($all[(string) $userId])
            ? $all[(string) $userId]
            : [];

        $interval = isset($saved['screenshot_interval']) && $saved['screenshot_interval'] !== '' && $saved['screenshot_interval'] !== null
            ? max(15, min(3600, (int) $saved['screenshot_interval']))
            : null;

        return [
            'screenshot_interval' => $interval,
            'preferred_input_device' => (string) ($saved['preferred_input_device'] ?? 'auto') ?: 'auto',
            'preferred_output_device' => (string) ($saved['preferred_output_device'] ?? 'auto') ?: 'auto',
            'allow_break' => array_key_exists('allow_break', $saved) ? (bool) $saved['allow_break'] : true,
        ];
    }

    public static function saveUserOverrides(int $userId, array $input): array
    {
        $all = EnterpriseConfig::get('tracker_user_overrides', []);
        if (!is_array($all)) {
            $all = [];
        }
        $current = self::getUserOverrides($userId);

        if (array_key_exists('screenshot_interval', $input)) {
            $raw = $input['screenshot_interval'];
            $current['screenshot_interval'] = ($raw === null || $raw === '' || (int) $raw <= 0)
                ? null
                : max(15, min(3600, (int) $raw));
        }
        if (array_key_exists('preferred_input_device', $input)) {
            $val = trim((string) ($input['preferred_input_device'] ?? 'auto'));
            $current['preferred_input_device'] = $val !== '' ? $val : 'auto';
        }
        if (array_key_exists('preferred_output_device', $input)) {
            $val = trim((string) ($input['preferred_output_device'] ?? 'auto'));
            $current['preferred_output_device'] = $val !== '' ? $val : 'auto';
        }
        if (array_key_exists('allow_break', $input)) {
            $current['allow_break'] = (bool) $input['allow_break'];
        }

        $all[(string) $userId] = $current;
        EnterpriseConfig::set('tracker_user_overrides', $all);
        return $current;
    }

    public static function getUserAudioInfo(int $userId): ?array
    {
        $all = EnterpriseConfig::get('tracker_user_audio_info', []);
        if (is_array($all) && isset($all[(string) $userId]) && is_array($all[(string) $userId])) {
            return $all[(string) $userId];
        }
        return null;
    }

    public static function saveUserAudioInfo(int $userId, array $audioInfo): void
    {
        $all = EnterpriseConfig::get('tracker_user_audio_info', []);
        if (!is_array($all)) {
            $all = [];
        }
        $all[(string) $userId] = array_merge($audioInfo, [
            'updated_at' => now()->toIso8601String(),
        ]);
        EnterpriseConfig::set('tracker_user_audio_info', $all);
    }

    private function buildAgentConfig(User $user, ?TrackerMachine $machine): array
    {
        $settings = self::getSettings();
        $ipPolicy = is_array($user->ip_policy)
            ? $user->ip_policy
            : ['mode' => 'office_only', 'inherit_global_ips' => true, 'user_allowed_ips' => []];
        $actionModes = self::getUserActionModes((int) $user->id, $user->screenshot_consent);
        $overrides = self::getUserOverrides((int) $user->id);
        $effectiveInterval = $overrides['screenshot_interval'] ?? (int) ($settings['screenshot_interval'] ?? 120);

        return [
            'machine_id' => $machine?->machine_id,
            'ui_mode' => 'with_ui',
            'capture_mode' => $user->capture_mode ?? ($settings['default_capture_mode'] ?? 'combined'),
            'call_mode' => $actionModes['voice_call'] === 'ask' ? 'ring_to_accept' : 'auto_connect',
            'action_modes' => $actionModes,
            'notification_retention_days' => (int) ($settings['notification_retention_days'] ?? 7),
            'notification_sound_enabled' => (bool) ($settings['notification_sound_enabled'] ?? true),
            'notification_sound' => $settings['notification_sound'] ?? 'chime',
            'remote_api_base_url' => $settings['remote_api_base_url'] ?: null,
            'screenshot_interval' => $effectiveInterval,
            'preferred_input_device' => $overrides['preferred_input_device'],
            'preferred_output_device' => $overrides['preferred_output_device'],
            'allow_break' => (bool) ($overrides['allow_break'] ?? true),
            'standby_poll_interval_sec' => (int) ($settings['standby_poll_interval_sec'] ?? 30),
            'idle_threshold_mins' => (int) ($settings['idle_threshold_mins'] ?? 5),
            'webp_quality' => (int) ($settings['webp_quality'] ?? 75),
            'deduplication_enabled' => (bool) ($settings['deduplication_enabled'] ?? true),
            'logout_protected' => (bool) ($user->logout_restriction ?? true),
            'admin_logout_password' => $settings['admin_logout_password'] ?? 'Admin@2026',
            'screenshot_consent' => $actionModes['periodic_screenshot'],
            'privacy_blur' => (bool) ($user->privacy_blur ?? false),
            'sensitive_apps' => $settings['sensitive_apps'] ?? [],
            'global_allowed_ips' => $settings['global_allowed_ips'] ?? [],
            'user_ip_policy' => $ipPolicy,
        ];
    }

    private function isIpAllowed(User $user, string $clientIp): bool
    {
        if (in_array($clientIp, ['127.0.0.1', '::1'], true)) {
            return true;
        }
        $policy = is_array($user->ip_policy) ? $user->ip_policy : ['mode' => 'office_only', 'inherit_global_ips' => true, 'user_allowed_ips' => []];
        $mode = $policy['mode'] ?? 'office_only';
        if ($mode === 'wfh_anywhere') {
            return true;
        }
        $settings = self::getSettings();
        $globalIps = $settings['global_allowed_ips'] ?? [];
        $userIps = $policy['user_allowed_ips'] ?? [];
        $allowed = match ($mode) {
            'global_plus_custom' => array_merge($globalIps, $userIps),
            'custom_only' => $userIps,
            default => $globalIps,
        };
        return empty($allowed) || in_array($clientIp, $allowed, true);
    }
}
