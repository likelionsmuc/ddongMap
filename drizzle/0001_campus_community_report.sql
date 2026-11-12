CREATE TABLE `buildings` (
	`id` bigint AUTO_INCREMENT NOT NULL,
	`name` varchar(50) NOT NULL,
	`latitude` decimal(10,7) NOT NULL,
	`longitude` decimal(10,7) NOT NULL,
	`floors` json NOT NULL,
	`created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
	`updated_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
	CONSTRAINT `buildings_id_pk` PRIMARY KEY(`id`),
	CONSTRAINT `uk_buildings_name` UNIQUE(`name`)
);
--> statement-breakpoint
CREATE TABLE `comments` (
	`id` bigint AUTO_INCREMENT NOT NULL,
	`post_id` bigint NOT NULL,
	`user_id` bigint NOT NULL,
	`content` varchar(300) NOT NULL,
	`like_count` int NOT NULL DEFAULT 0,
	`is_blinded` boolean NOT NULL DEFAULT false,
	`created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
	`deleted_at` datetime(6),
	CONSTRAINT `comments_id_pk` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `content_flags` (
	`user_id` bigint NOT NULL,
	`target_type` varchar(10) NOT NULL,
	`target_id` bigint NOT NULL,
	`reason` varchar(20) NOT NULL,
	`created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
	CONSTRAINT `content_flags_user_id_target_type_target_id_pk` PRIMARY KEY(`user_id`,`target_type`,`target_id`)
);
--> statement-breakpoint
CREATE TABLE `likes` (
	`user_id` bigint NOT NULL,
	`target_type` varchar(10) NOT NULL,
	`target_id` bigint NOT NULL,
	`created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
	CONSTRAINT `likes_user_id_target_type_target_id_pk` PRIMARY KEY(`user_id`,`target_type`,`target_id`)
);
--> statement-breakpoint
CREATE TABLE `post_anon_names` (
	`post_id` bigint NOT NULL,
	`user_id` bigint NOT NULL,
	`anon_no` smallint NOT NULL,
	CONSTRAINT `post_anon_names_post_id_user_id_pk` PRIMARY KEY(`post_id`,`user_id`),
	CONSTRAINT `uk_post_anon_names_no` UNIQUE(`post_id`,`anon_no`)
);
--> statement-breakpoint
CREATE TABLE `posts` (
	`id` bigint AUTO_INCREMENT NOT NULL,
	`building_id` bigint NOT NULL,
	`floor` varchar(5) NOT NULL,
	`gender` varchar(10) NOT NULL,
	`user_id` bigint NOT NULL,
	`content` varchar(500) NOT NULL,
	`like_count` int NOT NULL DEFAULT 0,
	`comment_count` int NOT NULL DEFAULT 0,
	`is_blinded` boolean NOT NULL DEFAULT false,
	`created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
	`deleted_at` datetime(6),
	CONSTRAINT `posts_id_pk` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `report_participants` (
	`report_id` bigint NOT NULL,
	`user_id` bigint NOT NULL,
	`kind` varchar(20) NOT NULL,
	`created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
	CONSTRAINT `report_participants_report_id_user_id_kind_pk` PRIMARY KEY(`report_id`,`user_id`,`kind`)
);
--> statement-breakpoint
CREATE TABLE `reports` (
	`id` bigint AUTO_INCREMENT NOT NULL,
	`toilet_id` bigint NOT NULL,
	`type` varchar(20) NOT NULL,
	`content` varchar(200),
	`status` varchar(20) NOT NULL DEFAULT 'RECEIVED',
	`duplicate_count` int NOT NULL DEFAULT 1,
	`last_reported_at` datetime(6) NOT NULL,
	`resolved_at` datetime(6),
	`created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
	CONSTRAINT `reports_id_pk` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `supply_checks` (
	`id` bigint AUTO_INCREMENT NOT NULL,
	`toilet_id` bigint NOT NULL,
	`user_id` bigint NOT NULL,
	`created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
	CONSTRAINT `supply_checks_id_pk` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `toilets` ADD `building_id` bigint;--> statement-breakpoint
ALTER TABLE `toilets` ADD `floor` varchar(5);--> statement-breakpoint
ALTER TABLE `toilets` ADD `gender` varchar(20);--> statement-breakpoint
ALTER TABLE `toilets` ADD `location_note` varchar(100);--> statement-breakpoint
ALTER TABLE `toilets` ADD `stall_count` tinyint;--> statement-breakpoint
ALTER TABLE `toilets` ADD `is_single_room` boolean;--> statement-breakpoint
ALTER TABLE `toilets` ADD `partition_note` varchar(100);--> statement-breakpoint
ALTER TABLE `toilets` ADD `near_elevator` boolean;--> statement-breakpoint
ALTER TABLE `toilets` ADD `has_bidet` boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `toilets` ADD `bidet_working` boolean;--> statement-breakpoint
ALTER TABLE `toilets` ADD `bidet_checked_at` datetime(6);--> statement-breakpoint
ALTER TABLE `toilets` ADD `paper_status` varchar(20) DEFAULT 'UNKNOWN' NOT NULL;--> statement-breakpoint
ALTER TABLE `toilets` ADD `paper_checked_at` datetime(6);--> statement-breakpoint
ALTER TABLE `toilets` ADD `soap_status` varchar(20) DEFAULT 'UNKNOWN' NOT NULL;--> statement-breakpoint
ALTER TABLE `toilets` ADD `soap_checked_at` datetime(6);--> statement-breakpoint
ALTER TABLE `toilets` ADD `signal_level` varchar(10) DEFAULT 'GREEN' NOT NULL;--> statement-breakpoint
ALTER TABLE `toilets` ADD `signal_updated_at` datetime(6);--> statement-breakpoint
ALTER TABLE `toilets` ADD `reject_reason` varchar(200);--> statement-breakpoint
ALTER TABLE `users` ADD `gender` varchar(10);--> statement-breakpoint
ALTER TABLE `comments` ADD CONSTRAINT `fk_comments_post` FOREIGN KEY (`post_id`) REFERENCES `posts`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `comments` ADD CONSTRAINT `fk_comments_user` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `post_anon_names` ADD CONSTRAINT `fk_post_anon_names_post` FOREIGN KEY (`post_id`) REFERENCES `posts`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `posts` ADD CONSTRAINT `fk_posts_building` FOREIGN KEY (`building_id`) REFERENCES `buildings`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `posts` ADD CONSTRAINT `fk_posts_user` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `report_participants` ADD CONSTRAINT `fk_report_participants_report` FOREIGN KEY (`report_id`) REFERENCES `reports`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `report_participants` ADD CONSTRAINT `fk_report_participants_user` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `reports` ADD CONSTRAINT `fk_reports_toilet` FOREIGN KEY (`toilet_id`) REFERENCES `toilets`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `supply_checks` ADD CONSTRAINT `fk_supply_checks_toilet` FOREIGN KEY (`toilet_id`) REFERENCES `toilets`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `idx_comments_post` ON `comments` (`post_id`,`id`);--> statement-breakpoint
CREATE INDEX `idx_comments_user_created` ON `comments` (`user_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_content_flags_target` ON `content_flags` (`target_type`,`target_id`);--> statement-breakpoint
CREATE INDEX `idx_likes_target` ON `likes` (`target_type`,`target_id`);--> statement-breakpoint
CREATE INDEX `idx_posts_board` ON `posts` (`building_id`,`floor`,`gender`,`id`);--> statement-breakpoint
CREATE INDEX `idx_posts_user_created` ON `posts` (`user_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_report_participants_user` ON `report_participants` (`user_id`,`kind`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_reports_toilet_status` ON `reports` (`toilet_id`,`status`,`type`);--> statement-breakpoint
CREATE INDEX `idx_supply_checks_user` ON `supply_checks` (`user_id`,`toilet_id`,`created_at`);--> statement-breakpoint
ALTER TABLE `toilets` ADD CONSTRAINT `fk_toilets_building` FOREIGN KEY (`building_id`) REFERENCES `buildings`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `idx_toilets_building_floor` ON `toilets` (`building_id`,`floor`,`gender`);