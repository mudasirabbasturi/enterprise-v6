<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;
use Inertia\Inertia;

class AiAgentReleaseController extends Controller
{
    private function storageFile(): string
    {
        $dir = storage_path('app/ai_agent_releases');
        if (!File::isDirectory($dir)) {
            File::makeDirectory($dir, 0755, true);
        }
        return $dir . '/releases.json';
    }

    private function loadReleases(): array
    {
        $path = $this->storageFile();
        if (!File::exists($path)) {
            return [];
        }
        $decoded = json_decode(File::get($path), true);
        return is_array($decoded) ? $decoded : [];
    }

    private function saveReleases(array $releases): void
    {
        File::put(
            $this->storageFile(),
            json_encode(array_values($releases), JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES)
        );
    }

    public function index()
    {
        $releases = $this->loadReleases();
        return Inertia::render('Pages/Settings/AiAgentRelease', [
            'initialReleases' => $releases,
        ]);
    }

    public function latest(Request $request)
    {
        $platform = strtolower((string) $request->query('platform', ''));
        $releases = $this->loadReleases();

        if ($platform !== '') {
            $filtered = array_values(array_filter($releases, function ($r) use ($platform) {
                $p = strtolower((string) ($r['platform'] ?? 'universal'));
                return $p === $platform || $p === 'universal';
            }));
            $latest = $filtered[0] ?? null;
        } else {
            $latest = $releases[0] ?? null;
        }

        return response()->json([
            'ok' => true,
            'latest' => $latest,
        ]);
    }

    public function store(Request $request)
    {
        $request->validate([
            'version' => 'required|string|max:50',
            'platform' => 'required|in:windows,macos,universal',
            'package_type' => 'required|in:exe,dmg,zip',
            'download_url' => 'nullable|url|max:1000',
            'sha256' => 'nullable|string|max:128',
            'release_notes' => 'nullable|string|max:2000',
            'installer_file' => 'nullable|file|max:512000',
        ]);

        $version = trim((string) $request->input('version'));
        $platform = $request->input('platform', 'windows');
        $packageType = $request->input('package_type', 'exe');
        $downloadUrl = trim((string) $request->input('download_url', ''));
        $sha256 = trim((string) $request->input('sha256', ''));
        $localPath = null;
        $fileSize = null;

        if ($request->hasFile('installer_file')) {
            $file = $request->file('installer_file');
            $destDir = public_path('downloads/ai-agent');
            if (!File::isDirectory($destDir)) {
                File::makeDirectory($destDir, 0755, true);
            }

            $safeVer = preg_replace('/[^a-zA-Z0-9._-]/', '_', $version);
            $ext = strtolower($file->getClientOriginalExtension() ?: $packageType);
            $fileName = "BidwinnersAIAgent_{$platform}_v{$safeVer}.{$ext}";
            $file->move($destDir, $fileName);

            $fullPath = $destDir . DIRECTORY_SEPARATOR . $fileName;
            $localPath = 'downloads/ai-agent/' . $fileName;
            $downloadUrl = url($localPath);
            $sha256 = hash_file('sha256', $fullPath);
            $fileSize = round(filesize($fullPath) / (1024 * 1024), 2) . ' MB';
        } elseif ($downloadUrl === '') {
            return response()->json([
                'message' => 'Please upload an installer file (.exe / .dmg / .zip) or provide a Download URL.',
            ], 422);
        }

        $release = [
            'id' => (string) Str::uuid(),
            'version' => $version,
            'platform' => $platform,
            'package_type' => $packageType,
            'download_url' => $downloadUrl,
            'local_path' => $localPath,
            'file_size' => $fileSize,
            'sha256' => $sha256 ?: null,
            'release_notes' => trim((string) $request->input('release_notes', '')),
            'created_by' => auth()->user()?->name ?? 'Admin',
            'created_at' => now()->toIso8601String(),
        ];

        $releases = $this->loadReleases();
        array_unshift($releases, $release);
        $this->saveReleases($releases);

        return response()->json([
            'ok' => true,
            'release' => $release,
        ]);
    }

    public function destroy(string $id)
    {
        $releases = $this->loadReleases();
        $deletedFile = false;
        $remaining = [];

        foreach ($releases as $r) {
            if (($r['id'] ?? '') === $id) {
                if (!empty($r['local_path'])) {
                    $full = public_path($r['local_path']);
                    if (File::exists($full)) {
                        File::delete($full);
                        $deletedFile = true;
                    }
                }
                continue;
            }
            $remaining[] = $r;
        }

        $this->saveReleases($remaining);

        return response()->json([
            'ok' => true,
            'deleted_file' => $deletedFile,
        ]);
    }
}
