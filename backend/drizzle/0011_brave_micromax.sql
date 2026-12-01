CREATE TABLE `languages` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`name` varchar(80) NOT NULL,
	`code` varchar(32) NOT NULL,
	`display_order` int NOT NULL DEFAULT 0,
	`is_active` boolean NOT NULL DEFAULT true,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
	CONSTRAINT `languages_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_languages_code` UNIQUE(`code`)
);
--> statement-breakpoint
ALTER TABLE `users` ADD `preferred_language` varchar(32) DEFAULT 'en' NOT NULL;--> statement-breakpoint
CREATE INDEX `idx_languages_order` ON `languages` (`display_order`);--> statement-breakpoint
CREATE INDEX `idx_languages_active` ON `languages` (`is_active`);