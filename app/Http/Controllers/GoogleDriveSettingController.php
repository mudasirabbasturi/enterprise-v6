<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use App\Services\GoogleDriveService;
use Exception;

class GoogleDriveSettingController extends Controller
{
    /**
     * Display the Google Drive Configuration Inertia Page
     */
    public function index()
    {
        return inertia('Pages/Settings/GoogleDriveSettings');
    }

    /**
     * Get Google Drive configuration details
     */
    public function getSettings()
    {
        $row = (array) (DB::table('tracker_settings')->first() ?? []);
        $folderId = $row['google_drive_folder_id'] ?? env('GOOGLE_DRIVE_FOLDER_ID', '1FuuCUVEv-jNQfufj-8g4IkSO0RP6s1XX');

        $keyPath = env('GOOGLE_APPLICATION_CREDENTIALS') ?: storage_path('keys/google-service-account.json');
        $email = '';
        if (file_exists($keyPath)) {
            $json = json_decode(file_get_contents($keyPath), true);
            $email = $json['client_email'] ?? '';
        }

        return response()->json([
            'success' => true,
            'data' => [
                'folder_id' => $folderId,
                'auth_mode' => $row['google_auth_mode'] ?? 'service_account',
                'oauth_client_id' => $row['google_oauth_client_id'] ?? '',
                'has_oauth_client_secret' => !empty($row['google_oauth_client_secret']),
                'oauth_connected' => !empty($row['google_oauth_refresh_token']),
                'oauth_email' => $row['google_oauth_email'] ?? '',
                'service_account_email' => $email,
                'credentials_path' => $keyPath,
                'has_credentials' => file_exists($keyPath),
            ]
        ]);
    }

    /**
     * Test Google Drive connection with folder
     */
    public function testConnection(Request $request)
    {
        $folderId = trim((string) $request->input('folder_id', ''));
        $row = (array) (DB::table('tracker_settings')->first() ?? []);
        if (!$folderId) {
            $folderId = $row['google_drive_folder_id'] ?? '1FuuCUVEv-jNQfufj-8g4IkSO0RP6s1XX';
        }

        $authMode = $request->input('auth_mode') ?: ($row['google_auth_mode'] ?? 'service_account');

        try {
            $keyPath = env('GOOGLE_APPLICATION_CREDENTIALS') ?: storage_path('keys/google-service-account.json');
            $oauthConfig = null;
            if ($authMode === 'oauth2') {
                $oauthConfig = [
                    'auth_mode' => 'oauth2',
                    'client_id' => $row['google_oauth_client_id'] ?? '',
                    'client_secret' => $row['google_oauth_client_secret'] ?? '',
                    'refresh_token' => $row['google_oauth_refresh_token'] ?? '',
                ];
            }

            $service = new GoogleDriveService($keyPath, $folderId, $oauthConfig);
            $token = $service->getAccessToken();

            $ch = curl_init("https://www.googleapis.com/drive/v3/files/" . urlencode($folderId) . "?fields=id,name,capabilities,owners&supportsAllDrives=true");
            curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
            curl_setopt($ch, CURLOPT_HTTPHEADER, ['Authorization: Bearer ' . $token]);
            curl_setopt($ch, CURLOPT_TIMEOUT, 15);
            $res = curl_exec($ch);
            $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
            curl_close($ch);

            $data = json_decode($res, true);
            if ($httpCode !== 200 || empty($data['id'])) {
                return response()->json([
                    'success' => false,
                    'message' => 'Google Drive error (' . $httpCode . '): ' . ($data['error']['message'] ?? 'Could not read folder. Ensure your account has Editor access to this folder.')
                ], 400);
            }

            // Verify actual write/upload capability
            $testUpload = $service->uploadFile('enterprise-drive-test', 'enterprise_connection_test.txt', 'text/plain');
            if (!empty($testUpload['id'])) {
                $service->deleteFile($testUpload['id']);
            }

            return response()->json([
                'success' => true,
                'data' => [
                    'folder_id' => $data['id'],
                    'folder_name' => $data['name'] ?? 'ERP Screenshots',
                    'can_add_files' => !empty($data['capabilities']['canAddChildren']),
                    'auth_mode' => $authMode,
                ],
                'message' => 'Connected and verified file upload to Google Drive folder successfully!'
            ]);
        } catch (\Throwable $e) {
            return response()->json([
                'success' => false,
                'message' => 'Google Drive connection failed: ' . $e->getMessage()
            ], 400);
        }
    }

