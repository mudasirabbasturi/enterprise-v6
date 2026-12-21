<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\CompanyNotification;
use App\Models\DeviceCommandQueue;
use App\Models\EnterpriseConfig;
use App\Models\TrackerMachine;
use App\Models\TrackerRelease;
use App\Models\User;
use App\Models\UserScreenshot;
use App\Services\AblyService;
use Carbon\Carbon;
use Illuminate\Http\Request;

class EnterpriseTrackerAdminController extends Controller
{
    public const CHANNEL_PREFIX = EnterpriseAgentController::CHANNEL_PREFIX;

    /* ---------------- Inertia Page Entrypoints ---------------- */

    public function machinesPage()
    {
        return inertia('Pages/Tracker/InstalledMachinesPage');
    }

    public function notificationsPage()
    {
        return inertia('Pages/Tracker/TrackerNotificationsPage');
    }

    public function queueLogsPage()
    {
        return inertia('Pages/Tracker/TrackerQueueLogsPage');
    }

    /* ---------------- Admin JSON APIs ---------------- */

    public function ablyToken(Request $request, AblyService $ably)
    {
        $user = $request->user();
        $prefix = self::CHANNEL_PREFIX;
        $capability = [
            "{$prefix}:*" => ['subscribe', 'publish', 'presence'],
        ];
        return response()->json($ably->createTokenRequest("admin-{$user->id}", $capability));
    }

    public function bootstrap(Request $request)
    {
        $users = User::with([
            'department:id,name',
            'role:id,name',
            'trackerMachines' => fn ($q) => $q->orderByDesc('last_ping_at')->orderByDesc('id'),
            'latestScreenshot',
        ])
            ->where('status', 'active')
            ->orderBy('name')
            ->get()
            ->each(function ($u) {
                $u->setAttribute('ui_mode', 'with_ui');
                $u->setAttribute('action_modes', EnterpriseAgentController::getUserActionModes((int) $u->id, $u->screenshot_consent));
                $overrides = EnterpriseAgentController::getUserOverrides((int) $u->id);
                $u->setAttribute('screenshot_interval_override', $overrides['screenshot_interval']);
                $u->setAttribute('preferred_input_device', $overrides['preferred_input_device']);
                $u->setAttribute('preferred_output_device', $overrides['preferred_output_device']);
                $u->setAttribute('allow_break', (bool) ($overrides['allow_break'] ?? true));
                $u->setAttribute('audio_info', EnterpriseAgentController::getUserAudioInfo((int) $u->id));
            });

        $tzOffsetSec = Carbon::now(config('app.timezone'))->offset;

        $formatShot = function ($s, ?string $fallbackUserName = null) use ($tzOffsetSec) {
            $imageUrl = !empty($s->drive_file_id)
                ? '/api/track/screenshot/image/' . $s->drive_file_id
                : ($s->file_path ? '/' . ltrim($s->file_path, '/') : '');

            $captured = $s->screenshot_time ?? $s->created_at;
            if ($s->screenshot_time && $s->created_at && $tzOffsetSec !== 0) {
                $diff = $s->created_at->timestamp - $s->screenshot_time->timestamp;
                if (abs($diff - $tzOffsetSec) <= 120) {
                    $captured = $s->screenshot_time->copy()->addSeconds($tzOffsetSec);
                }
            }

            return [
                'id' => $s->id,
                'screenshot_id' => $s->screenshot_id,
                'user_id' => $s->user_id,
                'user_name' => $s->user?->name ?? $fallbackUserName ?? "User #{$s->user_id}",
                'machine_id' => $s->machine_id,
                'captured_at' => $captured?->toIso8601String(),
                'app_name' => $s->app_name ?? 'Desktop',
                'window_title' => $s->window_title ?? '',
                'capture_mode' => $s->capture_mode ?? 'combined',
                'monitor' => $s->monitor ?? 1,
                'size_kb' => $s->size_kb ?? 60,
                'clicks' => $s->clicks ?? 0,
                'keystrokes' => $s->keystrokes ?? 0,
                'activity_pct' => $s->activity_pct ?? 0,
                'blurred' => (bool) ($s->blurred ?? false),
                'image_url' => $imageUrl,
            ];
        };

        $screenshots = UserScreenshot::with('user:id,name,department_id')
            ->latest('id')
            ->limit(200)
            ->get()
            ->map(fn ($s) => $formatShot($s));

        // Ensure every active user's true latest screenshot is included even if it is older than the last 200 global shots (e.g. a month or year ago)
        $seenUserIds = $screenshots->pluck('user_id')->unique()->flip();
        foreach ($users as $u) {
            if (!$seenUserIds->has($u->id) && $u->latestScreenshot) {
                $screenshots->push($formatShot($u->latestScreenshot, $u->name));
            }
        }

        $settings = EnterpriseAgentController::getSettings();
        $ablyKey = (string) (EnterpriseConfig::get('tracker_ably_api_key') ?: env('ABLY_API_KEY', ''));

        return response()->json([
            'users' => $users,
            'screenshots' => $screenshots,
            'unassigned_machines' => TrackerMachine::whereNull('user_id')->orderByDesc('last_ping_at')->get(),
            'assigned_machines' => TrackerMachine::with('user:id,name')->whereNotNull('user_id')->orderByDesc('last_ping_at')->get(),
            'notifications' => CompanyNotification::latest('id')->limit(100)->get(),
            'command_queue' => DeviceCommandQueue::with('user:id,name')->latest('id')->limit(120)->get(),
            'releases' => TrackerRelease::latest('id')->limit(25)->get(),
            'tracker_settings' => array_merge($settings, [
                'ably_api_key' => $ablyKey,
            ]),
        ]);
    }

