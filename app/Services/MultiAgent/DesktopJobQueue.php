<?php

namespace App\Services\MultiAgent;

use App\Models\Project;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;

class DesktopJobQueue
{
    private function storageFile(): string
    {
        $dir = storage_path('app/ai_agent_jobs');
        if (!File::isDirectory($dir)) {
            File::makeDirectory($dir, 0755, true);
        }
        return $dir . '/jobs.json';
    }

    public function listJobs(): array
    {
        $path = $this->storageFile();
        if (!File::exists($path)) {
            return [];
        }
        $decoded = json_decode(File::get($path), true);
        return is_array($decoded) ? $decoded : [];
    }

    private function saveJobs(array $jobs): void
    {
        File::put(
            $this->storageFile(),
            json_encode(array_values($jobs), JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES)
        );
    }

    public function getJob(string $jobId): ?array
    {
        foreach ($this->listJobs() as $job) {
            if (($job['id'] ?? '') === $jobId) {
                return $job;
            }
        }
        return null;
    }

    public function enqueue(Project $project, string $dispatchedBy = 'Admin', string $notes = ''): array
    {
        $project->loadMissing('client');
        $orchestrator = new ProjectAgentOrchestrator();
        $aiState = $orchestrator->getState($project->id);

        $job = [
            'id' => (string) Str::uuid(),
            'project_id' => $project->id,
            'project_title' => $project->project_title ?? "Project #{$project->id}",
            'client_name' => $project->client?->client_name ?? '—',
            'project_status' => $project->project_status ?? 'Pending',
            'project_address' => $project->project_address ?? '',
            'status' => 'pending', // pending | in_bluebeam | syncing | completed | failed
            'notes' => trim($notes),
            'dispatched_by' => $dispatchedBy,
            'scope_checklist' => $aiState['scope']['scope_checklist'] ?? [],
            'scope_summary' => $aiState['scope']['summary'] ?? '',
            'boq_total' => $aiState['boq']['grand_total'] ?? null,
            'qa_score' => $aiState['qa']['score'] ?? null,
            'created_at' => now()->toIso8601String(),
            'updated_at' => now()->toIso8601String(),
        ];

        $jobs = $this->listJobs();
        array_unshift($jobs, $job);
        $this->saveJobs(array_slice($jobs, 0, 200));

        $this->publishAblyEvent('job-queued', [
            'job_id' => $job['id'],
            'project_id' => $job['project_id'],
            'project_title' => $job['project_title'],
            'dispatched_by' => $dispatchedBy,
        ]);

        return $job;
    }

    public function updateStatus(string $jobId, string $status, array $meta = []): ?array
    {
        $jobs = $this->listJobs();
        $updated = null;

        foreach ($jobs as &$job) {
            if (($job['id'] ?? '') === $jobId) {
                $job['status'] = $status;
                $job['updated_at'] = now()->toIso8601String();
                foreach ($meta as $k => $v) {
                    $job[$k] = $v;
                }
                $updated = $job;
                break;
            }
        }
        unset($job);

        if ($updated) {
            $this->saveJobs($jobs);
            $this->publishAblyEvent('job-updated', [
                'job_id' => $jobId,
                'status' => $status,
            ]);
        }

        return $updated;
    }

    private function publishAblyEvent(string $eventName, array $payload): void
    {
        $apiKey = env('ABLY_API_KEY') ?: config('services.ably.key');
        if (!$apiKey || !str_contains($apiKey, ':')) {
            return;
        }
        try {
            [$keyName, $keySecret] = explode(':', $apiKey, 2);
            Http::withBasicAuth($keyName, $keySecret)
                ->timeout(4)
                ->post('https://rest.ably.io/channels/ai-agent-jobs/messages', [
                    'name' => $eventName,
                    'data' => $payload,
                ]);
        } catch (\Throwable $e) {
            // Non-blocking: Desktop Agent also supports manual Fetch & polling
        }
    }
}