    /**
     * Update Google Drive settings
     */
    public function updateSettings(Request $request)
    {
        $folderId = trim((string) $request->input('folder_id', ''));
        if (!$folderId) {
            return response()->json(['success' => false, 'message' => 'Folder ID is required'], 400);
        }

        $authMode = $request->input('auth_mode', 'service_account');
        if (!in_array($authMode, ['service_account', 'oauth2'], true)) {
            $authMode = 'service_account';
        }

        $clientId = trim((string) $request->input('oauth_client_id', ''));
        $clientSecret = trim((string) $request->input('oauth_client_secret', ''));
        $refreshToken = trim((string) $request->input('oauth_refresh_token', ''));

        $existing = (array) (DB::table('tracker_settings')->first() ?? []);
        $finalSecret = $clientSecret !== '' ? $clientSecret : ($existing['google_oauth_client_secret'] ?? null);
        $finalRefresh = $refreshToken !== '' ? $refreshToken : ($existing['google_oauth_refresh_token'] ?? null);

        DB::table('tracker_settings')->updateOrInsert(
            ['id' => 1],
            [
                'google_drive_folder_id' => $folderId,
                'google_auth_mode' => $authMode,
                'google_oauth_client_id' => $clientId ?: ($existing['google_oauth_client_id'] ?? null),
                'google_oauth_client_secret' => $finalSecret,
                'google_oauth_refresh_token' => $finalRefresh,
                'updated_at' => now(),
            ]
        );

        return response()->json([
            'success' => true,
            'data' => ['folder_id' => $folderId, 'auth_mode' => $authMode],
            'message' => 'Google Drive configuration updated successfully.'
        ]);
    }

    /**
     * Generate Google OAuth 2.0 Authorization URL
     */
    public function getOAuthUrl(Request $request)
    {
        $redirectUri = trim((string) $request->input('redirect_uri', ''));
        $clientId = trim((string) $request->input('oauth_client_id', ''));
        $clientSecret = trim((string) $request->input('oauth_client_secret', ''));
        $folderId = trim((string) $request->input('folder_id', ''));

        $existing = (array) (DB::table('tracker_settings')->first() ?? []);
        if ($clientId === '') {
            $clientId = $existing['google_oauth_client_id'] ?? '';
        }
        if ($clientSecret === '') {
            $clientSecret = $existing['google_oauth_client_secret'] ?? '';
        }

        if (!$clientId || !$clientSecret) {
            return response()->json(['success' => false, 'message' => 'Please enter both OAuth Client ID and Client Secret first.'], 400);
        }
        if (!$redirectUri) {
            return response()->json(['success' => false, 'message' => 'Redirect URI is required.'], 400);
        }

        DB::table('tracker_settings')->updateOrInsert(
            ['id' => 1],
            [
                'google_drive_folder_id' => $folderId ?: ($existing['google_drive_folder_id'] ?? '1FuuCUVEv-jNQfufj-8g4IkSO0RP6s1XX'),
                'google_auth_mode' => 'oauth2',
                'google_oauth_client_id' => $clientId,
                'google_oauth_client_secret' => $clientSecret,
                'updated_at' => now(),
            ]
        );

        $secretKey = env('APP_KEY') ?: 'enterprise-gdrive-oauth-state';
        $payload = json_encode(['redirect_uri' => $redirectUri, 'ts' => time()]);
        $sig = hash_hmac('sha256', $payload, $secretKey);
        $state = rtrim(strtr(base64_encode(json_encode(['p' => $payload, 's' => $sig])), '+/', '-_'), '=');

        $params = http_build_query([
            'client_id' => $clientId,
            'redirect_uri' => $redirectUri,
            'response_type' => 'code',
            'scope' => 'https://www.googleapis.com/auth/drive https://www.googleapis.com/auth/userinfo.email',
            'access_type' => 'offline',
            'prompt' => 'consent',
            'state' => $state,
        ]);

        return response()->json([
            'success' => true,
            'data' => [
                'auth_url' => 'https://accounts.google.com/o/oauth2/v2/auth?' . $params
            ]
        ]);
    }

