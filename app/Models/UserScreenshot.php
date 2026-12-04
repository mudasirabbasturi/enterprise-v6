<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use App\Services\GoogleDriveService;
use Illuminate\Support\Facades\Log;

class UserScreenshot extends Model
{
    protected $fillable = [
        'user_id',
        'screenshot_id',
        'machine_id',
        'file_path',
        'drive_file_id',
        'thumbnail_url',
        'web_view_link',
        'screenshot_time',
        'app_name',
        'window_title',
        'url',
        'capture_mode',
        'monitor',
        'size_kb',
        'clicks',
        'keystrokes',
        'activity_pct',
        'blurred',
    ];

    protected $casts = [
        'screenshot_time' => 'datetime',
        'blurred' => 'boolean',
    ];

    public function user()
    {
        return $this->belongsTo(User::class);
    }

    /**
     * Boot model events: automatically delete physical assets (Google Drive + local file)
     * whenever a screenshot is deleted anywhere in the application.
     */
    protected static function booted()
    {
        static::deleting(function (UserScreenshot $screenshot) {
            // 1. Delete from Google Drive if drive_file_id exists
            if (!empty($screenshot->drive_file_id)) {
                try {
                    $gdrive = GoogleDriveService::fromDatabase();
                    $gdrive->deleteFile($screenshot->drive_file_id);
                } catch (\Throwable $e) {
                    Log::warning("UserScreenshot: Failed to delete Google Drive file ({$screenshot->drive_file_id}): " . $e->getMessage());
                }
            }

            // 2. Delete from local disk if file_path exists (only unlink actual files)
            if (!empty($screenshot->file_path)) {
                $relPath = ltrim((string) $screenshot->file_path, '/\\');
                if ($relPath !== '') {
                    $fullPath = public_path($relPath);
                    if (is_file($fullPath)) {
                        @unlink($fullPath);
                    }
                }
            }
        });
    }
}
