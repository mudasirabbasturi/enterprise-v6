<?php

namespace App\Services\MultiAgent;

use App\Models\Project;

/**
 * Agent 3: QA & Audit Agent
 * Cross-checks the Draft BOQ against the Scope Checklist & Client Notes before human approval.
 */
class QaAuditAgent
{
    public function run(Project $project, array $scopeResult, array $boqResult): array
    {
        $input = [
            'project_title' => (string) ($project->project_title ?? ''),
            'client_notes' => OpenAiJsonClient::cleanHtml($project->client?->notes ?? ''),
            'scope_checklist' => $scopeResult['scope_checklist'] ?? [],
            'missing_info_flags' => $scopeResult['missing_info_flags'] ?? [],
            'boq_items' => $boqResult['items'] ?? [],
            'grand_total' => $boqResult['grand_total'] ?? 0,
        ];

        $system = <<<'PROMPT'
You are the Construction Estimation QA & Audit Agent for Bidwinners Enterprise.
Cross-check the Draft BOQ against the Scope Checklist and Client Notes.
Return STRICT JSON with this exact schema:
{
  "audit_status": "PASS" | "ATTENTION_NEEDED",
  "score": 92,
  "matched_items": ["Gypsum Drywall Partitions covered in BOQ"],
  "missing_items": ["Exterior painting mentioned in scope but missing in BOQ"],
  "warnings": ["Verify door hardware unit rate against client spec"],
  "recommendation": "Clear 1-2 sentence sign-off recommendation for the Lead Estimator."
}
PROMPT;

        $res = OpenAiJsonClient::chatJson($system, "Audit Input:\n" . json_encode($input, JSON_PRETTY_PRINT));
        $data = $res['data'];

        return [
            'agent' => 'qa_audit',
            'model' => $res['model'],
            'audit_status' => ($data['audit_status'] ?? '') === 'PASS' ? 'PASS' : 'ATTENTION_NEEDED',
            'score' => max(0, min(100, (int) ($data['score'] ?? 80))),
            'matched_items' => array_values(array_filter((array) ($data['matched_items'] ?? []))),
            'missing_items' => array_values(array_filter((array) ($data['missing_items'] ?? []))),
            'warnings' => array_values(array_filter((array) ($data['warnings'] ?? []))),
            'recommendation' => (string) ($data['recommendation'] ?? ''),
        ];
    }
}
