CREATE TABLE `sales_agents` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`user_id` bigint unsigned,
	`full_name` varchar(150) NOT NULL,
	`email` varchar(255),
	`phone` varchar(20) NOT NULL DEFAULT '',
	`territory` varchar(120) NOT NULL DEFAULT '',
	`fixed_commission_inr` int NOT NULL DEFAULT 20,
	`portal_access_enabled` boolean NOT NULL DEFAULT false,
	`can_view_student_details` boolean NOT NULL DEFAULT false,
	`association_status` enum('ACTIVE','PAUSED','WITHDRAWN') NOT NULL DEFAULT 'ACTIVE',
	`withdrawn_at` datetime(3),
	`withdrawal_reason` varchar(500),
	`bank_account_holder` varchar(150),
	`bank_name` varchar(150),
	`bank_account_number` varchar(64),
	`bank_ifsc_code` varchar(20),
	`upi_id` varchar(100),
	`bank_updated_at` datetime(3),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
	CONSTRAINT `sales_agents_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_sales_agents_user` UNIQUE(`user_id`)
);
--> statement-breakpoint
CREATE TABLE `sales_commissions` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`sales_agent_id` bigint unsigned NOT NULL,
	`student_user_id` bigint unsigned NOT NULL,
	`order_id` bigint unsigned NOT NULL,
	`referral_code` varchar(32) NOT NULL,
	`commission_amount_inr` int NOT NULL,
	`status` enum('PENDING','PAID','CANCELLED') NOT NULL DEFAULT 'PENDING',
	`payout_id` bigint unsigned,
	`earned_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
	CONSTRAINT `sales_commissions_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_sales_comm_student` UNIQUE(`student_user_id`),
	CONSTRAINT `uq_sales_comm_order` UNIQUE(`order_id`)
);
--> statement-breakpoint
CREATE TABLE `sales_payouts` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`sales_agent_id` bigint unsigned NOT NULL,
	`amount_inr` int NOT NULL,
	`converted_students_count` int NOT NULL DEFAULT 0,
	`payment_method` enum('BANK_TRANSFER','UPI','CASH','OTHER') NOT NULL DEFAULT 'BANK_TRANSFER',
	`transaction_reference` varchar(120) NOT NULL,
	`bank_details_snapshot` text,
	`notes` varchar(500),
	`paid_by_admin_id` bigint unsigned,
	`paid_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `sales_payouts_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `users` MODIFY COLUMN `role` enum('STUDENT','ADMIN','SALES') NOT NULL DEFAULT 'STUDENT';--> statement-breakpoint
ALTER TABLE `promo_referral_codes` ADD `sales_agent_id` bigint unsigned;--> statement-breakpoint
ALTER TABLE `promo_referral_codes` ADD `coupon_category` enum('PROMO','SALES') DEFAULT 'PROMO' NOT NULL;--> statement-breakpoint
ALTER TABLE `sales_agents` ADD CONSTRAINT `sales_agents_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sales_commissions` ADD CONSTRAINT `sales_commissions_sales_agent_id_sales_agents_id_fk` FOREIGN KEY (`sales_agent_id`) REFERENCES `sales_agents`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sales_commissions` ADD CONSTRAINT `sales_commissions_student_user_id_users_id_fk` FOREIGN KEY (`student_user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sales_commissions` ADD CONSTRAINT `sales_commissions_order_id_orders_id_fk` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sales_commissions` ADD CONSTRAINT `sales_commissions_payout_id_sales_payouts_id_fk` FOREIGN KEY (`payout_id`) REFERENCES `sales_payouts`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sales_payouts` ADD CONSTRAINT `sales_payouts_sales_agent_id_sales_agents_id_fk` FOREIGN KEY (`sales_agent_id`) REFERENCES `sales_agents`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sales_payouts` ADD CONSTRAINT `sales_payouts_paid_by_admin_id_users_id_fk` FOREIGN KEY (`paid_by_admin_id`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `idx_sales_agents_status` ON `sales_agents` (`association_status`,`portal_access_enabled`);--> statement-breakpoint
CREATE INDEX `idx_sales_comm_agent_status` ON `sales_commissions` (`sales_agent_id`,`status`);--> statement-breakpoint
CREATE INDEX `idx_sales_payouts_agent_paid` ON `sales_payouts` (`sales_agent_id`,`paid_at`);--> statement-breakpoint
ALTER TABLE `promo_referral_codes` ADD CONSTRAINT `promo_referral_codes_sales_agent_id_sales_agents_id_fk` FOREIGN KEY (`sales_agent_id`) REFERENCES `sales_agents`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `idx_promo_sales_agent` ON `promo_referral_codes` (`sales_agent_id`,`coupon_category`);