    public function updateUserPolicy(Request $request, User $user, AblyService $ably)
    {
        $patch = ['ui_mode' => 'with_ui'];
        if ($request->has('capture_mode')) $patch['capture_mode'] = $request->input('capture_mode');
        if ($request->has('logout_protected')) $patch['logout_restriction'] = (bool) $request->input('logout_protected');
        if ($request->has('screenshot_consent')) $patch['screenshot_consent'] = $request->input('screenshot_consent');
        if ($request->has('privacy_blur')) $patch['privacy_blur'] = (bool) $request->input('privacy_blur');
        if ($request->has('ip_policy')) $patch['ip_policy'] = $request->input('ip_policy');

        $actionModes = EnterpriseAgentController::getUserActionModes((int) $user->id, $user->screenshot_consent);
        if (is_array($request->input('action_modes'))) {
            $actionModes = EnterpriseAgentController::saveUserActionModes((int) $user->id, $request->input('action_modes'));
            $patch['screenshot_consent'] = $actionModes['periodic_screenshot'];
        } elseif ($request->has('screenshot_consent')) {
            $actionModes['periodic_screenshot'] = $request->input('screenshot_consent');
            $actionModes['instant_screenshot'] = $request->input('screenshot_consent');
            $actionModes = EnterpriseAgentController::saveUserActionModes((int) $user->id, $actionModes);
        }

        $overrides = EnterpriseAgentController::getUserOverrides((int) $user->id);
        $overridePatch = [];
        if ($request->has('screenshot_interval_override')) {
            $overridePatch['screenshot_interval'] = $request->input('screenshot_interval_override');
        }
        if ($request->has('preferred_input_device')) {
            $overridePatch['preferred_input_device'] = $request->input('preferred_input_device');
        }
        if ($request->has('preferred_output_device')) {
            $overridePatch['preferred_output_device'] = $request->input('preferred_output_device');
        }
        if ($request->has('allow_break')) {
            $overridePatch['allow_break'] = (bool) $request->input('allow_break');
        }
        if (!empty($overridePatch)) {
            $overrides = EnterpriseAgentController::saveUserOverrides((int) $user->id, $overridePatch);
        }

        $user->update($patch);

        $globalSettings = EnterpriseAgentController::getSettings();
        $effectiveInterval = $overrides['screenshot_interval'] ?? (int) ($globalSettings['screenshot_interval'] ?? 120);

        $pushData = [
            'ui_mode' => 'with_ui',
            'capture_mode' => $user->capture_mode ?? 'combined',
            'logout_protected' => (bool) ($user->logout_restriction ?? true),
            'screenshot_consent' => $actionModes['periodic_screenshot'],
            'call_mode' => $actionModes['voice_call'] === 'ask' ? 'ring_to_accept' : 'auto_connect',
            'action_modes' => $actionModes,
            'screenshot_interval' => $effectiveInterval,
            'preferred_input_device' => $overrides['preferred_input_device'],
            'preferred_output_device' => $overrides['preferred_output_device'],
            'allow_break' => (bool) ($overrides['allow_break'] ?? true),
            'privacy_blur' => (bool) ($user->privacy_blur ?? false),
            'ip_policy' => $user->ip_policy ?? ['mode' => 'office_only', 'inherit_global_ips' => true, 'user_allowed_ips' => []],
        ];

        foreach ($user->trackerMachines as $m) {
            $ably->publish(self::CHANNEL_PREFIX . ":device:{$m->machine_id}", 'config-updated', $pushData);
        }

        $fresh = $user->fresh();
        $fresh->setAttribute('action_modes', $actionModes);
        $fresh->setAttribute('screenshot_interval_override', $overrides['screenshot_interval']);
        $fresh->setAttribute('preferred_input_device', $overrides['preferred_input_device']);
        $fresh->setAttribute('preferred_output_device', $overrides['preferred_output_device']);
        $fresh->setAttribute('allow_break', (bool) ($overrides['allow_break'] ?? true));
        $fresh->setAttribute('audio_info', EnterpriseAgentController::getUserAudioInfo((int) $user->id));
        return response()->json(['ok' => true, 'user' => $fresh]);
    }

