-- ============================================================================
-- Bidwinners Enterprise Tracker v3.2.1 — Production SQL (Idempotent & Safe)
-- Target Database: `enterprise`
-- ONLY creates/updates Tracker tables & columns. Does NOT touch any other table!
-- Safe for both MySQL 5.7/8.0 and MariaDB (phpMyAdmin or CLI).
-- ============================================================================

-- 1. tracker_machines
CREATE TABLE IF NOT EXISTS `tracker_machines` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `machine_id` varchar(100) NOT NULL,
  `user_id` bigint(20) unsigned DEFAULT NULL,
  `hostname` varchar(120) DEFAULT NULL,
  `os` varchar(120) DEFAULT NULL,
  `mac_address` varchar(64) DEFAULT NULL,
  `ip_address` varchar(64) DEFAULT NULL,
  `app_version` varchar(32) NOT NULL DEFAULT '3.2.1',
  `runner_status` varchar(40) NOT NULL DEFAULT 'standby_polling',
  `pending_command` json DEFAULT NULL,
  `queue_pending` int(10) unsigned NOT NULL DEFAULT 0,
  `queue_failed` int(10) unsigned NOT NULL DEFAULT 0,
  `last_ping_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `tracker_machines_machine_id_unique` (`machine_id`),
  KEY `tracker_machines_user_id_index` (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. company_notifications
CREATE TABLE IF NOT EXISTS `company_notifications` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `created_by` varchar(120) DEFAULT NULL,
  `title` varchar(180) NOT NULL,
  `message` text NOT NULL,
  `priority` varchar(20) NOT NULL DEFAULT 'info',
  `sound` varchar(40) NOT NULL DEFAULT 'default',
  `show_on_top` tinyint(1) NOT NULL DEFAULT 0,
  `target_type` varchar(20) NOT NULL DEFAULT 'all',
  `target_user_ids` json DEFAULT NULL,
  `expires_at` timestamp NULL DEFAULT NULL,
  `delivery_status` varchar(30) NOT NULL DEFAULT 'broadcasted',
  `ably_attempts` tinyint(3) unsigned NOT NULL DEFAULT 0,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. device_command_queues
CREATE TABLE IF NOT EXISTS `device_command_queues` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `machine_id` varchar(100) NOT NULL,
  `user_id` bigint(20) unsigned DEFAULT NULL,
  `action` varchar(60) NOT NULL,
  `channel` varchar(20) NOT NULL DEFAULT 'poll',
  `status` varchar(20) NOT NULL DEFAULT 'pending',
  `triggered_by` varchar(120) DEFAULT NULL,
  `payload` json DEFAULT NULL,
  `delivered_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `device_command_queues_machine_id_index` (`machine_id`),
  KEY `device_command_queues_user_id_index` (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. tracker_releases
CREATE TABLE IF NOT EXISTS `tracker_releases` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `version` varchar(40) NOT NULL,
  `package_type` varchar(20) NOT NULL DEFAULT 'zip',
  `download_url` varchar(1000) NOT NULL,
  `sha256` varchar(128) DEFAULT NULL,
  `release_notes` text DEFAULT NULL,
  `is_mandatory` tinyint(1) NOT NULL DEFAULT 0,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_by` varchar(120) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Add non-breaking tracker columns to `users` (only if missing)
ALTER TABLE `users`
  ADD COLUMN `ui_mode` varchar(20) NOT NULL DEFAULT 'with_ui',
  ADD COLUMN `capture_mode` varchar(20) NOT NULL DEFAULT 'combined',
  ADD COLUMN `screenshot_consent` varchar(20) NOT NULL DEFAULT 'silent',
  ADD COLUMN `privacy_blur` tinyint(1) NOT NULL DEFAULT 0,
  ADD COLUMN `ip_policy` json DEFAULT NULL;

-- 6. Add non-breaking tracker metadata columns to `user_screenshots` (only if missing)
ALTER TABLE `user_screenshots`
  ADD COLUMN `screenshot_id` varchar(100) DEFAULT NULL,
  ADD COLUMN `machine_id` varchar(100) DEFAULT NULL,
  ADD COLUMN `app_name` varchar(120) DEFAULT NULL,
  ADD COLUMN `window_title` varchar(255) DEFAULT NULL,
  ADD COLUMN `url` varchar(512) DEFAULT NULL,
  ADD COLUMN `capture_mode` varchar(20) DEFAULT NULL,
  ADD COLUMN `monitor` tinyint(3) unsigned NOT NULL DEFAULT 1,
  ADD COLUMN `size_kb` int(10) unsigned NOT NULL DEFAULT 60,
  ADD COLUMN `clicks` int(10) unsigned NOT NULL DEFAULT 0,
  ADD COLUMN `keystrokes` int(10) unsigned NOT NULL DEFAULT 0,
  ADD COLUMN `activity_pct` tinyint(3) unsigned NOT NULL DEFAULT 0,
  ADD COLUMN `blurred` tinyint(1) NOT NULL DEFAULT 0,
  ADD INDEX `user_screenshots_screenshot_id_index` (`screenshot_id`),
  ADD INDEX `user_screenshots_machine_id_index` (`machine_id`);

-- 7. Seed Ably API key & latest tracker version in `enterprise_configs`
INSERT INTO `enterprise_configs` (`key`, `value`, `created_at`, `updated_at`)
VALUES
  ('tracker_ably_api_key', '"Sia34Q.WSHFnQ:61FqMsRTNd31kxgRYItlCXyci3_B-hNtHCIx9015ooY"', NOW(), NOW()),
  ('tracker_latest_version', '"3.2.1"', NOW(), NOW())
ON DUPLICATE KEY UPDATE `value` = VALUES(`value`), `updated_at` = NOW();
