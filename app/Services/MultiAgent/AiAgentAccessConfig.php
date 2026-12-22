<?php

namespace App\Services\MultiAgent;

use Illuminate\Support\Facades\File;

class AiAgentAccessConfig
{
    private function storageFile(): string
    {
        $dir = storage_path('app/ai_agent_releases');
        if (!File::isDirectory($dir)) {
            File::makeDirectory($dir, 0755, true);
        }
        return $dir . '/access_config.json';
    }

    public function getConfig(): array
    {
        $default = [
            'api_enabled' => true,
            'default_apps' => ['bluebeam', 'planswift'],
            'user_permissions' => [], // [user_id => ['enabled' => true, 'apps' => ['bluebeam', 'planswift']]]
        ];

        $path = $this->storageFile();
        if (!File::exists($path)) {
            return $default;
        }
        $decoded = json_decode(File::get($path), true);
        return is_array($decoded) ? array_merge($default, $decoded) : $default;
    }

    public function saveConfig(array $cfg): array
    {
        $merged = array_merge($this->getConfig(), $cfg);
        File::put(
            $this->storageFile(),
            json_encode($merged, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES)
        );
        return $merged;
    }

    public function getUserAccess(int $userId): array
    {
        $cfg = $this->getConfig();
        $globalEnabled = (bool) ($cfg['api_enabled'] ?? true);
        $userRow = $cfg['user_permissions'][(string) $userId] ?? null;

        if (!$globalEnabled) {
            return ['allowed' => false, 'reason' => 'AI Desktop Agent API is disabled by Admin.', 'apps' => []];
        }

        if ($userRow !== null) {
            $enabled = (bool) ($userRow['enabled'] ?? true);
            $apps = array_values(array_intersect($userRow['apps'] ?? [], ['bluebeam', 'planswift']));
            return [
                'allowed' => $enabled,
                'reason' => $enabled ? null : 'Your account does not have AI Desktop Agent access.',
                'apps' => $enabled ? $apps : [],
            ];
        }

        return [
            'allowed' => true,
            'reason' => null,
            'apps' => $cfg['default_apps'] ?? ['bluebeam', 'planswift'],
        ];
    }
}