    public function forceUpdateUser(Request $request, User $user, AblyService $ably)
    {
        $release = TrackerRelease::where('is_active', true)->latest('id')->first();
        if (!$release) {
            return response()->json(['ok' => false, 'message' => 'No active tracker release found.'], 404);
        }

        $machines = $user->trackerMachines()->get();
        if ($machines->isEmpty()) {
            return response()->json(['ok' => false, 'message' => "{$user->name} has no paired tracker PC."], 422);
        }

        $cmdPayload = [
            'action' => 'update_tracker',
            'mode' => 'force',
            'release_id' => $release->id,
            'version' => $release->version,
            'package_type' => $release->package_type,
            'download_url' => $release->download_url,
            'sha256' => $release->sha256,
            'release_notes' => $release->release_notes,
            'is_mandatory' => true,
        ];

        $delivered = 0;
        $queued = 0;
        foreach ($machines as $m) {
            $qRow = DeviceCommandQueue::create([
                'machine_id' => $m->machine_id,
                'user_id' => $m->user_id,
                'action' => 'update_tracker',
                'channel' => 'poll',
                'status' => 'pending',
                'triggered_by' => $request->user()?->name ?? 'Admin',
                'payload' => ['version' => $release->version, 'package_type' => $release->package_type, 'mode' => 'force'],
            ]);

            $sent = false;
            if ($m->runner_status === 'active_socket') {
                $res = $ably->publishWithRetry(self::CHANNEL_PREFIX . ":device:{$m->machine_id}", 'update-tracker', $cmdPayload, 2);
                $sent = (bool) ($res['ok'] ?? false);
            }

            if ($sent) {
                $qRow->update(['channel' => 'ably', 'status' => 'delivered', 'delivered_at' => now()]);
                $delivered++;
            } else {
                $m->update(['pending_command' => $cmdPayload]);
                $queued++;
            }
        }

        return response()->json([
            'ok' => true,
            'version' => $release->version,
            'delivered' => $delivered,
            'queued' => $queued,
            'message' => "Force install v{$release->version} sent to {$user->name} ({$delivered} live, {$queued} queued).",
        ]);
    }

    public function assignMachine(Request $request)
    {
        $data = $request->validate([
            'machine_id' => 'required|string',
            'user_id' => 'required|integer|exists:users,id',
            'ui_mode' => 'nullable|in:with_ui',
            'auto_login' => 'nullable|boolean',
        ]);

        $machine = TrackerMachine::where('machine_id', $data['machine_id'])->firstOrFail();
        $user = User::findOrFail($data['user_id']);

        if (!empty($data['ui_mode'])) {
            $user->update(['ui_mode' => $data['ui_mode']]);
        }

        $pending = null;
        if ($data['auto_login'] ?? true) {
            $token = $user->createToken("enterprise-tracker:{$machine->machine_id}")->plainTextToken;
            $pending = [
                'action' => 'remote_login',
                'token' => $token,
                'user_id' => $user->id,
                'user_name' => $user->name,
                'subscriber_id' => 1,
                'ui_mode' => $user->ui_mode ?? 'with_ui',
            ];
            DeviceCommandQueue::create([
                'machine_id' => $machine->machine_id,
                'user_id' => $user->id,
                'action' => 'remote_login',
                'channel' => 'poll',
                'status' => 'pending',
                'triggered_by' => $request->user()->name,
                'payload' => ['user_name' => $user->name],
            ]);
        }

        $machine->update([
            'user_id' => $user->id,
            'pending_command' => $pending,
        ]);

        return response()->json(['ok' => true, 'machine' => $machine->fresh()]);
    }

    public function unassignMachine(Request $request, string $machineId, AblyService $ably)
    {
        $machine = TrackerMachine::where('machine_id', $machineId)->firstOrFail();
        $prevUserId = $machine->user_id;
        $wasActive = $machine->runner_status === 'active_socket';

        $sentLive = false;
        if ($wasActive) {
            $res = $ably->publishWithRetry(self::CHANNEL_PREFIX . ":device:{$machine->machine_id}", 'force_logout', [
                'reason' => 'machine_unassigned',
            ], 2);
            $sentLive = (bool) ($res['ok'] ?? false);
        }

        $machine->update([
            'user_id' => null,
            'runner_status' => 'standby_polling',
            'pending_command' => $sentLive ? null : ['action' => 'force_logout', 'reason' => 'machine_unassigned'],
        ]);

        DeviceCommandQueue::create([
            'machine_id' => $machine->machine_id,
            'user_id' => $prevUserId,
            'action' => 'force_logout',
            'channel' => $sentLive ? 'ably' : 'poll',
            'status' => $sentLive ? 'delivered' : 'pending',
            'triggered_by' => $request->user()->name,
            'payload' => ['reason' => 'machine_unassigned'],
            'delivered_at' => $sentLive ? now() : null,
        ]);

        return response()->json([
            'ok' => true,
            'delivered_live' => $sentLive,
            'queued_for_poll' => !$sentLive,
        ]);
    }

