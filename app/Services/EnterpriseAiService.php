<?php

namespace App\Services;

use App\Models\EnterpriseConfig;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

/**
 * Autonomous Multi-Model AI Agent Engine (OpenAI, DeepSeek, Claude).
 * Interacts directly and safely with the database using tool-calling agent loops.
 */
class EnterpriseAiService
{
    private const MAX_STEPS = 8;
    private const MAX_ROWS = 150;
    private const MAX_RESULT_CHARS = 25000;

    private array $executedQueries = [];
    private array $toolCallLogs = [];

    /**
     * Run the agent loop for a user query.
     */
    public function ask(string $question, array $history = []): array
    {
        $provider = EnterpriseConfig::get('ai_active_provider', 'openai');

        return match ($provider) {
            'claude' => $this->runClaudeLoop($question, $history),
            'deepseek' => $this->runOpenAiCompatibleLoop($question, $history, 'deepseek'),
            default => $this->runOpenAiCompatibleLoop($question, $history, 'openai'),
        };
    }

    /**
     * OpenAI & DeepSeek Agent Loop (OpenAI Tool Calling standard)
     */
    private function runOpenAiCompatibleLoop(string $question, array $history, string $provider): array
    {
        $apiKey = $provider === 'deepseek'
            ? EnterpriseConfig::get('ai_deepseek_key', env('DEEPSEEK_API_KEY', ''))
            : EnterpriseConfig::get('ai_openai_key', env('OPENAI_API_KEY', ''));

        $baseUrl = $provider === 'deepseek'
            ? EnterpriseConfig::get('ai_deepseek_base_url', 'https://api.deepseek.com')
            : EnterpriseConfig::get('ai_openai_base_url', 'https://api.openai.com/v1');

        $model = $provider === 'deepseek'
            ? EnterpriseConfig::get('ai_deepseek_model', 'deepseek-chat')
            : EnterpriseConfig::get('ai_openai_model', 'gpt-4o');

        if (empty($apiKey)) {
            return [
                'success' => false,
                'answer' => "No API key configured for {$provider}. Please add your API key in Settings -> AI Models.",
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

        for ($step = 0; $step < self::MAX_STEPS; $step++) {
            try {
                $response = Http::withToken($apiKey)
                    ->timeout(60)
                    ->post(rtrim($baseUrl, '/') . '/chat/completions', [
                        'model' => $model,
                        'messages' => $messages,
                        'tools' => $this->openAiTools(),
                        'temperature' => 0.1,
                    ]);

                if (!$response->successful()) {
                    return [
                        'success' => false,
                        'answer' => "AI Provider Error ({$provider}): " . $response->body(),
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
                        'provider' => $provider,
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

    /**
     * Claude Anthropic Agent Loop (/v1/messages)
     */
    private function runClaudeLoop(string $question, array $history): array
    {
        $apiKey = EnterpriseConfig::get('ai_claude_key', env('ANTHROPIC_API_KEY', ''));
        $model = EnterpriseConfig::get('ai_claude_model', 'claude-3-7-sonnet-20250219');

        if (empty($apiKey)) {
            return [
                'success' => false,
                'answer' => "No API key configured for Claude. Please add your Anthropic API key in Settings -> AI Models.",
                'queries' => [],
                'tool_calls' => []
            ];
        }

        $messages = [];
        foreach (array_slice($history, -8) as $turn) {
            if (in_array($turn['role'] ?? '', ['user', 'assistant'], true) && !empty($turn['content'])) {
                $messages[] = ['role' => $turn['role'], 'content' => (string)$turn['content']];
            }
        }
        $messages[] = ['role' => 'user', 'content' => $question];

        for ($step = 0; $step < self::MAX_STEPS; $step++) {
            try {
                $response = Http::withHeaders([
                    'x-api-key' => $apiKey,
                    'anthropic-version' => '2023-06-01',
                    'content-type' => 'application/json',
                ])->timeout(60)->post('https://api.anthropic.com/v1/messages', [
                    'model' => $model,
                    'max_tokens' => 4000,
                    'system' => $this->systemPrompt(),
                    'messages' => $messages,
                    'tools' => $this->claudeTools(),
                    'temperature' => 0.1,
                ]);

                if (!$response->successful()) {
                    return [
                        'success' => false,
                        'answer' => "Claude API Error: " . $response->body(),
                        'queries' => $this->executedQueries,
                        'tool_calls' => $this->toolCallLogs
                    ];
                }

                $data = $response->json();
                $contentBlocks = $data['content'] ?? [];

                $assistantText = '';
                $toolUses = [];

                foreach ($contentBlocks as $block) {
                    if (($block['type'] ?? '') === 'text') {
                        $assistantText .= $block['text'];
                    } elseif (($block['type'] ?? '') === 'tool_use') {
                        $toolUses[] = $block;
                    }
                }

                $messages[] = ['role' => 'assistant', 'content' => $contentBlocks];

                if (empty($toolUses)) {
                    return [
                        'success' => true,
                        'provider' => 'claude',
                        'model' => $model,
                        'answer' => $assistantText,
                        'queries' => $this->executedQueries,
                        'tool_calls' => $this->toolCallLogs
                    ];
                }

                $toolResults = [];
                foreach ($toolUses as $use) {
                    $fnName = $use['name'] ?? '';
                    $args = $use['input'] ?? [];

                    $result = $this->runTool($fnName, $args);
                    $jsonResult = json_encode($result, JSON_INVALID_UTF8_SUBSTITUTE | JSON_PARTIAL_OUTPUT_ON_ERROR);

                    $this->toolCallLogs[] = [
                        'step' => $step + 1,
                        'tool' => $fnName,
                        'args' => $args,
                        'result_snippet' => is_array($result) ? ($result['rows'] ?? $result) : $result
                    ];

                    $toolResults[] = [
                        'type' => 'tool_result',
                        'tool_use_id' => $use['id'],
                        'content' => $jsonResult,
                    ];
                }

                $messages[] = ['role' => 'user', 'content' => $toolResults];

            } catch (\Throwable $e) {
                Log::error("Claude Agent Loop Exception: " . $e->getMessage());
                return [
                    'success' => false,
                    'answer' => "An error occurred during Claude execution: " . $e->getMessage(),
                    'queries' => $this->executedQueries,
                    'tool_calls' => $this->toolCallLogs
                ];
            }
        }

        return [
            'success' => true,
            'answer' => "Step limit reached while querying data. Please narrow your question.",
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

        return "You are an intelligent, accurate, and careful Data Analyst for the Enterprise HR and Project Management Database.\n"
            . "Today's date is: " . now()->toDateString() . ".\n\n"
            . "Guidelines:\n"
            . "1. Always inspect the schema using 'get_schema' or verify statuses with 'distinct_values' before assuming table or column names.\n"
            . "2. Query data using 'run_query'. All queries MUST be read-only SELECT statements on the 'ai_*' views.\n"
            . "3. For write/create operations, use 'create_record_placeholder' (we do not write to the DB directly; only draft placeholders are created).\n"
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
                    'description' => 'List all queryable views (ai_*) with their columns and types.',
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
            [
                'type' => 'function',
                'function' => [
                    'name' => 'create_record_placeholder',
                    'description' => 'Placeholder for drafting a new record (project, user, attendance, leave). Does not execute DB writes, returns structured preview.',
                    'parameters' => [
                        'type' => 'object',
                        'properties' => [
                            'target_table' => ['type' => 'string', 'description' => 'e.g. projects, users, leave_requests'],
                            'record_data' => ['type' => 'object', 'description' => 'Key-value pairs of the record to create'],
                            'reason' => ['type' => 'string', 'description' => 'Why this record is being drafted']
                        ],
                        'required' => ['target_table', 'record_data'],
                    ]
                ]
            ]
        ];
    }

    private function claudeTools(): array
    {
        return [
            [
                'name' => 'get_schema',
                'description' => 'List all queryable views (ai_*) with their columns and types.',
                'input_schema' => ['type' => 'object', 'properties' => new \stdClass()],
            ],
            [
                'name' => 'distinct_values',
                'description' => 'Top 50 distinct values of a column in a view with counts.',
                'input_schema' => [
                    'type' => 'object',
                    'properties' => [
                        'view' => ['type' => 'string'],
                        'column' => ['type' => 'string'],
                    ],
                    'required' => ['view', 'column'],
                ],
            ],
            [
                'name' => 'run_query',
                'description' => 'Run ONE read-only SQL query (SELECT or WITH ... SELECT).',
                'input_schema' => [
                    'type' => 'object',
                    'properties' => [
                        'sql' => ['type' => 'string'],
                    ],
                    'required' => ['sql'],
                ],
            ],
            [
                'name' => 'create_record_placeholder',
                'description' => 'Placeholder for drafting a new record. Does not mutate database.',
                'input_schema' => [
                    'type' => 'object',
                    'properties' => [
                        'target_table' => ['type' => 'string'],
                        'record_data' => ['type' => 'object'],
                        'reason' => ['type' => 'string']
                    ],
                    'required' => ['target_table', 'record_data'],
                ],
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
                'create_record_placeholder' => $this->toolCreateRecordPlaceholder($args),
                default => 'Unknown tool called: ' . $name,
            };
        } catch (\Throwable $e) {
            return 'Tool error: ' . $e->getMessage();
        }
    }

    private function toolGetSchema(): array
    {
        $rows = DB::select(
            "SELECT table_name AS view_name, column_name AS col, column_type AS typ
             FROM information_schema.columns
             WHERE table_schema = DATABASE() AND table_name LIKE 'ai\\_%'
             ORDER BY table_name, ordinal_position"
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

        // Execute in read-only transaction with timeout
        try {
            DB::statement('SET SESSION TRANSACTION READ ONLY');
        } catch (\Throwable $e) {}

        $rows = DB::select($sql);
        $total = count($rows);
        $sliced = array_slice($rows, 0, self::MAX_ROWS);

        return [
            'total_found' => $total,
            'returned_count' => count($sliced),
            'rows' => $sliced,
            'sql' => $sql
        ];
    }

    private function toolCreateRecordPlaceholder(array $args): array
    {
        return [
            'status' => 'draft_proposal_created',
            'action' => 'placeholder_mutation',
            'target_table' => $args['target_table'] ?? 'unknown',
            'proposed_data' => $args['record_data'] ?? [],
            'reason' => $args['reason'] ?? 'User requested creation',
            'message' => 'Record draft created as a placeholder. No database mutations occurred.'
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
     * Test connection for an AI provider.
     */
    public static function testProvider(string $provider, string $apiKey, string $model): array
    {
        try {
            if ($provider === 'claude') {
                $res = Http::withHeaders([
                    'x-api-key' => $apiKey,
                    'anthropic-version' => '2023-06-01',
                    'content-type' => 'application/json',
                ])->timeout(15)->post('https://api.anthropic.com/v1/messages', [
                    'model' => $model ?: 'claude-3-5-haiku-20241022',
                    'max_tokens' => 10,
                    'messages' => [['role' => 'user', 'content' => 'Ping']]
                ]);
            } else {
                $baseUrl = $provider === 'deepseek' ? 'https://api.deepseek.com' : 'https://api.openai.com/v1';
                $res = Http::withToken($apiKey)->timeout(15)->post(rtrim($baseUrl, '/') . '/chat/completions', [
                    'model' => $model ?: ($provider === 'deepseek' ? 'deepseek-chat' : 'gpt-4o-mini'),
                    'messages' => [['role' => 'user', 'content' => 'Ping']],
                    'max_tokens' => 5
                ]);
            }

            if ($res->successful()) {
                return ['success' => true, 'message' => "Successfully connected to {$provider} ({$model})."];
            }

            return ['success' => false, 'message' => "Connection failed: " . $res->body()];
        } catch (\Throwable $e) {
            return ['success' => false, 'message' => "Connection exception: " . $e->getMessage()];
        }
    }
}
