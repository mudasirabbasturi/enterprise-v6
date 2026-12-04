<?php
namespace App\Http\Controllers;

use App\Http\Controllers\Api\EnterpriseAgentController;
use App\Models\EnterpriseConfig;
use App\Models\Media;
use App\Models\UserScreenshot;
use App\Services\GoogleDriveService;
use Illuminate\Http\Request;

use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Response;
use Illuminate\Support\Facades\Storage;
use Inertia\Inertia;

class MediaController extends Controller
{

    public function Index(Request $request, $id)
    {
       // All media for this user
        $media = Media::select('id', 'user_id', 'file_path', 'category')
            ->where('user_id', $id)
            ->get();

        // Latest single profile
        $profile = Media::select('user_id', 'file_path', 'category')
            ->where('user_id', $id)
            ->where('category', 'profile')
            ->latest()
            ->first();

        // Latest single id_card_front
        $idCardFront = Media::select('user_id', 'file_path', 'category')
            ->where('user_id', $id)
            ->where('category', 'id_card_front')
            ->latest()
            ->first();
            
        // Latest single id_card_back
        $idCardBack = Media::select('user_id', 'file_path', 'category')
            ->where('user_id', $id)
            ->where('category', 'id_card_back')
            ->latest()
            ->first();

        // Latest single resume
        $resume = Media::select('user_id', 'file_path', 'category')
            ->where('user_id', $id)
            ->where('category', 'resume')
            ->latest()
            ->first();

        return response()->json([
            'media' => $media,
            'profile' => $profile,
            'idCardFront' => $idCardFront,
            'idCardBack' => $idCardBack,
            'resume' => $resume,
        ]);
    }

    public function Upload(Request $request)
    {
        $request->validate([
            'file' => 'required|file|mimes:jpeg,png,pdf,jpg|max:20480',
            'user_id' => 'required|exists:users,id',
            'category' => 'nullable|string',
        ]);
        $file = $request->file('file');
        $filename = time() . '_' . $file->getClientOriginalName();

        $file->move(public_path('uploads/media'), $filename);
        // Save the relative path in the database
        Media::create([
            'user_id' => $request->user_id,
            'file_path' => 'uploads/media/' . $filename, // note: no storage prefix
            'category' => $request->category,
        ]);
        return redirect()->back()->with('message', 'File uploaded successfully.');
    }


    public function destroy($id)
    {
        $media = Media::findOrFail($id);
        $filePath = $this->cleanFilePath($media->file_path);
        if ($filePath && Storage::disk('public')->exists($filePath)) {
            Storage::disk('public')->delete($filePath);
        }
        $media->delete();
        return back()->with('message', 'File deleted successfully.');
    }

    protected function cleanFilePath($path) {
        $path = str_replace('D:\BID_BACKUP_RENEW\v5\storage\app\public\\', '', $path);
        $path = str_replace('\\', '/', $path);
        $path = preg_replace('/(uploads\/media)+/', 'uploads/media', $path);
        return $path;
    }

    public function FileManager()
    {
        return $this->StorageManager();
    }

