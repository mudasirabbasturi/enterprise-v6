<?php

namespace App\Http\Controllers;

use App\Models\EnterpriseConfig;
use App\Services\EnterpriseAiService;
use App\Services\PusherService;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;

class AiAssistantController extends Controller
{
    /**
     * Display the Standalone AI Assistant chat interface
     */
    public function index(Request $request)
    {
        $activeProvider = EnterpriseConfig::get('ai_active_provider', 'openai');
        $userId = auth()->id() ?? 1;

        $conversations = DB::table('ai_conversations as c')
            ->select('c.id', 'c.title', 'c.provider', 'c.model', 'c.updated_at')
            ->selectRaw('(SELECT COUNT(*) FROM ai_messages WHERE conversation_id = c.id) as message_count')
            ->selectRaw('(SELECT content FROM ai_messages WHERE conversation_id = c.id ORDER BY id DESC LIMIT 1) as last_message')
            ->where('c.user_id', $userId)
            ->orderByDesc('c.updated_at')
            ->limit(50)
            ->get();
        
        return Inertia::render('Pages/AiAssistant/Index', [
            'activeProvider' => $activeProvider,
            'models' => [
                'openai' => EnterpriseConfig::get('ai_openai_model', 'gpt-4o'),
                'deepseek' => EnterpriseConfig::get('ai_deepseek_model', 'deepseek-chat'),
                'claude' => EnterpriseConfig::get('ai_claude_model', 'claude-3-7-sonnet-20250219'),
            ],
            'initialConversations' => $conversations,
        ]);
    }

