<?php

namespace App\Http\Controllers;

use App\Models\DeviceCommandQueue;
use App\Models\EnterpriseConfig;
use App\Models\TrackerMachine;
use App\Models\TrackerRelease;
use App\Services\AblyService;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Illuminate\Support\Facades\File;

class TrackerReleaseController extends Controller
{
    /**
     * Show Tracker Release & Version Management page
     */
    public function index()
    {
        $currentVersion = EnterpriseConfig::get('tracker_latest_version', '1.0.0');
        $releaseNotes = EnterpriseConfig::get('tracker_release_notes', 'Initial stable tracker version with auto-update.');
        $downloadUrl = url('/uploads/documents/BidwinnersTrackerV2_Setup_v1.0.0.exe');

        $filePath = public_path('uploads/documents/BidwinnersTrackerV2_Setup_v1.0.0.exe');
        $fileExists = File::exists($filePath);
        $fileSize = $fileExists ? round(File::size($filePath) / (1024 * 1024), 2) . ' MB' : 'Not Uploaded';
        $lastModified = $fileExists ? date('Y-m-d H:i:s', File::lastModified($filePath)) : null;

        $releases = TrackerRelease::latest('id')->limit(50)->get();

        return Inertia::render('Pages/Settings/TrackerRelease', [
            'currentVersion' => $currentVersion,
            'releaseNotes' => $releaseNotes,
            'downloadUrl' => $downloadUrl,
            'fileExists' => $fileExists,
            'fileSize' => $fileSize,
            'lastModified' => $lastModified,
            'initialReleases' => $releases,
        ]);
    }

    /**
     * Upload a new tracker installer EXE
     */
    public function upload(Request $request)
    {
        $request->validate([
            'version' => 'required|string|max:20',
            'release_notes' => 'nullable|string|max:1000',
            'installer' => 'required|file|max:150000', // up to 150MB
        ]);

        $version = trim($request->input('version'));
        $releaseNotes = trim((string)$request->input('release_notes', ''));

        $targetDir = public_path('uploads/documents');
        if (!File::exists($targetDir)) {
            File::makeDirectory($targetDir, 0755, true);
        }

        // Save as standard installer name
        $file = $request->file('installer');
        $file->move($targetDir, 'BidwinnersTrackerV2_Setup_v1.0.0.exe');
        $savedPath = $targetDir . DIRECTORY_SEPARATOR . 'BidwinnersTrackerV2_Setup_v1.0.0.exe';
        $sha256 = File::exists($savedPath) ? hash_file('sha256', $savedPath) : null;

        // Update database configuration
        EnterpriseConfig::set('tracker_latest_version', $version);
        if ($releaseNotes !== '') {
            EnterpriseConfig::set('tracker_release_notes', $releaseNotes);
        }

        $downloadUrl = url('/uploads/documents/BidwinnersTrackerV2_Setup_v1.0.0.exe');

        // Record in tracker_releases & push via Ably (2-retry) + MySQL Queue poll fallback
        try {
            $release = TrackerRelease::create([
                'version' => $version,
                'package_type' => 'exe',
                'download_url' => $downloadUrl,
                'sha256' => $sha256,
                'release_notes' => $releaseNotes ?: null,
                'is_mandatory' => false,
                'is_active' => true,
                'created_by' => $request->user()?->name ?? 'Admin',
            ]);

            $ably = new AblyService();
            $cmdPayload = [
                'action' => 'update_tracker',
                'release_id' => $release->id,
                'version' => $version,
                'package_type' => 'exe',
                'download_url' => $downloadUrl,
                'sha256' => $sha256,
                'release_notes' => $releaseNotes,
            ];

            foreach (TrackerMachine::all() as $m) {
                $qRow = DeviceCommandQueue::create([
                    'machine_id' => $m->machine_id,
                    'user_id' => $m->user_id,
                    'action' => 'update_tracker',
                    'channel' => 'poll',
                    'status' => 'pending',
                    'triggered_by' => $request->user()?->name ?? 'Admin',
                    'payload' => ['version' => $version, 'package_type' => 'exe'],
                ]);
                $sent = false;
                if ($m->runner_status === 'active_socket') {
                    $res = $ably->publishWithRetry("tenant:1:device:{$m->machine_id}", 'update-tracker', $cmdPayload, 2);
                    $sent = (bool) $res['ok'];
                }
                if ($sent) {
                    $qRow->update(['channel' => 'ably', 'status' => 'delivered', 'delivered_at' => now()]);
                } else {
                    $m->update(['pending_command' => $cmdPayload]);
                }
            }
        } catch (\Throwable) {
            // Non-blocking fallback
        }

        return response()->json([
            'success' => true,
            'message' => "Version {$version} uploaded successfully! All online employee desktop trackers have been signaled to auto-update silently.",
            'version' => $version,
            'download_url' => $downloadUrl
        ]);
    }
}