    public function StorageManager()
    {
        $uploadsPath = public_path('uploads');
        $folders = [];
        $hasScreenshotsDir = false;

        if (File::isDirectory($uploadsPath)) {
            foreach (File::directories($uploadsPath) as $dir) {
                $folderName = basename($dir);
                if (strtolower($folderName) === 'screenshots') {
                    $hasScreenshotsDir = true;
                }

                $finder = new \Symfony\Component\Finder\Finder();
                $finder->files()->in($dir);

                $fileCount = 0;
                $totalBytes = 0;

                foreach ($finder as $file) {
                    $fileCount++;
                    $totalBytes += $file->getSize();
                }

                $folders[] = [
                    'name'       => $folderName,
                    'path'       => 'uploads/' . $folderName,
                    'file_count' => $fileCount,
                    'size_bytes' => $totalBytes,
                    'size_human' => $this->formatBytes($totalBytes),
                ];
            }
        }

        if (!$hasScreenshotsDir) {
            $folders[] = [
                'name'       => 'screenshots',
                'path'       => 'uploads/screenshots',
                'file_count' => 0,
                'size_bytes' => 0,
                'size_human' => '0 B',
            ];
        }

        $localTotalBytes = array_sum(array_column($folders, 'size_bytes'));
        $localTotalFiles = array_sum(array_column($folders, 'file_count'));

        $totalShots = UserScreenshot::count();
        $localShots = UserScreenshot::whereNotNull('file_path')->where('file_path', '!=', '')->count();
        $driveShots = UserScreenshot::whereNotNull('drive_file_id')->where('drive_file_id', '!=', '')->count();
        $driveShotBytes = (int) UserScreenshot::whereNotNull('drive_file_id')
            ->where('drive_file_id', '!=', '')
            ->selectRaw('COALESCE(SUM(COALESCE(NULLIF(size_kb, 0), 60)), 0) as total_kb')
            ->value('total_kb') * 1024;

        $driveQuota = null;
        try {
            $rawQuota = GoogleDriveService::fromDatabase()->getStorageQuota();
            if ($rawQuota) {
                $limit = $rawQuota['limit'];
                $usage = (int) ($rawQuota['usage'] ?? 0);
                $free = $rawQuota['free'];
                $percent = ($limit && $limit > 0) ? min(100, round(($usage / $limit) * 100, 1)) : 0;
                $driveQuota = [
                    'configured'   => true,
                    'email'        => $rawQuota['email'] ?? null,
                    'usage_bytes'  => $usage,
                    'usage_human'  => $this->formatBytes($usage),
                    'limit_bytes'  => $limit,
                    'limit_human'  => $limit !== null ? $this->formatBytes($limit) : 'Unlimited',
                    'free_bytes'   => $free,
                    'free_human'   => $free !== null ? $this->formatBytes($free) : 'Unlimited',
                    'percent_used' => $percent,
                    'is_full'      => (bool) ($rawQuota['is_full'] ?? false),
                ];
            }
        } catch (\Throwable $e) {
            $driveQuota = null;
        }

        $settings = EnterpriseAgentController::getSettings();
        $storageMode = $settings['screenshot_storage'] ?? 'google_drive_fallback';

        return Inertia::render('Pages/FileManager/Index', [
            'folders' => $folders,
            'storageMode' => $storageMode,
            'localSummary' => [
                'total_files' => $localTotalFiles,
                'total_bytes' => $localTotalBytes,
                'size_human'  => $this->formatBytes($localTotalBytes),
            ],
            'screenshotStats' => [
                'total_count'      => $totalShots,
                'local_count'      => $localShots,
                'drive_count'      => $driveShots,
                'drive_bytes'      => $driveShotBytes,
                'drive_size_human' => $this->formatBytes($driveShotBytes),
            ],
            'driveQuota' => $driveQuota,
        ]);
    }

    public function UpdateStorageMode(Request $request)
    {
        $data = $request->validate([
            'screenshot_storage' => 'required|in:google_drive_fallback,local',
        ]);

        $current = EnterpriseConfig::get('tracker_settings', []);
        if (!is_array($current)) {
            $current = [];
        }
        $current['screenshot_storage'] = $data['screenshot_storage'];
        EnterpriseConfig::set('tracker_settings', $current);

        return response()->json([
            'ok' => true,
            'screenshot_storage' => $data['screenshot_storage'],
        ]);
    }

    protected function formatBytes(int $bytes): string
    {
        if ($bytes >= 1_073_741_824) {
            return number_format($bytes / 1_073_741_824, 2) . ' GB';
        } elseif ($bytes >= 1_048_576) {
            return number_format($bytes / 1_048_576, 2) . ' MB';
        } elseif ($bytes >= 1024) {
            return number_format($bytes / 1024, 2) . ' KB';
        }
        return $bytes . ' B';
    }

