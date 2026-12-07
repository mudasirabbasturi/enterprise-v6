<?php

namespace App\Services;

use App\Models\EnterpriseConfig;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

/**
 * Autonomous Read-Only ChatGPT (OpenAI) AI Agent Engine.
 * Interacts directly and safely with the database using read-only SELECT queries on ai_* views.
 */
class EnterpriseAiService
{
    private const MAX_STEPS = 8;
    private const MAX_ROWS = 150;
    private const MAX_RESULT_CHARS = 25000;

    private array $executedQueries = [];
    private array $toolCallLogs = [];

    /**
     * Run the agent loop for a user query (ChatGPT / OpenAI only).
     */
    public function ask(string $question, array $history = []): array
    {
        return $this->runOpenAiLoop($question, $history);
    }

    /**
     * OpenAI ChatGPT Agent Loop (Tool Calling standard)
     */
    private function runOpenAiLoop(string $question, array $history): array
    {
        $apiKey = trim((string)EnterpriseConfig::get('ai_openai_key', env('OPENAI_API_KEY', '')));
        $baseUrl = trim((string)EnterpriseConfig::get('ai_openai_base_url', 'https://api.openai.com/v1')) ?: 'https://api.openai.com/v1';
        $model = trim((string)EnterpriseConfig::get('ai_openai_model', 'gpt-4o')) ?: 'gpt-4o';

        if (empty($apiKey)) {
            return [
                'success' => false,
                'answer' => "No ChatGPT (OpenAI) API key configured. Please add your OpenAI API key in Settings -> AI Models.",
                'queries' => [],
                'tool_calls' => []
            ];
        }

        $messages = [['role' => 'system', 'content' => $this->systemPrompt()]];

        foreach (array_slice($history, -8) as $turn) {
            if (in_array($turn['role'] ?? '', ['user', 'assistant'], true) && !empty($turn['content'])) {
                $messages[] = ['role' => $turn['role'], 'content' => (string)$turn['content']];
            }
        }
        $messages[] = ['role' => 'user', 'content' => $question];

        $isReasoningModel = preg_match('/^(o1|o3|o4)/i', $model) === 1;

        for ($step = 0; $step < self::MAX_STEPS; $step++) {
            try {
                $payload = [
                    'model' => $model,
                    'messages' => $messages,
                    'tools' => $this->openAiTools(),
                ];
                if (!$isReasoningModel) {
                    $payload['temperature'] = 0.1;
                }

                $response = Http::withToken($apiKey)
                    ->timeout(60)
                    ->post(rtrim($baseUrl, '/') . '/chat/completions', $payload);

                if (!$response->successful()) {
                    return [
                        'success' => false,
                        'answer' => "ChatGPT (OpenAI) API Error: " . $response->body(),
                        'queries' => $this->executedQueries,
                        'tool_calls' => $this->toolCallLogs
                    ];
                }

                $resJson = $response->json();
                $msg = $resJson['choices'][0]['message'] ?? null;
                if (!$msg) {
                    break;
                }

                $messages[] = $msg;

                // If no more tool calls, return final answer
                if (empty($msg['tool_calls'])) {
                    return [
                        'success' => true,
                        'provider' => 'openai',
                        'model' => $model,
                        'answer' => $msg['content'] ?? '',
                        'queries' => $this->executedQueries,
                        'tool_calls' => $this->toolCallLogs
                    ];
                }

                // Execute tool calls
                foreach ($msg['tool_calls'] as $call) {
                    $fnName = $call['function']['name'] ?? '';
                    $rawArgs = $call['function']['arguments'] ?? '{}';
                    $args = json_decode($rawArgs, true) ?: [];

                    $result = $this->runTool($fnName, $args);
                    $jsonResult = json_encode($result, JSON_INVALID_UTF8_SUBSTITUTE | JSON_PARTIAL_OUTPUT_ON_ERROR);

                    if (strlen($jsonResult) > self::MAX_RESULT_CHARS) {
                        $jsonResult = substr($jsonResult, 0, self::MAX_RESULT_CHARS) . ' ...[truncated rows]';
                    }

                    $this->toolCallLogs[] = [
                        'step' => $step + 1,
                        'tool' => $fnName,
                        'args' => $args,
                        'result_snippet' => is_array($result) ? ($result['rows'] ?? $result) : $result
                    ];

                    $messages[] = [
                        'role' => 'tool',
                        'tool_call_id' => $call['id'],
                        'content' => $jsonResult,
                    ];
                }
            } catch (\Throwable $e) {
                Log::error("EnterpriseAiService Loop Exception: " . $e->getMessage());
                return [
                    'success' => false,
                    'answer' => "An error occurred during agent processing: " . $e->getMessage(),
                    'queries' => $this->executedQueries,
                    'tool_calls' => $this->toolCallLogs
                ];
            }
        }

        return [
            'success' => true,
            'answer' => "I reached the maximum reasoning steps. Please refine or ask a more specific query.",
            'queries' => $this->executedQueries,
            'tool_calls' => $this->toolCallLogs
        ];
    }

