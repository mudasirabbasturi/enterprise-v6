<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        if (!Schema::hasTable('tracker_machines')) {
            Schema::create('tracker_machines', function (Blueprint $table) {
                $table->id();
                $table->string('machine_id', 100)->unique();
                $table->unsignedBigInteger('user_id')->nullable()->index();
                $table->string('hostname', 120)->nullable();
                $table->string('os', 120)->nullable();
                $table->string('mac_address', 64)->nullable();
                $table->string('ip_address', 64)->nullable();
                $table->string('app_version', 32)->default('3.2.1');
                $table->string('runner_status', 40)->default('standby_polling'); // active_socket | standby_polling
                $table->json('pending_command')->nullable();
                $table->unsignedInteger('queue_pending')->default(0);
                $table->unsignedInteger('queue_failed')->default(0);
                $table->timestamp('last_ping_at')->nullable();
                $table->timestamps();
            });
        }

        if (!Schema::hasTable('company_notifications')) {
            Schema::create('company_notifications', function (Blueprint $table) {
                $table->id();
                $table->string('created_by', 120)->nullable();
                $table->string('title', 180);
                $table->text('message');
                $table->string('priority', 20)->default('info'); // info | warning | urgent
                $table->string('sound', 40)->default('default');
                $table->boolean('show_on_top')->default(false);
                $table->string('target_type', 20)->default('all'); // all | users
                $table->json('target_user_ids')->nullable();
                $table->timestamp('expires_at')->nullable();
                $table->string('delivery_status', 30)->default('broadcasted'); // queued | broadcasted | fallback_queued
                $table->unsignedTinyInteger('ably_attempts')->default(0);
                $table->timestamps();
            });
        }

        if (!Schema::hasTable('device_command_queues')) {
            Schema::create('device_command_queues', function (Blueprint $table) {
                $table->id();
                $table->string('machine_id', 100)->index();
                $table->unsignedBigInteger('user_id')->nullable()->index();
                $table->string('action', 60); // remote_login | force_logout | capture_now | update_tracker | notification_sync
                $table->string('channel', 20)->default('poll'); // ably | poll
                $table->string('status', 20)->default('pending'); // pending | delivered | cancelled
                $table->string('triggered_by', 120)->nullable();
                $table->json('payload')->nullable();
                $table->timestamp('delivered_at')->nullable();
                $table->timestamps();
            });
        }

        if (!Schema::hasTable('tracker_releases')) {
            Schema::create('tracker_releases', function (Blueprint $table) {
                $table->id();
                $table->string('version', 40);
                $table->string('package_type', 20)->default('zip'); // zip | exe
                $table->string('download_url', 1000);
                $table->string('sha256', 128)->nullable();
                $table->text('release_notes')->nullable();
                $table->boolean('is_mandatory')->default(false);
                $table->boolean('is_active')->default(true);
                $table->string('created_by', 120)->nullable();
                $table->timestamps();
            });
        }

        Schema::table('users', function (Blueprint $table) {
            if (!Schema::hasColumn('users', 'ui_mode')) {
                $table->string('ui_mode', 20)->default('with_ui');
            }
            if (!Schema::hasColumn('users', 'capture_mode')) {
                $table->string('capture_mode', 20)->default('combined');
            }
            if (!Schema::hasColumn('users', 'screenshot_consent')) {
                $table->string('screenshot_consent', 20)->default('silent');
            }
            if (!Schema::hasColumn('users', 'privacy_blur')) {
                $table->boolean('privacy_blur')->default(false);
            }
            if (!Schema::hasColumn('users', 'ip_policy')) {
                $table->json('ip_policy')->nullable();
            }
        });

        if (Schema::hasTable('user_screenshots')) {
            Schema::table('user_screenshots', function (Blueprint $table) {
                if (!Schema::hasColumn('user_screenshots', 'screenshot_id')) {
                    $table->string('screenshot_id', 100)->nullable()->index();
                }
                if (!Schema::hasColumn('user_screenshots', 'machine_id')) {
                    $table->string('machine_id', 100)->nullable()->index();
                }
                if (!Schema::hasColumn('user_screenshots', 'app_name')) {
                    $table->string('app_name', 120)->nullable();
                }
                if (!Schema::hasColumn('user_screenshots', 'window_title')) {
                    $table->string('window_title', 255)->nullable();
                }
                if (!Schema::hasColumn('user_screenshots', 'url')) {
                    $table->string('url', 512)->nullable();
                }
                if (!Schema::hasColumn('user_screenshots', 'capture_mode')) {
                    $table->string('capture_mode', 20)->nullable();
                }
                if (!Schema::hasColumn('user_screenshots', 'monitor')) {
                    $table->unsignedTinyInteger('monitor')->default(1);
                }
                if (!Schema::hasColumn('user_screenshots', 'size_kb')) {
                    $table->unsignedInteger('size_kb')->default(60);
                }
                if (!Schema::hasColumn('user_screenshots', 'clicks')) {
                    $table->unsignedInteger('clicks')->default(0);
                }
                if (!Schema::hasColumn('user_screenshots', 'keystrokes')) {
                    $table->unsignedInteger('keystrokes')->default(0);
                }
                if (!Schema::hasColumn('user_screenshots', 'activity_pct')) {
                    $table->unsignedTinyInteger('activity_pct')->default(0);
                }
                if (!Schema::hasColumn('user_screenshots', 'blurred')) {
                    $table->boolean('blurred')->default(false);
                }
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('tracker_releases');
        Schema::dropIfExists('device_command_queues');
        Schema::dropIfExists('company_notifications');
        Schema::dropIfExists('tracker_machines');
    }
};