    public function remoteCommand(Request $request, AblyService $ably)
    {
        $data = $request->validate([
            'machine_id' => 'required|string',
            'action' => 'required|in:capture_now,force_logout,remote_login',
        ]);

        $machine = TrackerMachine::where('machine_id', $data['machine_id'])->firstOrFail();

        if ($data['action'] === 'remote_login' && $machine->user) {
            $token = $machine->user->createToken("enterprise-tracker:{$machine->machine_id}")->plainTextToken;
            $machine->update([
                'pending_command' => [
                    'action' => 'remote_login',
                    'token' => $token,
                    'user_id' => $machine->user_id,
                    'user_name' => $machine->user->name,
                    'subscriber_id' => 1,
                    'ui_mode' => $machine->user->ui_mode ?? 'with_ui',
                ],
            ]);
            DeviceCommandQueue::create([
                'machine_id' => $machine->machine_id,
                'user_id' => $machine->user_id,
                'action' => 'remote_login',
                'channel' => 'poll',
                'status' => 'pending',
                'triggered_by' => $request->user()->name,
                'payload' => ['user_name' => $machine->user->name],
            ]);
            return response()->json(['ok' => true, 'queued_for_standby_runner' => true]);
        }

        if ($data['action'] === 'force_logout') {
            $machine->update([
                'runner_status' => 'standby_polling',
                'pending_command' => ['action' => 'force_logout', 'reason' => 'admin_logout'],
            ]);
        }

        $res = $ably->publishWithRetry(self::CHANNEL_PREFIX . ":device:{$machine->machine_id}", $data['action'], [
            'command_id' => 'cmd-' . uniqid(),
            'priority' => 'high',
        ], 2);

        DeviceCommandQueue::create([
            'machine_id' => $machine->machine_id,
            'user_id' => $machine->user_id,
            'action' => $data['action'],
            'channel' => $res['ok'] ? 'ably' : 'poll',
            'status' => $res['ok'] ? 'delivered' : 'pending',
            'triggered_by' => $request->user()->name,
            'delivered_at' => $res['ok'] ? now() : null,
        ]);

        return response()->json(['ok' => true, 'ably_sent' => $res['ok']]);
    }

    public function updateTrackerSettings(Request $request, AblyService $ably)
    {
        $current = EnterpriseAgentController::getSettings();
        $keys = [
            'screenshot_interval', 'standby_poll_interval_sec', 'webp_quality', 'deduplication_enabled',
            'default_capture_mode', 'screenshot_storage', 'call_mode', 'notification_retention_days', 'notification_sound_enabled',
            'notification_sound', 'remote_api_base_url', 'idle_threshold_mins', 'break_threshold_mins',
            'admin_logout_password', 'global_allowed_ips', 'sensitive_apps',
        ];

        $updated = array_merge($current, $request->only($keys));
        EnterpriseConfig::set('tracker_settings', $updated);

        if ($request->filled('ably_api_key')) {
            EnterpriseConfig::set('tracker_ably_api_key', trim((string) $request->input('ably_api_key')));
        }

        $ably->publish(self::CHANNEL_PREFIX . ':config', 'config-updated', $updated);

        return response()->json(['ok' => true, 'settings' => $updated]);
    }

    public function deleteScreenshots(Request $request)
    {
        $data = $request->validate(['ids' => 'required|array|min:1', 'ids.*' => 'integer']);
        $shots = UserScreenshot::whereIn('id', $data['ids'])->get();
        $driveCount = 0;
        $localCount = 0;
        foreach ($shots as $shot) {
            if (!empty($shot->drive_file_id)) {
                $driveCount++;
            }
            if (!empty($shot->file_path)) {
                $localCount++;
            }
            $shot->delete(); // Triggers model deleting event (Drive + local cleanup)
        }
        return response()->json([
            'ok' => true,
            'deleted' => $shots->count(),
            'deleted_drive' => $driveCount,
            'deleted_local' => $localCount,
        ]);
    }