    /**
     * Preview how many screenshots & bytes fall in the given date range and storage target.
     */
    public function PreviewScreenshotCleanup(Request $request)
    {
        $request->validate([
            'from'   => 'required|string',
            'to'     => 'required|string',
            'source' => 'nullable|in:all,local,google_drive',
        ]);

        $from   = \Carbon\Carbon::parse($request->from)->startOfDay();
        $to     = \Carbon\Carbon::parse($request->to)->endOfDay();
        $source = $request->input('source', 'all');

        $query = UserScreenshot::whereBetween('screenshot_time', [$from, $to]);
        if ($source === 'local') {
            $query->whereNotNull('file_path')->where('file_path', '!=', '');
        } elseif ($source === 'google_drive') {
            $query->whereNotNull('drive_file_id')->where('drive_file_id', '!=', '');
        }

        $screenshots = $query->get();

        $localBytes = 0;
        $driveBytes = 0;
        $localCount = 0;
        $driveCount = 0;

        foreach ($screenshots as $s) {
            $relPath = ltrim((string) $s->file_path, '/\\');
            if ($relPath !== '') {
                $localCount++;
                $fullPath = public_path($relPath);
                if (is_file($fullPath)) {
                    $localBytes += filesize($fullPath);
                }
            }
            if (!empty($s->drive_file_id)) {
                $driveCount++;
                $driveBytes += ((int) ($s->size_kb ?: 60) * 1024);
            }
        }

        $totalBytes = ($source === 'local')
            ? $localBytes
            : (($source === 'google_drive') ? $driveBytes : ($localBytes + $driveBytes));

        return response()->json([
            'source'            => $source,
            'count'             => $screenshots->count(),
            'local_count'       => $localCount,
            'drive_count'       => $driveCount,
            'local_bytes'       => $localBytes,
            'drive_bytes'       => $driveBytes,
            'local_size_human'  => $this->formatBytes($localBytes),
            'drive_size_human'  => $this->formatBytes($driveBytes),
            'size_bytes'        => $totalBytes,
            'size_human'        => $this->formatBytes($totalBytes),
        ]);
    }

    /**
     * Delete screenshots (Google Drive + local disk + DB) in the given date range & target.
     */
    public function CleanSpaceScreenshot(Request $request)
    {
        $request->validate([
            'from'   => 'required|string',
            'to'     => 'required|string',
            'source' => 'nullable|in:all,local,google_drive',
        ]);

        $from   = \Carbon\Carbon::parse($request->from)->startOfDay();
        $to     = \Carbon\Carbon::parse($request->to)->endOfDay();
        $source = $request->input('source', 'all');

        $query = UserScreenshot::whereBetween('screenshot_time', [$from, $to]);
        if ($source === 'local') {
            $query->whereNotNull('file_path')->where('file_path', '!=', '');
        } elseif ($source === 'google_drive') {
            $query->whereNotNull('drive_file_id')->where('drive_file_id', '!=', '');
        }

        $screenshots = $query->get();

        $deletedBytes = 0;
        $deletedCount = 0;
        $deletedLocal = 0;
        $deletedDrive = 0;

        foreach ($screenshots as $s) {
            $relPath = ltrim((string) $s->file_path, '/\\');
            $hasLocal = $relPath !== '';
            $hasDrive = !empty($s->drive_file_id);

            $localFileSize = 0;
            if ($hasLocal && is_file(public_path($relPath))) {
                $localFileSize = filesize(public_path($relPath));
            }
            $estDriveSize = $hasDrive ? ((int) ($s->size_kb ?: 60) * 1024) : 0;

            if ($source === 'local' && $hasDrive) {
                // Only remove local copy if a Drive copy also exists
                if ($hasLocal && is_file(public_path($relPath))) {
                    @unlink(public_path($relPath));
                }
                $deletedBytes += $localFileSize;
                $s->update(['file_path' => null]);
                $deletedLocal++;
                $deletedCount++;
                continue;
            }

            if ($hasLocal) {
                $deletedLocal++;
                $deletedBytes += $localFileSize;
            }
            if ($hasDrive) {
                $deletedDrive++;
                $deletedBytes += $estDriveSize;
            }

            // Triggers UserScreenshot::deleting (deletes Drive file + local file safely)
            $s->delete();
            $deletedCount++;
        }

        return response()->json([
            'status'        => 'success',
            'message'       => "Deleted {$deletedCount} screenshot(s) ({$deletedDrive} Drive, {$deletedLocal} Local), freed " . $this->formatBytes($deletedBytes),
            'deleted'       => $deletedCount,
            'deleted_local' => $deletedLocal,
            'deleted_drive' => $deletedDrive,
            'freed_bytes'   => $deletedBytes,
            'freed_human'   => $this->formatBytes($deletedBytes),
        ]);
    }
}
