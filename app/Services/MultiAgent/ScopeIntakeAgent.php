<?php

namespace App\Services\MultiAgent;

use App\Models\Project;

/**
 * Agent 1: Scope & Intake Analyst
 * Extracts structured CSI divisions, takeoff checklist, missing info/RFI flags, and suggested points.
 */
class ScopeIntakeAgent
{
    public function run(Project $project): array
    {
        $context = [
            'project_id' => $project->id,
            'title' => (string) ($project->project_title ?? ''),
            'address' => OpenAiJsonClient::cleanHtml($project->project_address),
            'status' => (string) ($project->project_status ?? 'Pending'),
            'construction_type' => (string) ($project->project_construction_type ?? ''),
            'area' => (string) ($project->project_area ?? ''),
            'floor_number' => (string) ($project->project_floor_number ?? ''),
            'due_date' => (string) ($project->project_due_date ?? ''),
            'main_scope' => OpenAiJsonClient::cleanHtml($project->project_main_scope),
            'scope_details' => OpenAiJsonClient::cleanHtml($project->project_scope_details),
            'pricing_notes' => OpenAiJsonClient::cleanHtml($project->project_pricing),
            'client_notes' => OpenAiJsonClient::cleanHtml($project->client?->notes ?? ''),
            'template' => OpenAiJsonClient::cleanHtml($project->project_template),
        ];

        $system = <<<'PROMPT'
You are the Senior Construction Intake & Scope Analyst Agent for Bidwinners Enterprise.
Analyze the project details and return STRICT JSON with this exact schema:
{
  "summary": "2-sentence executive summary of the estimation scope",
  "csi_trades": ["Div 09 - Finishes", "Div 08 - Openings"],
  "complexity": "Low" | "Medium" | "High",
  "suggested_points": 10,
  "scope_checklist": [
    {"csi_code": "09-2900", "item": "Gypsum Drywall Partitions", "unit": "SF", "priority": "High"}
  ],
  "missing_info_flags": ["Clarify ceiling height on 2nd floor", "Confirm waste factor"]
}
Be practical, concise, and specific to construction takeoff & estimating.
PROMPT;

        $res = OpenAiJsonClient::chatJson($system, "Project Data:\n" . json_encode($context, JSON_PRETTY_PRINT));
        $data = $res['data'];

        return [
            'agent' => 'scope_intake',
            'model' => $res['model'],
            'summary' => (string) ($data['summary'] ?? ''),
            'csi_trades' => array_values(array_filter((array) ($data['csi_trades'] ?? []))),
            'complexity' => in_array($data['complexity'] ?? '', ['Low', 'Medium', 'High'], true) ? $data['complexity'] : 'Medium',
            'suggested_points' => max(1, (int) ($data['suggested_points'] ?? 5)),
            'scope_checklist' => array_values((array) ($data['scope_checklist'] ?? [])),
            'missing_info_flags' => array_values(array_filter((array) ($data['missing_info_flags'] ?? []))),
        ];
    }
}