    public function storeNotification(Request $request, AblyService $ably)
    {
        $user = $request->user();
        $settings = EnterpriseAgentController::getSettings();
        $retentionDays = max(1, (int) ($settings['notification_retention_days'] ?? 7));

        $data = $request->validate([
            'title' => 'required|string|max:180',
            'message' => 'required|string|max:2000',
            'priority' => 'nullable|in:info,warning,urgent',
            'sound' => 'nullable|string|max:40',
            'show_on_top' => 'nullable|boolean',
            'target_type' => 'nullable|in:all,users',
            'target_user_ids' => 'nullable|array',
            'expires_at' => 'nullable|date',
        ]);

        $expiresAt = !empty($data['expires_at'])
            ? Carbon::parse($data['expires_at'])
            : now()->addDays($retentionDays);

        $notification = CompanyNotification::create([
            'created_by' => $user->name,
            'title' => $data['title'],
            'message' => $data['message'],
            'priority' => $data['priority'] ?? 'info',
            'sound' => $data['sound'] ?? 'default',
            'show_on_top' => (bool) ($data['show_on_top'] ?? false),
            'target_type' => $data['target_type'] ?? 'all',
            'target_user_ids' => ($data['target_type'] ?? 'all') === 'users'
                ? array_values(array_map('intval', $data['target_user_ids'] ?? []))
                : null,
            'expires_at' => $expiresAt,
            'delivery_status' => 'queued',
            'ably_attempts' => 0,
        ]);

        $payload = [
            'id' => $notification->id,
            'title' => $notification->title,
            'message' => $notification->message,
            'priority' => $notification->priority,
            'sound' => $notification->sound,
            'show_on_top' => (bool) $notification->show_on_top,
            'created_by' => $notification->created_by,
            'created_at' => $notification->created_at?->toIso8601String(),
            'expires_at' => $notification->expires_at?->toIso8601String(),
        ];

        $allSent = true;
        $totalAttempts = 0;

        if ($notification->target_type === 'all') {
            $res = $ably->publishWithRetry(self::CHANNEL_PREFIX . ':config', 'notification-created', $payload, 2);
            $allSent = $res['ok'];
            $totalAttempts = $res['attempts'];
        } else {
            $machines = TrackerMachine::whereIn('user_id', $notification->target_user_ids ?? [])->get();
            foreach ($machines as $m) {
                $res = $ably->publishWithRetry(self::CHANNEL_PREFIX . ":device:{$m->machine_id}", 'notification-created', $payload, 2);
                $totalAttempts = max($totalAttempts, $res['attempts']);
                if (!$res['ok']) $allSent = false;
            }
            if ($machines->isEmpty()) $allSent = false;
        }

        $notification->update([
            'delivery_status' => $allSent ? 'broadcasted' : 'fallback_queued',
            'ably_attempts' => $totalAttempts,
        ]);

        if (!$allSent) {
            DeviceCommandQueue::create([
                'machine_id' => $notification->target_type === 'all' ? 'ALL_DEVICES' : 'TARGETED_USERS',
                'user_id' => null,
                'action' => 'notification_sync',
                'channel' => 'poll',
                'status' => 'pending',
                'triggered_by' => $user->name,
                'payload' => ['notification_id' => $notification->id, 'title' => $notification->title],
            ]);
        }

        return response()->json($notification->fresh(), 201);
    }

    public function destroyNotification(CompanyNotification $notification, AblyService $ably)
    {
        $id = $notification->id;
        $notification->delete();
        $ably->publish(self::CHANNEL_PREFIX . ':config', 'notification-deleted', ['id' => $id]);
        return response()->json(['ok' => true, 'deleted_id' => $id]);
    }

    public function purgeNotifications(Request $request, AblyService $ably)
    {
        $cutoff = $request->input('older_than') ? Carbon::parse($request->input('older_than')) : now();
        $deleted = CompanyNotification::where(function ($q) use ($cutoff) {
            $q->where('created_at', '<', $cutoff)
                ->orWhere(function ($q2) {
                    $q2->whereNotNull('expires_at')->where('expires_at', '<', now());
                });
        })->delete();

        $ably->publish(self::CHANNEL_PREFIX . ':config', 'notifications-purged', [
            'older_than' => $cutoff->toIso8601String(),
        ]);

        return response()->json(['ok' => true, 'deleted' => $deleted]);
    }

    public function cancelQueuedCommand(DeviceCommandQueue $command)
    {
        $command->update(['status' => 'cancelled']);
        TrackerMachine::where('machine_id', $command->machine_id)->update(['pending_command' => null]);
        return response()->json(['ok' => true]);
    }

    public function deleteQueuedCommands(Request $request)
    {
        $data = $request->validate(['ids' => 'required|array|min:1', 'ids.*' => 'integer']);
        $rows = DeviceCommandQueue::whereIn('id', $data['ids'])->get();
        $pendingMachineIds = $rows->where('status', 'pending')->pluck('machine_id')->filter()->unique()->values();
        if ($pendingMachineIds->isNotEmpty()) {
            TrackerMachine::whereIn('machine_id', $pendingMachineIds)->update(['pending_command' => null]);
        }
        $deleted = DeviceCommandQueue::whereIn('id', $data['ids'])->delete();
        return response()->json(['ok' => true, 'deleted' => $deleted]);
    }

