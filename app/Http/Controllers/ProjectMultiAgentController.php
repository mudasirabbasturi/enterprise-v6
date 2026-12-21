<?php

namespace App\Http\Controllers;

use App\Models\Project;
use App\Services\MultiAgent\ProjectAgentOrchestrator;
use Illuminate\Http\Request;
use Inertia\Inertia;

class ProjectMultiAgentController extends Controller
{
    public function dashboard(ProjectAgentOrchestrator $orchestrator)
    {
        return Inertia::render('Pages/AiAgents/Dashboard', [
            'runs' => $orchestrator->listAllRuns(),
        ]);
    }

    public function approve(Request $request, $projectId, ProjectAgentOrchestrator $orchestrator)
    {
        $data = $request->validate([
            'status' => 'required|in:approved,revision_requested,pending_review',
            'note' => 'nullable|string|max:1000',
            'apply_suggested_points' => 'nullable|boolean',
        ]);

        $project = Project::findOrFail($projectId);
        $state = $orchestrator->setApproval(
            (int) $project->id,
            $data['status'],
            (string) ($data['note'] ?? ''),
            $request->user()?->name ?? 'Admin'
        );

        if (!empty($data['apply_suggested_points']) && !empty($state['scope']['suggested_points'])) {
            $project->update(['project_points' => (int) $state['scope']['suggested_points']]);
        }

        return response()->json([
            'ok' => true,
            'message' => $data['status'] === 'approved' ? 'AI draft approved.' : 'Revision requested.',
            'state' => $state,
        ]);
    }
    public function show($projectId, ProjectAgentOrchestrator $orchestrator)
    {
        $project = Project::with('client:id,name,notes')->findOrFail($projectId);
        return response()->json([
            'ok' => true,
            'project' => [
                'id' => $project->id,
                'project_title' => $project->project_title,
                'project_status' => $project->project_status,
            ],
            'state' => $orchestrator->getState((int) $project->id),
        ]);
    }

    public function run(Request $request, $projectId, ProjectAgentOrchestrator $orchestrator)
    {
        $request->validate([
            'stage' => 'nullable|in:all,scope,boq,qa',
            'waste_pct' => 'nullable|numeric|min:0|max:50',
            'takeoff_csv_text' => 'nullable|string|max:100000',
            'takeoff_csv_file' => 'nullable|file|max:5120',
        ]);

        $project = Project::with('client:id,name,notes')->findOrFail($projectId);
        $stage = (string) ($request->input('stage', 'all'));
        $wastePct = (float) ($request->input('waste_pct', 10));

        $takeoffCsv = (string) ($request->input('takeoff_csv_text', ''));
        if ($request->hasFile('takeoff_csv_file')) {
            $takeoffCsv = (string) file_get_contents($request->file('takeoff_csv_file')->getRealPath());
        }

        try {
            $state = $orchestrator->run($project, $stage, $takeoffCsv, $wastePct);
            return response()->json([
                'ok' => true,
                'message' => 'AI Agents completed successfully.',
                'state' => $state,
            ]);
        } catch (\Throwable $e) {
            return response()->json([
                'ok' => false,
                'message' => $e->getMessage(),
                'state' => $orchestrator->getState((int) $project->id),
            ], 422);
        }
    }

    public function exportBoq($projectId, ProjectAgentOrchestrator $orchestrator)
    {
        $project = Project::findOrFail($projectId);
        $state = $orchestrator->getState((int) $project->id);
        $items = $state['boq']['items'] ?? [];

        $slug = preg_replace('/[^a-zA-Z0-9_-]+/', '_', (string) ($project->project_title ?? "project_{$project->id}"));
        $filename = "BOQ_{$slug}_{$project->id}.csv";

        return response()->streamDownload(function () use ($items) {
            $out = fopen('php://output', 'w');
            fputcsv($out, ['CSI Code', 'Description', 'Quantity', 'Unit', 'Waste %', 'Adjusted Qty (Formula)', 'Unit Rate', 'Total (Formula)', 'Notes']);
            $rowNum = 2;
            foreach ($items as $it) {
                fputcsv($out, [
                    $it['csi_code'] ?? '',
                    $it['description'] ?? '',
                    $it['quantity'] ?? 0,
                    $it['unit'] ?? 'LS',
                    $it['waste_pct'] ?? 10,
                    "=C{$rowNum}*(1+E{$rowNum}/100)",
                    $it['unit_rate'] ?? 0,
                    "=F{$rowNum}*G{$rowNum}",
                    $it['notes'] ?? '',
                ]);
                $rowNum++;
            }
            if ($rowNum > 2) {
                $lastRow = $rowNum - 1;
                fputcsv($out, ['', 'GRAND TOTAL', '', '', '', '', '', "=SUM(H2:H{$lastRow})", '']);
            }
            fclose($out);
        }, $filename, [
            'Content-Type' => 'text/csv; charset=UTF-8',
        ]);
    }
}
