<?php

namespace App\Services\MultiAgent;

use App\Models\EnterpriseConfig;
use Illuminate\Support\Facades\Http;

/**
 * Shared OpenAI JSON-calling helper for Phase 1 Multi-Agent services.
 */
class OpenAiJsonClient
{
    public static function chatJson(string $systemPrompt, string $userPrompt, int $timeout = 60): array
    {
        $apiKey = trim((string) EnterpriseConfig::get('ai_openai_key', env('OPENAI_API_KEY', '')));
        $baseUrl = trim((string) EnterpriseConfig::get('ai_openai_base_url', 'https://api.openai.com/v1')) ?: 'https://api.openai.com/v1';
        $model = trim((string) EnterpriseConfig::get('ai_openai_model', 'gpt-4o')) ?: 'gpt-4o';

        if ($apiKey === '') {
            throw new \RuntimeException('No OpenAI API key configured. Please add your key in Settings -> AI Models.');
        }

        $isReasoning = preg_match('/^(o1|o3|o4)/i', $model) === 1;
        $payload = [
            'model' => $model,
            'messages' => [
                ['role' => 'system', 'content' => $systemPrompt],
                ['role' => 'user', 'content' => $userPrompt],
            ],
            'response_format' => ['type' => 'json_object'],
        ];
        if (!$isReasoning) {
            $payload['temperature'] = 0.15;
        }

        $client = Http::withToken($apiKey)->timeout($timeout);
        if (app()->environment('local')) {
            $client = $client->withoutVerifying();
        }

        $response = $client->post(rtrim($baseUrl, '/') . '/chat/completions', $payload);
        if (!$response->successful()) {
            $err = $response->json('error.message') ?? $response->body();
            throw new \RuntimeException("OpenAI API Error: {$err}");
        }

        $content = (string) ($response->json('choices.0.message.content') ?? '');
        $decoded = json_decode($content, true);
        if (!is_array($decoded)) {
            throw new \RuntimeException('Agent returned invalid JSON output.');
        }

        return [
            'model' => $model,
            'data' => $decoded,
        ];
    }

    public static function cleanHtml(?string $html): string
    {
        if (!$html) {
            return '';
        }
        return trim(preg_replace('/\s+/', ' ', strip_tags(html_entity_decode($html, ENT_QUOTES | ENT_HTML5, 'UTF-8'))));
    }
}