    public function storeRelease(Request $request, AblyService $ably)
    {
        $data = $request->validate([
            'version' => 'required|string|max:40',
            'package_type' => 'nullable|in:zip,exe',
            'download_url' => 'nullable|url|max:1000',
            'installer_file' => 'nullable|file|max:153600',
            'sha256' => 'nullable|string|max:128',
            'release_notes' => 'nullable|string|max:2000',
            'is_mandatory' => 'nullable|boolean',
            'push_now' => 'nullable|boolean',
            'update_mode' => 'nullable|in:notify,force,none',
        ]);

        $version = trim($data['version']);
        $packageType = $data['package_type'] ?? 'zip';
        $downloadUrl = !empty($data['download_url']) ? trim($data['download_url']) : null;
        $sha256 = !empty($data['sha256']) ? strtolower(trim($data['sha256'])) : null;

        if ($request->hasFile('installer_file')) {
            $file = $request->file('installer_file');
            $ext = strtolower($file->getClientOriginalExtension() ?: ($packageType === 'exe' ? 'exe' : 'zip'));
            if (!in_array($ext, ['exe', 'zip'], true)) {
                return response()->json(['message' => 'Only .exe or .zip release packages are supported.'], 422);
            }

            $packageType = $ext;
            $targetDir = public_path('uploads/documents');
            if (!\Illuminate\Support\Facades\File::exists($targetDir)) {
                \Illuminate\Support\Facades\File::makeDirectory($targetDir, 0755, true);
            }

            $safeVer = preg_replace('/[^A-Za-z0-9._-]/', '', $version) ?: '1.0.0';
            $filename = $ext === 'exe'
                ? "BidwinnersTracker_Setup_v{$safeVer}.exe"
                : "BidwinnersTracker_Update_v{$safeVer}.zip";

            $file->move($targetDir, $filename);
            $savedPath = $targetDir . DIRECTORY_SEPARATOR . $filename;

            // Keep Profile "Download Tracker" direct EXE link synced to the newest EXE upload
            if ($ext === 'exe') {
                @\Illuminate\Support\Facades\File::copy($savedPath, $targetDir . DIRECTORY_SEPARATOR . 'BidwinnersTrackerV2_Setup_v1.0.0.exe');
            }

            $sha256 = hash_file('sha256', $savedPath) ?: $sha256;
            $downloadUrl = url('/uploads/documents/' . $filename);
            EnterpriseConfig::set('tracker_latest_version', $version);
        }

        if (!$downloadUrl) {
            return response()->json(['message' => 'Please upload a release file (.exe / .zip) or provide a Download URL.'], 422);
        }

        $release = TrackerRelease::create([
            'version' => $version,
            'package_type' => $packageType,
            'download_url' => $downloadUrl,
            'sha256' => $sha256,
            'release_notes' => $data['release_notes'] ?? null,
            'is_mandatory' => (bool) ($data['is_mandatory'] ?? false),
            'is_active' => true,
            'created_by' => $request->user()->name,
        ]);

        $updateMode = $data['update_mode'] ?? ($request->boolean('push_now') ? 'notify' : 'none');

        if ($updateMode !== 'none') {
            $pushRes = $this->dispatchReleaseToMachines($release, 'all', $request->user()->name, $ably, $updateMode);
            return response()->json([
                'release' => $release,
                'pushed' => true,
                'update_mode' => $updateMode,
                'ably_delivered' => $pushRes['ably_delivered'],
                'queued_for_poll' => $pushRes['queued_for_poll'],
                'total_machines' => $pushRes['total_machines'],
            ], 201);
        }

        return response()->json(['release' => $release, 'pushed' => false, 'update_mode' => 'none'], 201);
    }