    // ------------------------------------------------------------------ Prompts & Tools

    private function systemPrompt(): string
    {
        $context = "";
        $contextPath = resource_path('agent/context.md');
        if (File::exists($contextPath)) {
            $context = File::get($contextPath);
        }

        return "You are an intelligent, accurate, and strictly READ-ONLY Data Analyst for the Enterprise HR and Project Management Database.\n"
            . "Today's date is: " . now()->toDateString() . ".\n\n"
            . "Guidelines:\n"
            . "1. Always inspect the schema using 'get_schema' or verify statuses with 'distinct_values' before assuming table or column names.\n"
            . "2. Query data using 'run_query'. All queries MUST be read-only SELECT statements on the 'ai_*' views.\n"
            . "3. You are strictly READ-ONLY. Never create, add, edit, update, or delete any database records. If asked to modify data, politely explain that you currently only have read-only access.\n"
            . "4. Provide well-formatted answers with summary figures, bullet points, or markdown tables when helpful.\n\n"
            . $context;
    }

    private function openAiTools(): array
    {
        return [
            [
                'type' => 'function',
                'function' => [
                    'name' => 'get_schema',
                    'description' => 'List all queryable read-only views (ai_*) with their columns and types.',
                    'parameters' => ['type' => 'object', 'properties' => new \stdClass()],
                ]
            ],
            [
                'type' => 'function',
                'function' => [
                    'name' => 'distinct_values',
                    'description' => 'Top 50 distinct values of a column in a view with counts. Use to inspect status names, departments, roles, etc.',
                    'parameters' => [
                        'type' => 'object',
                        'properties' => [
                            'view' => ['type' => 'string', 'description' => 'e.g. ai_projects, ai_employees'],
                            'column' => ['type' => 'string', 'description' => 'e.g. project_status, department'],
                        ],
                        'required' => ['view', 'column'],
                    ]
                ]
            ],
            [
                'type' => 'function',
                'function' => [
                    'name' => 'run_query',
                    'description' => 'Run ONE read-only SQL query (SELECT or WITH ... SELECT). Returns rows up to 150 items.',
                    'parameters' => [
                        'type' => 'object',
                        'properties' => [
                            'sql' => ['type' => 'string', 'description' => 'Clean MySQL SELECT query'],
                        ],
                        'required' => ['sql'],
                    ]
                ]
            ],
        ];
    }

    // ------------------------------------------------------------------ Tool Implementations

    private function runTool(string $name, array $args): mixed
    {
        try {
            return match ($name) {
                'get_schema' => $this->toolGetSchema(),
                'distinct_values' => $this->toolDistinctValues((string)($args['view'] ?? ''), (string)($args['column'] ?? '')),
                'run_query' => $this->toolRunQuery((string)($args['sql'] ?? '')),
                default => 'Unknown tool called: ' . $name,
            };
        } catch (\Throwable $e) {
            return 'Tool error: ' . $e->getMessage();
        }
    }

