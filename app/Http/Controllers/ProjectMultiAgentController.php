<?php

namespace App\Http\Controllers;

use App\Models\Project;
use App\Services\MultiAgent\DesktopJobQueue;
use App\Services\MultiAgent\ProjectAgentOrchestrator;
use Illuminate\Http\Request;
use Inertia\Inertia;

class ProjectMultiAgentController extends Controller
{
    public function dashboard(ProjectAgentOrchestrator $orchestrator, DesktopJobQueue $queue)
    {
        return Inertia::render('Pages/AiAgents/Dashboard', [
            'runs' => $orchestrator->listAllRuns(),
            'desktopJobs' => $queue->listJobs(),
        ]);
    }

    public function dispatchToDesktop(Request $request, $projectId, DesktopJobQueue $queue)
    {
        $project = Project::with('client')->findOrFail($projectId);
        $notes = (string) $request->input('notes', '');
        $blueprintUrl = (string) $request->input('blueprint_url', '');
        $targetTrades = $request->input('target_trades', ['flooring_sf']);
        if (!is_array($targetTrades)) {
            $targetTrades = ['flooring_sf'];
        }

        $job = $queue->enqueue(
            $project,
            $request->user()?->name ?? 'Admin',
            $notes,
            $blueprintUrl,
            $targetTrades
        );

        return response()->json([
            'ok' => true,
            'message' => 'Project dispatched to Desktop 8-Agent Pipeline queue.',
            'job' => $job,
        ]);
    }

    public function desktopJobs(DesktopJobQueue $queue)
    {
        return response()->json([
            'ok' => true,
            'ably_key' => env('ABLY_API_KEY') ?: config('services.ably.key') ?: null,
            'jobs' => $queue->listJobs(),
        ]);
    }

    public function updateDesktopJob(Request $request, string $jobId, DesktopJobQueue $queue)
    {
        $data = $request->validate([
            'status' => 'required|in:pending,in_bluebeam,marking,visual_qa,syncing,completed,failed',
            'agent_stage' => 'nullable|integer|min:1|max:8',
            'visual_qa_status' => 'nullable|string|max:50',
            'notes' => 'nullable|string|max:1000',
        ]);

        $meta = [];
        if (array_key_exists('notes', $data)) {
            $meta['operator_notes'] = (string) $data['notes'];
        }
        if (isset($data['agent_stage'])) {
            $meta['agent_stage'] = (int) $data['agent_stage'];
        }
        if (isset($data['visual_qa_status'])) {
            $meta['visual_qa_status'] = (string) $data['visual_qa_status'];
        }

        $job = $queue->updateStatus($jobId, $data['status'], $meta);
        if (!$job) {
            return response()->json(['ok' => false, 'message' => 'Job not found.'], 404);
        }

        return response()->json(['ok' => true, 'job' => $job]);
    }

    public function uploadDesktopJobCsv(
        Request $request,
        string $jobId,
        DesktopJobQueue $queue,
        ProjectAgentOrchestrator $orchestrator
    ) {
        $job = $queue->getJob($jobId);
        if (!$job) {
            return response()->json(['ok' => false, 'message' => 'Job not found.'], 404);
        }

        $request->validate([
            'takeoff_csv_file' => 'required|file|max:5120',
            'marked_pdf_file' => 'nullable|file|max:102400',
            'waste_pct' => 'nullable|numeric|min:0|max:50',
            'visual_qa_status' => 'nullable|string|max:50',
        ]);

        $project = Project::with('client:id,name,notes')->findOrFail($job['project_id']);
        $takeoffCsv = (string) file_get_contents($request->file('takeoff_csv_file')->getRealPath());
        $wastePct = (float) $request->input('waste_pct', 10);

        $markedPdfUrl = $job['marked_pdf_url'] ?? null;
        if ($request->hasFile('marked_pdf_file')) {
            $dest = public_path('downloads/ai-marked');
            if (!\Illuminate\Support\Facades\File::isDirectory($dest)) {
                \Illuminate\Support\Facades\File::makeDirectory($dest, 0755, true);
            }
            $pdfName = 'Project_' . $project->id . '_Marked_' . time() . '.pdf';
            $request->file('marked_pdf_file')->move($dest, $pdfName);
            $markedPdfUrl = url('downloads/ai-marked/' . $pdfName);
        }

        $queue->updateStatus($jobId, 'syncing', ['agent_stage' => 6, 'marked_pdf_url' => $markedPdfUrl]);

        try {
            $state = $orchestrator->run($project, 'all', $takeoffCsv, $wastePct);
            $updatedJob = $queue->updateStatus($jobId, 'completed', [
                'agent_stage' => 8,
                'marked_pdf_url' => $markedPdfUrl,
                'visual_qa_status' => $request->input('visual_qa_status', 'PASS'),
                'boq_total' => $state['boq']['grand_total'] ?? null,
                'qa_score' => $state['qa']['score'] ?? null,
            ]);

            return response()->json([
                'ok' => true,
                'message' => 'Marked PDF & Bluebeam CSV processed by BOQ + Spec Audit Agents.',
                'job' => $updatedJob,
                'state' => $state,
            ]);
        } catch (\Throwable $e) {
            $queue->updateStatus($jobId, 'failed', ['error' => $e->getMessage()]);
            return response()->json(['ok' => false, 'message' => $e->getMessage()], 422);
        }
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