    public function uploadReleaseChunk(Request $request, AblyService $ably)
    {
        $data = $request->validate([
            'upload_id' => 'required|string|max:80',
            'chunk_index' => 'required|integer|min:0',
            'total_chunks' => 'required|integer|min:1|max:500',
            'filename' => 'required|string|max:200',
            'chunk' => 'required|file|max:10240',
            'version' => 'nullable|string|max:40',
            'package_type' => 'nullable|in:zip,exe',
            'sha256' => 'nullable|string|max:128',
            'release_notes' => 'nullable|string|max:2000',
            'is_mandatory' => 'nullable|boolean',
            'push_now' => 'nullable|boolean',
            'update_mode' => 'nullable|in:notify,force,none',
        ]);

        $safeUploadId = preg_replace('/[^A-Za-z0-9_-]/', '', $data['upload_id']);
        if ($safeUploadId === '') {
            return response()->json(['message' => 'Invalid upload_id.'], 422);
        }

        $chunkIndex = (int) $data['chunk_index'];
        $totalChunks = (int) $data['total_chunks'];
        $origName = basename($data['filename']);
        $ext = strtolower(pathinfo($origName, PATHINFO_EXTENSION) ?: ($data['package_type'] ?? 'exe'));
        if (!in_array($ext, ['exe', 'zip'], true)) {
            return response()->json(['message' => 'Only .exe or .zip release packages are supported.'], 422);
        }

        $chunkDir = storage_path('app/tracker_upload_chunks/' . $safeUploadId);
        if (!\Illuminate\Support\Facades\File::exists($chunkDir)) {
            \Illuminate\Support\Facades\File::makeDirectory($chunkDir, 0755, true);
        }

        $request->file('chunk')->move($chunkDir, "chunk_{$chunkIndex}.part");

        if ($chunkIndex < $totalChunks - 1) {
            return response()->json([
                'ok' => true,
                'completed' => false,
                'chunk_index' => $chunkIndex,
            ]);
        }

        // Final chunk received — verify all chunks and stream-assemble the file
        $version = trim((string) ($data['version'] ?? ''));
        if ($version === '') {
            \Illuminate\Support\Facades\File::deleteDirectory($chunkDir);
            return response()->json(['message' => 'Version number is required.'], 422);
        }

        $targetDir = public_path('uploads/documents');
        if (!\Illuminate\Support\Facades\File::exists($targetDir)) {
            \Illuminate\Support\Facades\File::makeDirectory($targetDir, 0755, true);
        }

        $safeVer = preg_replace('/[^A-Za-z0-9._-]/', '', $version) ?: '1.0.0';
        $filename = $ext === 'exe'
            ? "BidwinnersTracker_Setup_v{$safeVer}.exe"
            : "BidwinnersTracker_Update_v{$safeVer}.zip";
        $savedPath = $targetDir . DIRECTORY_SEPARATOR . $filename;
        $tmpPath = $savedPath . '.assembling';

        $out = @fopen($tmpPath, 'wb');
        if (!$out) {
            \Illuminate\Support\Facades\File::deleteDirectory($chunkDir);
            return response()->json(['message' => 'Server could not write release file to uploads/documents.'], 500);
        }

        try {
            for ($i = 0; $i < $totalChunks; $i++) {
                $partPath = $chunkDir . DIRECTORY_SEPARATOR . "chunk_{$i}.part";
                if (!is_file($partPath)) {
                    fclose($out);
                    @unlink($tmpPath);
                    \Illuminate\Support\Facades\File::deleteDirectory($chunkDir);
                    return response()->json(['message' => "Missing upload chunk #{$i}. Please retry upload."], 422);
                }
                $in = fopen($partPath, 'rb');
                if ($in) {
                    stream_copy_to_stream($in, $out);
                    fclose($in);
                }
            }
            fclose($out);
            @rename($tmpPath, $savedPath);
        } finally {
            \Illuminate\Support\Facades\File::deleteDirectory($chunkDir);
        }

        if ($ext === 'exe') {
            @\Illuminate\Support\Facades\File::copy($savedPath, $targetDir . DIRECTORY_SEPARATOR . 'BidwinnersTrackerV2_Setup_v1.0.0.exe');
        }

        $sha256 = hash_file('sha256', $savedPath) ?: (!empty($data['sha256']) ? strtolower(trim($data['sha256'])) : null);
        $downloadUrl = url('/uploads/documents/' . $filename);
        EnterpriseConfig::set('tracker_latest_version', $version);
        if (!empty($data['release_notes'])) {
            EnterpriseConfig::set('tracker_release_notes', trim($data['release_notes']));
        }

        $release = TrackerRelease::create([
            'version' => $version,
            'package_type' => $ext,
            'download_url' => $downloadUrl,
            'sha256' => $sha256,
            'release_notes' => $data['release_notes'] ?? null,
            'is_mandatory' => (bool) ($data['is_mandatory'] ?? false),
            'is_active' => true,
            'created_by' => $request->user()->name,
        ]);

        $updateMode = $data['update_mode'] ?? ($request->boolean('push_now') ? 'notify' : 'none');

        if ($updateMode !== 'none') {
            $pushRes = $this->dispatchReleaseToMachines($release, 'all', $request->user()->name, $ably, $updateMode);
            return response()->json([
                'ok' => true,
                'completed' => true,
                'release' => $release,
                'pushed' => true,
                'update_mode' => $updateMode,
                'ably_delivered' => $pushRes['ably_delivered'],
                'queued_for_poll' => $pushRes['queued_for_poll'],
                'total_machines' => $pushRes['total_machines'],
            ], 201);
        }

        return response()->json([
            'ok' => true,
            'completed' => true,
            'release' => $release,
            'pushed' => false,
            'update_mode' => 'none',
        ], 201);
    }

