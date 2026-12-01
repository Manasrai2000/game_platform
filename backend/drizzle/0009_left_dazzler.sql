CREATE TABLE `activity_language_links` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`activity_id` bigint unsigned NOT NULL,
	`language_code` varchar(32) NOT NULL,
	`language_name` varchar(80) NOT NULL,
	`demo_url` varchar(1000),
	`full_url` varchar(1000),
	`is_default` boolean NOT NULL DEFAULT false,
	`is_active` boolean NOT NULL DEFAULT true,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
	CONSTRAINT `activity_language_links_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_activity_lang_code` UNIQUE(`activity_id`,`language_code`)
);
--> statement-breakpoint
ALTER TABLE `class_activities` MODIFY COLUMN `storage_path` varchar(255);--> statement-breakpoint
ALTER TABLE `class_activities` MODIFY COLUMN `entry_file` varchar(255) DEFAULT 'index.html';--> statement-breakpoint
ALTER TABLE `student_journey_progress` ADD `preferred_language` varchar(32);--> statement-breakpoint
ALTER TABLE `activity_language_links` ADD CONSTRAINT `activity_language_links_activity_id_class_activities_id_fk` FOREIGN KEY (`activity_id`) REFERENCES `class_activities`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `idx_activity_lang_activity` ON `activity_language_links` (`activity_id`,`is_active`);