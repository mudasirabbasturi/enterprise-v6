<?php

use Illuminate\Support\Facades\Route;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\EnterpriseAgentController;
use App\Http\Controllers\Api\TrackingController;
use App\Http\Controllers\GoogleDriveSettingController;

// Desktop Tracker v3 Health & Agent Endpoints (Single-Company Enterprise)
Route::get('/ping', [EnterpriseAgentController::class, 'ping']);
Route::prefix('agent')->group(function () {
    Route::post('/register-machine', [EnterpriseAgentController::class, 'registerMachine']);
    Route::post('/standby-ping', [EnterpriseAgentController::class, 'standbyPing']);
    Route::post('/login', [EnterpriseAgentController::class, 'login']);
    Route::get('/latest-release', [EnterpriseAgentController::class, 'latestRelease']);

    Route::middleware('auth:sanctum')->group(function () {
        Route::get('/config', [EnterpriseAgentController::class, 'config']);
        Route::get('/ably-token', [EnterpriseAgentController::class, 'ablyToken']);
        Route::get('/notifications', [EnterpriseAgentController::class, 'notifications']);
        Route::post('/screenshot', [EnterpriseAgentController::class, 'uploadScreenshot']);
        Route::post('/activity', [EnterpriseAgentController::class, 'syncActivity']);
        Route::post('/break', [EnterpriseAgentController::class, 'logBreak']);
    });
});

Route::post('/login', [AuthController::class, 'login']);
Route::post('/register', [AuthController::class, 'register']);

Route::post('/track/screenshot', [TrackingController::class, 'storeScreenshot']);
Route::get('/track/screenshots', [TrackingController::class, 'getScreenshots']);
Route::get('/track/screenshot/image/{driveFileId}', [TrackingController::class, 'serveDriveImage']);
Route::get('/track/users', [TrackingController::class, 'getAllUsers']);
Route::post('/track/check-in', [TrackingController::class, 'checkIn']);
Route::post('/track/check-out', [TrackingController::class, 'checkOut']);
Route::post('/track/screenshots/delete', [TrackingController::class, 'destroyScreenshots']);
Route::post('/track/screenshot/trigger', [TrackingController::class, 'triggerScreenshot']);
Route::get('/track/screenshot/pending/{user_id}', [TrackingController::class, 'checkPendingScreenshot']);
Route::get('/track/attendance/status/{user_id}', [TrackingController::class, 'getAttendanceStatus']);
Route::get('/track/active-status/{user_id}', [TrackingController::class, 'getActiveStatus']);
Route::get('/track/settings', [TrackingController::class, 'getTrackerSettings']);
Route::post('/track/settings/update', [TrackingController::class, 'updateTrackerSettings']);
Route::post('/track/toggle-permission', [TrackingController::class, 'toggleUserPermission']);
Route::post('/track/toggle-logout-restriction', [TrackingController::class, 'toggleLogoutRestriction']);
Route::post('/track/update-status', [TrackingController::class, 'updateStatus']);
Route::post('/track/activity', [TrackingController::class, 'storeActivity']);
Route::get('/track/activity/stats', [TrackingController::class, 'getActivityStats']);
Route::get('/track/screenshots/latest-all', [TrackingController::class, 'getLatestAllUsersScreenshots']);
Route::post('/track/ping', [TrackingController::class, 'pingTrackers']);

// Desktop AI Agent Auth & Job Queue API (Polled + Manual Fetch + Ably Live)
Route::prefix('ai-agent')->group(function () {
    Route::post('/login', [\App\Http\Controllers\AiAgentReleaseController::class, 'desktopLogin']);
    Route::middleware('auth:sanctum')->group(function () {
        Route::get('/me', [\App\Http\Controllers\AiAgentReleaseController::class, 'desktopMe']);
        Route::post('/logout', [\App\Http\Controllers\AiAgentReleaseController::class, 'desktopLogout']);
    });
    Route::get('/jobs', [\App\Http\Controllers\ProjectMultiAgentController::class, 'desktopJobs']);
    Route::post('/jobs/{jobId}/status', [\App\Http\Controllers\ProjectMultiAgentController::class, 'updateDesktopJob']);
    Route::post('/jobs/{jobId}/upload-csv', [\App\Http\Controllers\ProjectMultiAgentController::class, 'uploadDesktopJobCsv']);
});

// Google Drive Configuration APIs
Route::prefix('settings/google-drive')->group(function () {
    Route::get('', [GoogleDriveSettingController::class, 'getSettings']);
    Route::post('/update', [GoogleDriveSettingController::class, 'updateSettings']);
    Route::post('/test', [GoogleDriveSettingController::class, 'testConnection']);
    Route::post('/oauth-url', [GoogleDriveSettingController::class, 'getOAuthUrl']);
    Route::post('/disconnect-oauth', [GoogleDriveSettingController::class, 'disconnectOAuth']);
    Route::get('/oauth-callback', [GoogleDriveSettingController::class, 'oauthCallback']);
});
