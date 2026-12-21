<?php

namespace App\Services\MultiAgent;

use App\Models\Project;
use Illuminate\Support\Facades\File;

/**
 * Phase 1 Multi-Agent Orchestrator for Bidwinners Enterprise.
 * Coordinates ScopeIntakeAgent -> ExcelBoqAgent -> QaAuditAgent with full audit logging.
 */
class ProjectAgentOrchestrator
{
    private function statePath(int $projectId): string
    {
        $dir = storage_path('app/ai_agent_runs');
        if (!File::exists($dir)) {
            File::makeDirectory($dir, 0755, true);
        }
        return $dir . DIRECTORY_SEPARATOR . "project_{$projectId}.json";
    }

    public function getState(int $projectId): array
    {
        $path = $this->statePath($projectId);
        if (!File::exists($path)) {
            return [
                'project_id' => $projectId,
                'updated_at' => null,
                'scope' => null,
                'boq' => null,
                'qa' => null,
                'approval' => [
                    'status' => 'pending_review',
                    'by' => null,
                    'note' => '',
                    'at' => null,
                ],
                'logs' => [],
            ];
        }
        $decoded = json_decode((string) File::get($path), true);
        if (!is_array($decoded)) {
            return [
                'project_id' => $projectId,
                'updated_at' => null,
                'scope' => null,
                'boq' => null,
                'qa' => null,
                'approval' => [
                    'status' => 'pending_review',
                    'by' => null,
                    'note' => '',
                    'at' => null,
                ],
                'logs' => [],
            ];
        }
        if (!isset($decoded['approval']) || !is_array($decoded['approval'])) {
            $decoded['approval'] = [
                'status' => 'pending_review',
                'by' => null,
                'note' => '',
                'at' => null,
            ];
        }
        return $decoded;
    }

    public function setApproval(int $projectId, string $status, string $note = '', string $by = 'Admin'): array
    {
        $state = $this->getState($projectId);
        $cleanStatus = in_array($status, ['approved', 'revision_requested', 'pending_review'], true)
            ? $status
            : 'pending_review';

        $state['approval'] = [
            'status' => $cleanStatus,
            'by' => $by,
            'note' => trim($note),
            'at' => now()->toIso8601String(),
        ];

        $logs = is_array($state['logs'] ?? null) ? $state['logs'] : [];
        $logs[] = [
            'agent' => 'Human Approval (' . strtoupper($cleanStatus) . ')',
            'status' => 'success',
            'duration_ms' => 0,
            'by' => $by,
            'at' => now()->toIso8601String(),
        ];
        $state['logs'] = array_slice($logs, -30);
        $this->saveState($projectId, $state);

        return $state;
    }

    public function listAllRuns(): array
    {
        $dir = storage_path('app/ai_agent_runs');
        if (!File::exists($dir)) {
            return [];
        }

        $runs = [];
        foreach (File::files($dir) as $file) {
            if ($file->getExtension() !== 'json') {
                continue;
            }
            $decoded = json_decode((string) File::get($file->getPathname()), true);
            if (!is_array($decoded) || empty($decoded['project_id'])) {
                continue;
            }
            $runs[(int) $decoded['project_id']] = $decoded;
        }

        if (empty($runs)) {
            return [];
        }

        $projects = Project::with('client:id,name')
            ->whereIn('id', array_keys($runs))
            ->get(['id', 'project_title', 'project_status', 'project_due_date', 'project_points', 'client_id'])
            ->keyBy('id');

        $out = [];
        foreach ($runs as $pid => $state) {
            $proj = $projects->get($pid);
            if (!$proj) {
                continue;
            }
            $out[] = [
                'project_id' => $pid,
                'project_title' => $proj->project_title,
                'project_status' => $proj->project_status,
                'project_due_date' => $proj->project_due_date,
                'project_points' => $proj->project_points,
                'client_name' => $proj->client?->name ?? '—',
                'updated_at' => $state['updated_at'] ?? null,
                'complexity' => $state['scope']['complexity'] ?? null,
                'suggested_points' => $state['scope']['suggested_points'] ?? null,
                'boq_items_count' => is_array($state['boq']['items'] ?? null) ? count($state['boq']['items']) : 0,
                'boq_grand_total' => $state['boq']['grand_total'] ?? null,
                'qa_status' => $state['qa']['audit_status'] ?? null,
                'qa_score' => $state['qa']['score'] ?? null,
                'approval' => $state['approval'] ?? ['status' => 'pending_review', 'by' => null, 'note' => '', 'at' => null],
            ];
        }

        usort($out, fn ($a, $b) => strcmp((string) ($b['updated_at'] ?? ''), (string) ($a['updated_at'] ?? '')));
        return $out;
    }

    private function saveState(int $projectId, array $state): void
    {
        $state['project_id'] = $projectId;
        $state['updated_at'] = now()->toIso8601String();
        File::put($this->statePath($projectId), json_encode($state, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
    }

    public function run(Project $project, string $stage = 'all', string $takeoffCsv = '', float $wastePct = 10.0): array
    {
        $state = $this->getState((int) $project->id);
        $logs = is_array($state['logs'] ?? null) ? $state['logs'] : [];

        $runStep = function (string $name, callable $fn) use (&$logs) {
            $t0 = microtime(true);
            try {
                $result = $fn();
                $logs[] = [
                    'agent' => $name,
                    'status' => 'success',
                    'duration_ms' => (int) round((microtime(true) - $t0) * 1000),
                    'at' => now()->toIso8601String(),
                ];
                return $result;
            } catch (\Throwable $e) {
                $logs[] = [
                    'agent' => $name,
                    'status' => 'error',
                    'error' => $e->getMessage(),
                    'duration_ms' => (int) round((microtime(true) - $t0) * 1000),
                    'at' => now()->toIso8601String(),
                ];
                throw $e;
            }
        };

        if ($stage === 'all' || $stage === 'scope') {
            $state['scope'] = $runStep('Scope & Intake Agent', fn () => (new ScopeIntakeAgent())->run($project));
        }

        if ($stage === 'all' || $stage === 'boq') {
            $scopeRes = is_array($state['scope'] ?? null) ? $state['scope'] : [];
            $state['boq'] = $runStep('Excel & Pricing BOQ Agent', fn () => (new ExcelBoqAgent())->run($project, $scopeRes, $takeoffCsv, $wastePct));
        }

        if ($stage === 'all' || $stage === 'qa') {
            $scopeRes = is_array($state['scope'] ?? null) ? $state['scope'] : [];
            $boqRes = is_array($state['boq'] ?? null) ? $state['boq'] : [];
            $state['qa'] = $runStep('QA & Audit Agent', fn () => (new QaAuditAgent())->run($project, $scopeRes, $boqRes));
        }

        $state['logs'] = array_slice($logs, -30);
        $this->saveState((int) $project->id, $state);

        return $state;
    }
}