    private function toolGetSchema(): array
    {
        $rows = DB::select(
            "SELECT c.table_name AS view_name, c.column_name AS col, c.column_type AS typ
             FROM information_schema.columns c
             INNER JOIN information_schema.tables t
               ON t.table_schema = c.table_schema AND t.table_name = c.table_name
             WHERE c.table_schema = DATABASE()
               AND c.table_name LIKE 'ai\\_%'
               AND t.table_type = 'VIEW'
             ORDER BY c.table_name, c.ordinal_position"
        );

        $out = [];
        foreach ($rows as $r) {
            $out[$r->view_name][] = "{$r->col} ({$r->typ})";
        }
        return $out;
    }

    private function toolDistinctValues(string $view, string $column): array|string
    {
        if (!preg_match('/^ai_[a-z0-9_]+$/', $view) || !preg_match('/^[a-z0-9_]+$/', $column)) {
            return 'Error: Invalid view or column name format.';
        }

        return DB::select(
            "SELECT `$column` AS value, COUNT(*) AS total_count FROM `$view` GROUP BY 1 ORDER BY total_count DESC LIMIT 50"
        );
    }

    private function toolRunQuery(string $sql): array|string
    {
        $sql = trim($sql, " \t\n\r;");

        // Guardrails
        if ($error = $this->validateSql($sql)) {
            return $error;
        }

        $this->executedQueries[] = $sql;

        // Execute strictly in read-only mode, then restore session so chat history can be saved
        try {
            try {
                DB::statement('SET SESSION TRANSACTION READ ONLY');
            } catch (\Throwable $e) {}

            $rows = DB::select($sql);
        } finally {
            try {
                DB::statement('SET SESSION TRANSACTION READ WRITE');
            } catch (\Throwable $e) {}
        }

        $total = count($rows);
        $sliced = array_slice($rows, 0, self::MAX_ROWS);

        return [
            'total_found' => $total,
            'returned_count' => count($sliced),
            'rows' => $sliced,
            'sql' => $sql
        ];
    }

    private function validateSql(string $sql): ?string
    {
        if ($sql === '' || !preg_match('/^(select|with)\b/i', $sql)) {
            return 'Security Error: Only SELECT or WITH ... SELECT queries are allowed.';
        }
        if (str_contains($sql, ';')) {
            return 'Security Error: Semicolons and multi-statement queries are forbidden.';
        }
        if (preg_match('~(--|/\*|#)~', $sql)) {
            return 'Security Error: SQL comments are not permitted.';
        }
        if (preg_match('/\b(insert|update|delete|drop|alter|truncate|create|grant|revoke|into\s+outfile|into\s+dumpfile)\b/i', $sql)) {
            return 'Security Error: Database modification operations are strictly blocked.';
        }
        return null;
    }

    /**
     * Test connection for ChatGPT (OpenAI).
     */
    public static function testProvider(string $provider, string $apiKey, string $model, string $baseUrl = ''): array
    {
        try {
            $endpointBase = trim($baseUrl) ?: trim((string)EnterpriseConfig::get('ai_openai_base_url', 'https://api.openai.com/v1')) ?: 'https://api.openai.com/v1';
            $targetModel = trim($model) ?: 'gpt-4o-mini';
            $isReasoningModel = preg_match('/^(o1|o3|o4)/i', $targetModel) === 1;

            $payload = [
                'model' => $targetModel,
                'messages' => [['role' => 'user', 'content' => 'Ping']],
            ];
            if ($isReasoningModel) {
                $payload['max_completion_tokens'] = 10;
            } else {
                $payload['max_tokens'] = 5;
            }

            $res = Http::withToken(trim($apiKey))
                ->timeout(15)
                ->post(rtrim($endpointBase, '/') . '/chat/completions', $payload);

            if ($res->successful()) {
                return ['success' => true, 'message' => "Successfully connected to ChatGPT ({$targetModel})."];
            }

            $errMsg = $res->json('error.message') ?? $res->body();
            return ['success' => false, 'message' => "Connection failed: " . $errMsg];
        } catch (\Throwable $e) {
            return ['success' => false, 'message' => "Connection exception: " . $e->getMessage()];
        }
    }
}