    /**
     * Public OAuth 2.0 Callback from Google
     */
    public function oauthCallback(Request $request)
    {
        $code = trim((string) $request->query('code', ''));
        $error = trim((string) $request->query('error', ''));
        $stateRaw = trim((string) $request->query('state', ''));

        $renderHtml = function (bool $ok, string $title, string $message, string $email = '') {
            $safeTitle = htmlspecialchars($title, ENT_QUOTES, 'UTF-8');
            $safeMsg = htmlspecialchars($message, ENT_QUOTES, 'UTF-8');
            $safeEmail = htmlspecialchars($email, ENT_QUOTES, 'UTF-8');
            $color = $ok ? '#059669' : '#dc2626';
            $bg = $ok ? '#ecfdf5' : '#fef2f2';
            $postMsg = $ok
                ? "if (window.opener) { window.opener.postMessage({ type: 'GOOGLE_DRIVE_OAUTH_SUCCESS', email: " . json_encode($email) . " }, '*'); }"
                : "if (window.opener) { window.opener.postMessage({ type: 'GOOGLE_DRIVE_OAUTH_ERROR', message: " . json_encode($message) . " }, '*'); }";
            
            return response("<!DOCTYPE html><html><head><title>{$safeTitle}</title><style>body{font-family:system-ui,-apple-system,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;background:#f8fafc}.card{background:#fff;border-radius:12px;padding:32px;max-width:440px;text-align:center;box-shadow:0 4px 20px rgba(0,0,0,.08);border:1px solid #e2e8f0}.badge{display:inline-block;padding:6px 14px;border-radius:999px;background:{$bg};color:{$color};font-weight:600;margin-bottom:12px}h2{margin:8px 0;color:#0f172a}p{color:#475569;line-height:1.5}</style></head><body><div class='card'><div class='badge'>{$safeTitle}</div><h2>" . ($ok ? "Google Drive Connected" : "Connection Failed") . "</h2><p>{$safeMsg}</p>" . ($safeEmail ? "<p><strong>Account:</strong> {$safeEmail}</p>" : "") . "<p style='font-size:13px;color:#94a3b8'>You can close this window now.</p></div><script>{$postMsg} setTimeout(function(){ window.close(); }, 1800);</script></body></html>")
                ->header('Content-Type', 'text/html; charset=utf-8');
        };

        if ($error) {
            return $renderHtml(false, 'Authorization Cancelled', 'Google returned an error: ' . $error);
        }

        if (!$code || !$stateRaw) {
            return $renderHtml(false, 'Missing Code', 'Authorization code or state parameter is missing.');
        }

        $decodedState = json_decode(base64_decode(strtr($stateRaw, '-_', '+/')), true);
        $secretKey = env('APP_KEY') ?: 'enterprise-gdrive-oauth-state';
        if (!$decodedState || empty($decodedState['p']) || empty($decodedState['s']) || !hash_equals(hash_hmac('sha256', $decodedState['p'], $secretKey), $decodedState['s'])) {
            return $renderHtml(false, 'Invalid State', 'Security state verification failed. Please try connecting again.');
        }

        $statePayload = json_decode($decodedState['p'], true);
        $redirectUri = $statePayload['redirect_uri'] ?? '';

        $row = (array) (DB::table('tracker_settings')->first() ?? []);
        $clientId = $row['google_oauth_client_id'] ?? '';
        $clientSecret = $row['google_oauth_client_secret'] ?? '';

        if (!$clientId || !$clientSecret || !$redirectUri) {
            return $renderHtml(false, 'Missing Configuration', 'OAuth Client ID or Secret is missing in ERP settings.');
        }

        $ch = curl_init('https://oauth2.googleapis.com/token');
        curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($ch, CURLOPT_POST, true);
        curl_setopt($ch, CURLOPT_POSTFIELDS, http_build_query([
            'code' => $code,
            'client_id' => $clientId,
            'client_secret' => $clientSecret,
            'redirect_uri' => $redirectUri,
            'grant_type' => 'authorization_code',
        ]));
        curl_setopt($ch, CURLOPT_HTTPHEADER, ['Content-Type: application/x-www-form-urlencoded']);
        curl_setopt($ch, CURLOPT_TIMEOUT, 15);
        $res = curl_exec($ch);
        $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);

        $tokenData = json_decode($res, true);
        if ($httpCode !== 200 || empty($tokenData['access_token'])) {
            $errMsg = $tokenData['error_description'] ?? $tokenData['error'] ?? $res;
            return $renderHtml(false, 'Token Exchange Failed', 'Google rejected token exchange: ' . $errMsg);
        }

        $grantedScopes = $tokenData['scope'] ?? '';
        if (strpos($grantedScopes, 'https://www.googleapis.com/auth/drive') === false) {
            return $renderHtml(false, 'Drive Permission Not Granted', 'You did not check the Google Drive permission box on the Google sign-in screen. Please click Reconnect Google and check "See, edit, create, and delete all of your Google Drive files".');
        }

        $refreshToken = $tokenData['refresh_token'] ?? '';
        if (!$refreshToken) {
            return $renderHtml(false, 'No Refresh Token', 'Google did not return a refresh token. Please revoke app access in your Google Account and try again.');
        }

        // Fetch user email
        $email = '';
        $uch = curl_init('https://www.googleapis.com/oauth2/v2/userinfo');
        curl_setopt($uch, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($uch, CURLOPT_HTTPHEADER, ['Authorization: Bearer ' . $tokenData['access_token']]);
        curl_setopt($uch, CURLOPT_TIMEOUT, 10);
        $uRes = curl_exec($uch);
        curl_close($uch);
        $uData = json_decode($uRes, true);
        if (!empty($uData['email'])) {
            $email = $uData['email'];
        }

        DB::table('tracker_settings')->updateOrInsert(
            ['id' => 1],
            [
                'google_auth_mode' => 'oauth2',
                'google_oauth_refresh_token' => $refreshToken,
                'google_oauth_email' => $email ?: null,
                'updated_at' => now(),
            ]
        );

        return $renderHtml(true, 'OAuth 2.0 Verified', 'Your Google Drive account is now connected and ready to store screenshots.', $email);
    }

    /**
     * Disconnect OAuth 2.0 account
     */
    public function disconnectOAuth()
    {
        DB::table('tracker_settings')->updateOrInsert(
            ['id' => 1],
            [
                'google_oauth_refresh_token' => null,
                'google_oauth_email' => null,
                'updated_at' => now(),
            ]
        );

        return response()->json([
            'success' => true,
            'message' => 'Google Drive OAuth account disconnected.'
        ]);
    }
}
