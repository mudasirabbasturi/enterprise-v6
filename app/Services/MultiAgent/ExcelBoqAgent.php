<?php

namespace App\Services\MultiAgent;

use App\Models\Project;

/**
 * Agent 2: Excel & Pricing BOQ Agent
 * Converts Bluebeam/PlanSwift takeoff CSV (or Scope Checklist) into a structured Draft BOQ with waste % and unit rates.
 */
class ExcelBoqAgent
{
    public function run(Project $project, array $scopeResult = [], string $takeoffCsv = '', float $wastePct = 10.0): array
    {
        $wastePct = max(0.0, min(50.0, $wastePct));
        $csvSnippet = mb_substr(trim($takeoffCsv), 0, 12000);

        $input = [
            'project_title' => (string) ($project->project_title ?? ''),
            'construction_type' => (string) ($project->project_construction_type ?? ''),
            'area' => (string) ($project->project_area ?? ''),
            'default_waste_pct' => $wastePct,
            'scope_checklist' => $scopeResult['scope_checklist'] ?? [],
            'takeoff_csv_provided' => $csvSnippet !== '',
            'takeoff_csv' => $csvSnippet,
        ];

        $system = <<<'PROMPT'
You are the Construction Excel & Pricing BOQ Estimator Agent for Bidwinners Enterprise.
Generate a realistic, structured Draft Bill of Quantities (BOQ) from the provided Bluebeam/PlanSwift takeoff CSV (if provided) OR from the Scope Checklist.
Return STRICT JSON with this exact schema:
{
  "source": "takeoff_csv" | "scope_estimate",
  "currency": "USD",
  "waste_pct": 10,
  "items": [
    {
      "csi_code": "09-2900",
      "description": "Gypsum Drywall Partitions",
      "quantity": 1920,
      "unit": "SF",
      "waste_pct": 10,
      "unit_rate": 4.25,
      "notes": "Standard US commercial rate"
    }
  ],
  "pricing_notes": "Brief note on rate assumptions"
}
Rules:
- Every item must have numeric quantity > 0 and numeric unit_rate >= 0.
- If takeoff_csv is provided, preserve the exact quantities and units from the CSV.
PROMPT;

        $res = OpenAiJsonClient::chatJson($system, "Input:\n" . json_encode($input, JSON_PRETTY_PRINT));
        $data = $res['data'];
        $rawItems = is_array($data['items'] ?? null) ? $data['items'] : [];

        $items = [];
        $grandTotal = 0.0;
        foreach ($rawItems as $row) {
            $qty = max(0.0, (float) ($row['quantity'] ?? 0));
            $w = isset($row['waste_pct']) ? max(0.0, (float) $row['waste_pct']) : $wastePct;
            $adjQty = round($qty * (1 + ($w / 100.0)), 2);
            $rate = max(0.0, (float) ($row['unit_rate'] ?? 0));
            $total = round($adjQty * $rate, 2);
            $grandTotal += $total;

            $items[] = [
                'csi_code' => (string) ($row['csi_code'] ?? ''),
                'description' => (string) ($row['description'] ?? 'Line Item'),
                'quantity' => $qty,
                'unit' => (string) ($row['unit'] ?? 'LS'),
                'waste_pct' => $w,
                'adjusted_qty' => $adjQty,
                'unit_rate' => $rate,
                'total' => $total,
                'notes' => (string) ($row['notes'] ?? ''),
            ];
        }

        return [
            'agent' => 'excel_boq',
            'model' => $res['model'],
            'source' => $csvSnippet !== '' ? 'takeoff_csv' : 'scope_estimate',
            'currency' => (string) ($data['currency'] ?? 'USD'),
            'waste_pct' => $wastePct,
            'items' => $items,
            'grand_total' => round($grandTotal, 2),
            'pricing_notes' => (string) ($data['pricing_notes'] ?? ''),
        ];
    }
}