    /**
     * Process an AI query through the autonomous database agent loop
     */
    public function ask(Request $request, EnterpriseAiService $aiService)
    {
        $request->validate([
            'question' => 'required|string|max:2000',
            'history' => 'nullable|array',
            'conversation_id' => 'nullable|integer'
        ]);

        $userId = auth()->id() ?? 1;
        $question = trim($request->input('question'));
        $conversationId = (int)$request->input('conversation_id', 0);
        $activeProvider = EnterpriseConfig::get('ai_active_provider', 'openai');
        $activeModel = EnterpriseConfig::get("ai_{$activeProvider}_model", 'gpt-4o');

        // 1. Create conversation if new
        $isNewConversation = false;
        if ($conversationId <= 0) {
            $isNewConversation = true;
            $cleanTitle = trim(preg_replace('/\s+/', ' ', $question));
            $title = mb_substr($cleanTitle, 0, 42);
            if (mb_strlen($cleanTitle) > 42) {
                $title .= '...';
            }

            $conversationId = DB::table('ai_conversations')->insertGetId([
                'user_id' => $userId,
                'title' => $title,
                'provider' => $activeProvider,
                'model' => $activeModel,
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        } else {
            DB::table('ai_conversations')->where('id', $conversationId)->update([
                'updated_at' => now(),
            ]);
        }

        // 2. Save user message to database
        DB::table('ai_messages')->insert([
            'conversation_id' => $conversationId,
            'role' => 'user',
            'content' => $question,
            'model' => null,
            'created_at' => now(),
        ]);

        // 3. Build history if not supplied
        $history = $request->input('history', []);
        if (empty($history) && !$isNewConversation) {
            $pastMsgs = DB::table('ai_messages')
                ->where('conversation_id', $conversationId)
                ->orderByDesc('id')
                ->limit(10)
                ->get()
                ->reverse();
            foreach ($pastMsgs as $m) {
                if ($m->content !== $question) {
                    $history[] = ['role' => $m->role, 'content' => $m->content];
                }
            }
        }

        // 4. Run autonomous DB agent loop
        $result = $aiService->ask($question, $history);

        // 5. Save assistant reply & queries
        DB::table('ai_messages')->insert([
            'conversation_id' => $conversationId,
            'role' => 'assistant',
            'content' => $result['answer'] ?? '',
            'queries' => !empty($result['queries']) ? json_encode($result['queries']) : null,
            'model' => $activeModel,
            'created_at' => now(),
        ]);

        $conv = DB::table('ai_conversations')->where('id', $conversationId)->first();

        return response()->json([
            'answer' => $result['answer'] ?? '',
            'queries' => $result['queries'] ?? [],
            'conversation_id' => $conversationId,
            'conversation_title' => $conv ? $conv->title : 'Chat',
        ]);
    }

    /**
     * Get user's conversations list
     */
    public function getConversations()
    {
        $userId = auth()->id() ?? 1;

        $conversations = DB::table('ai_conversations as c')
            ->select('c.id', 'c.title', 'c.provider', 'c.model', 'c.updated_at')
            ->selectRaw('(SELECT COUNT(*) FROM ai_messages WHERE conversation_id = c.id) as message_count')
            ->selectRaw('(SELECT content FROM ai_messages WHERE conversation_id = c.id ORDER BY id DESC LIMIT 1) as last_message')
            ->where('c.user_id', $userId)
            ->orderByDesc('c.updated_at')
            ->limit(50)
            ->get();

        return response()->json([
            'success' => true,
            'data' => $conversations
        ]);
    }

    /**
     * Get all messages for a specific conversation
     */
    public function getMessages($id)
    {
        $userId = auth()->id() ?? 1;

        $conversation = DB::table('ai_conversations')
            ->where('id', $id)
            ->where('user_id', $userId)
            ->first();

        if (!$conversation) {
            return response()->json(['success' => false, 'message' => 'Conversation not found'], 404);
        }

        $messages = DB::table('ai_messages')
            ->where('conversation_id', $id)
            ->orderBy('id', 'asc')
            ->get()
            ->map(function ($msg) {
                return [
                    'id' => $msg->id,
                    'role' => $msg->role,
                    'content' => $msg->content,
                    'queries' => $msg->queries ? json_decode($msg->queries, true) : [],
                    'model' => $msg->model,
                    'created_at' => $msg->created_at,
                    'timestamp' => $msg->created_at ? date('h:i A', strtotime($msg->created_at)) : '',
                ];
            });

        return response()->json([
            'success' => true,
            'conversation' => $conversation,
            'data' => $messages
        ]);
    }

    /**
     * Delete a conversation
     */
    public function deleteConversation($id)
    {
        $userId = auth()->id() ?? 1;

        DB::table('ai_conversations')
            ->where('id', $id)
            ->where('user_id', $userId)
            ->delete();

        return response()->json([
            'success' => true,
            'message' => 'Conversation deleted successfully'
        ]);
    }

    /**
     * Clear all conversations for current user
     */
    public function clearAllConversations()
    {
        $userId = auth()->id() ?? 1;

        DB::table('ai_conversations')
            ->where('user_id', $userId)
            ->delete();

        return response()->json([
            'success' => true,
            'message' => 'All conversations cleared'
        ]);
    }

    /**
     * Display AI Models & Settings page (under Settings group)
     */
    public function settingsIndex()
    {
        return Inertia::render('Pages/Settings/AiModelsSettings', [
            'settings' => [
                'active_provider' => EnterpriseConfig::get('ai_active_provider', 'openai'),
                
                'openai_key' => EnterpriseConfig::get('ai_openai_key', ''),
                'openai_model' => EnterpriseConfig::get('ai_openai_model', 'gpt-4o'),
                'openai_base_url' => EnterpriseConfig::get('ai_openai_base_url', 'https://api.openai.com/v1'),

                'deepseek_key' => EnterpriseConfig::get('ai_deepseek_key', ''),
                'deepseek_model' => EnterpriseConfig::get('ai_deepseek_model', 'deepseek-chat'),
                'deepseek_base_url' => EnterpriseConfig::get('ai_deepseek_base_url', 'https://api.deepseek.com'),

                'claude_key' => EnterpriseConfig::get('ai_claude_key', ''),
                'claude_model' => EnterpriseConfig::get('ai_claude_model', 'claude-3-7-sonnet-20250219'),
            ]
        ]);
    }

    /**
     * Save AI Model Settings
     */
    public function updateSettings(Request $request)
    {
        $validated = $request->validate([
            'active_provider' => 'required|in:openai,deepseek,claude',
            
            'openai_key' => 'nullable|string',
            'openai_model' => 'nullable|string',
            'openai_base_url' => 'nullable|string',

            'deepseek_key' => 'nullable|string',
            'deepseek_model' => 'nullable|string',
            'deepseek_base_url' => 'nullable|string',

            'claude_key' => 'nullable|string',
            'claude_model' => 'nullable|string',
        ]);

        foreach ($validated as $k => $v) {
            EnterpriseConfig::set('ai_' . $k, (string)($v ?? ''));
        }

        return response()->json([
            'success' => true,
            'message' => 'AI Model configurations saved successfully.'
        ]);
    }

    /**
     * Test live connectivity with an AI Provider
     */
    public function testProvider(Request $request)
    {
        $request->validate([
            'provider' => 'required|in:openai,deepseek,claude',
            'api_key' => 'required|string',
            'model' => 'nullable|string'
        ]);

        $res = EnterpriseAiService::testProvider(
            $request->provider,
            $request->api_key,
            $request->model ?? ''
        );

        return response()->json($res);
    }
}