    private function dispatchReleaseToMachines(TrackerRelease $release, string $machineId, string $triggeredBy, AblyService $ably, string $mode = 'notify'): array
    {
        $mode = $mode === 'force' ? 'force' : 'notify';
        $targetAll = empty($machineId) || $machineId === 'all';
        $machines = TrackerMachine::when(!$targetAll, fn ($q) => $q->where('machine_id', $machineId))->get();

        $cmdPayload = [
            'action' => 'update_tracker',
            'mode' => $mode,
            'release_id' => $release->id,
            'version' => $release->version,
            'package_type' => $release->package_type,
            'download_url' => $release->download_url,
            'sha256' => $release->sha256,
            'release_notes' => $release->release_notes,
            'is_mandatory' => $mode === 'force' || (bool) $release->is_mandatory,
        ];

        $ablyDelivered = 0;
        $queuedForPoll = 0;

        foreach ($machines as $m) {
            $actionLabel = $mode === 'force' ? 'force_update_tracker' : 'notify_update_available';
            $queueRow = DeviceCommandQueue::create([
                'machine_id' => $m->machine_id,
                'user_id' => $m->user_id,
                'action' => $actionLabel,
                'channel' => 'poll',
                'status' => 'pending',
                'triggered_by' => $triggeredBy,
                'payload' => ['version' => $release->version, 'package_type' => $release->package_type, 'mode' => $mode],
            ]);

            $sentLive = false;
            if ($m->runner_status === 'active_socket') {
                $res = $ably->publishWithRetry(self::CHANNEL_PREFIX . ":device:{$m->machine_id}", 'update-tracker', $cmdPayload, 2);
                $sentLive = (bool) $res['ok'];
            }

            if ($sentLive) {
                $queueRow->update(['channel' => 'ably', 'status' => 'delivered', 'delivered_at' => now()]);
                $ablyDelivered++;
            } else {
                // Offline PCs: for force updates, save pending_command so standby poll installs immediately;
                // for notify mode, tracker also auto-checks /api/agent/latest-release on startup!
                if ($mode === 'force') {
                    $m->update(['pending_command' => $cmdPayload]);
                }
                $queuedForPoll++;
            }
        }

        return [
            'total_machines' => $machines->count(),
            'ably_delivered' => $ablyDelivered,
            'queued_for_poll' => $queuedForPoll,
            'mode' => $mode,
        ];
    }

    public function pushReleaseUpdate(Request $request, AblyService $ably)
    {
        $user = $request->user();
        $data = $request->validate([
            'release_id' => 'nullable|integer',
            'machine_id' => 'nullable|string|max:100',
            'mode' => 'nullable|in:notify,force',
        ]);

        $mode = $data['mode'] ?? 'notify';

        $release = !empty($data['release_id'])
            ? TrackerRelease::findOrFail($data['release_id'])
            : TrackerRelease::where('is_active', true)->latest('id')->first();

        if (!$release) {
            return response()->json(['message' => 'No active tracker release published yet.'], 422);
        }

        $stats = $this->dispatchReleaseToMachines($release, (string) ($data['machine_id'] ?? 'all'), $user->name, $ably, $mode);

        return response()->json([
            'ok' => true,
            'version' => $release->version,
            'mode' => $mode,
            'total_machines' => $stats['total_machines'],
            'ably_delivered' => $stats['ably_delivered'],
            'queued_for_poll' => $stats['queued_for_poll'],
        ]);
    }

    public function deleteRelease(TrackerRelease $release)
    {
        $deletedFile = false;
        $urlPath = parse_url((string) $release->download_url, PHP_URL_PATH) ?: '';
        $relPath = ltrim($urlPath, '/');

        // Unlink versioned files stored in public/uploads/tracker-releases/ or public/uploads/documents/BidwinnersTracker_(Setup|Update)_v*
        if (
            str_starts_with($relPath, 'uploads/tracker-releases/') ||
            preg_match('#^uploads/documents/BidwinnersTracker_(Setup|Update)_v.+\.(exe|zip)$#i', $relPath)
        ) {
            $absPath = public_path($relPath);
            if (is_file($absPath)) {
                $deletedFile = @unlink($absPath);
            }
        }

        $deletedId = $release->id;
        $release->delete();

        $latest = TrackerRelease::where('is_active', true)->latest('id')->first();
        if ($latest) {
            EnterpriseConfig::set('tracker_latest_version', $latest->version);
            if (!empty($latest->release_notes)) {
                EnterpriseConfig::set('tracker_release_notes', $latest->release_notes);
            }
        }

        return response()->json([
            'ok' => true,
            'deleted_id' => $deletedId,
            'deleted_file' => $deletedFile,
        ]);
    }
}
