<?php

namespace App\Services;

use App\Http\Controllers\Api\EnterpriseAgentController;
use App\Models\Project;
use App\Models\TrackerMachine;
use Carbon\Carbon;
use Illuminate\Support\Facades\Log;

class ProjectDueNotifier
{
    public const ALLOWED_STATUSES = [
        'Takeoff On Progress',
        'Pricing On Progress',
    ];

    public const SYNTHETIC_ID_OFFSET = 90000000;

    public static function notificationIdForProject(int $projectId): int
    {
        return self::SYNTHETIC_ID_OFFSET + $projectId;
    }

    public static function isProjectDueTodayAndActive(Project $project): bool
    {
        if (!in_array((string) $project->project_status, self::ALLOWED_STATUSES, true)) {
            return false;
        }
        if (empty($project->project_due_date)) {
            return false;
        }
        try {
            $due = Carbon::parse($project->project_due_date, config('app.timezone'))->toDateString();
            $today = Carbon::today(config('app.timezone'))->toDateString();
            return $due === $today;
        } catch (\Throwable $e) {
            return false;
        }
    }

    public static function buildPayload(Project $project): array
    {
        $title = (string) ($project->project_title ?: "Project #{$project->id}");
        $status = (string) $project->project_status;
        $dueStr = Carbon::parse($project->project_due_date)->format('M d, Y');

        return [
            'id' => self::notificationIdForProject((int) $project->id),
            'title' => "Due Today · {$status}",
            'message' => "{$title} is due today ({$dueStr}). Please prioritize and update status when ready.",
            'priority' => 'high',
            'sound' => 'default',
            'show_on_top' => true,
            'created_by' => 'Project Due Reminder',
            'created_at' => now()->toIso8601String(),
            'expires_at' => now()->endOfDay()->toIso8601String(),
        ];
    }

    /**
     * Returns tracker notification payloads for all due-today active projects joined by $userId.
     */
    public static function getDueTodayForUser(int $userId): array
    {
        $today = Carbon::today(config('app.timezone'))->toDateString();

        $projects = Project::whereIn('project_status', self::ALLOWED_STATUSES)
            ->whereDate('project_due_date', $today)
            ->whereHas('projectTeamMembers', function ($q) use ($userId) {
                $q->where('user_id', $userId);
            })
            ->orderByDesc('updated_at')
            ->get(['id', 'project_title', 'project_status', 'project_due_date']);

        return $projects->map(fn (Project $p) => self::buildPayload($p))->values()->all();
    }

    /**
     * Pushes a live 'notification-created' Ably event to joined users' tracker PCs if due today & active,
     * or pushes 'notification-deleted' to clear the reminder if status/due-date no longer qualifies.
     */
    public static function syncProjectNotification(Project $project, ?array $onlyUserIds = null): void
    {
        try {
            $project->loadMissing('projectTeamMembers');
            $userIds = $onlyUserIds !== null
                ? array_values(array_unique(array_map('intval', $onlyUserIds)))
                : $project->projectTeamMembers->pluck('user_id')->map(fn ($id) => (int) $id)->unique()->values()->all();

            if (empty($userIds)) {
                return;
            }

            $machineIds = TrackerMachine::whereIn('user_id', $userIds)
                ->pluck('machine_id')
                ->filter()
                ->unique()
                ->values()
                ->all();

            if (empty($machineIds)) {
                return;
            }

            $ably = app(AblyService::class);
            $prefix = EnterpriseAgentController::CHANNEL_PREFIX;

            if (self::isProjectDueTodayAndActive($project)) {
                $payload = self::buildPayload($project);
                foreach ($machineIds as $mid) {
                    $ably->publish("{$prefix}:device:{$mid}", 'notification-created', $payload);
                }
            } else {
                $delPayload = ['id' => self::notificationIdForProject((int) $project->id)];
                foreach ($machineIds as $mid) {
                    $ably->publish("{$prefix}:device:{$mid}", 'notification-deleted', $delPayload);
                }
            }
        } catch (\Throwable $e) {
            Log::warning('[ProjectDueNotifier] Failed syncing due-today tracker notification: ' . $e->getMessage());
        }
    }
}
