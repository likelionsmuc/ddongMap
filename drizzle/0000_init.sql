CREATE TABLE `bookmarks` (
	`user_id` bigint NOT NULL,
	`toilet_id` bigint NOT NULL,
	`created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
	CONSTRAINT `bookmarks_user_id_toilet_id_pk` PRIMARY KEY(`user_id`,`toilet_id`)
);
--> statement-breakpoint
CREATE TABLE `review_images` (
	`id` bigint AUTO_INCREMENT NOT NULL,
	`review_id` bigint NOT NULL,
	`url` varchar(500) NOT NULL,
	`sort_order` tinyint NOT NULL DEFAULT 0,
	`created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
	CONSTRAINT `review_images_id_pk` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `review_tags` (
	`review_id` bigint NOT NULL,
	`tag` varchar(30) NOT NULL,
	CONSTRAINT `review_tags_review_id_tag_pk` PRIMARY KEY(`review_id`,`tag`)
);
--> statement-breakpoint
CREATE TABLE `reviews` (
	`id` bigint AUTO_INCREMENT NOT NULL,
	`toilet_id` bigint NOT NULL,
	`user_id` bigint NOT NULL,
	`rating` tinyint NOT NULL,
	`content` varchar(1000),
	`created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
	`updated_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
	CONSTRAINT `reviews_id_pk` PRIMARY KEY(`id`),
	CONSTRAINT `uk_reviews_toilet_user` UNIQUE(`toilet_id`,`user_id`),
	CONSTRAINT `chk_reviews_rating` CHECK(`reviews`.`rating` BETWEEN 1 AND 5)
);
--> statement-breakpoint
CREATE TABLE `toilets` (
	`id` bigint AUTO_INCREMENT NOT NULL,
	`name` varchar(100) NOT NULL,
	`category` varchar(20),
	`road_address` varchar(255),
	`lot_address` varchar(255),
	`latitude` decimal(10,7) NOT NULL,
	`longitude` decimal(10,7) NOT NULL,
	`open_hours` varchar(100),
	`is_unisex` boolean,
	`has_disabled_stall` boolean,
	`has_diaper_table` boolean,
	`has_emergency_bell` boolean,
	`has_cctv` boolean,
	`manage_agency` varchar(100),
	`phone` varchar(30),
	`source` varchar(20) NOT NULL,
	`external_id` varchar(50),
	`created_by` bigint,
	`status` varchar(20) NOT NULL DEFAULT 'ACTIVE',
	`rating_sum` int NOT NULL DEFAULT 0,
	`review_count` int NOT NULL DEFAULT 0,
	`created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
	`updated_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
	CONSTRAINT `toilets_id_pk` PRIMARY KEY(`id`),
	CONSTRAINT `uk_toilets_external` UNIQUE(`source`,`external_id`)
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` bigint AUTO_INCREMENT NOT NULL,
	`provider` varchar(20) NOT NULL,
	`provider_id` varchar(100) NOT NULL,
	`nickname` varchar(30) NOT NULL,
	`profile_image_url` varchar(500),
	`role` varchar(20) NOT NULL DEFAULT 'USER',
	`created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
	`updated_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
	`deleted_at` datetime(6),
	CONSTRAINT `users_id_pk` PRIMARY KEY(`id`),
	CONSTRAINT `uk_users_provider` UNIQUE(`provider`,`provider_id`)
);
--> statement-breakpoint
ALTER TABLE `bookmarks` ADD CONSTRAINT `fk_bookmarks_user` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `bookmarks` ADD CONSTRAINT `fk_bookmarks_toilet` FOREIGN KEY (`toilet_id`) REFERENCES `toilets`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `review_images` ADD CONSTRAINT `fk_review_images_review` FOREIGN KEY (`review_id`) REFERENCES `reviews`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `review_tags` ADD CONSTRAINT `fk_review_tags_review` FOREIGN KEY (`review_id`) REFERENCES `reviews`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `reviews` ADD CONSTRAINT `fk_reviews_toilet` FOREIGN KEY (`toilet_id`) REFERENCES `toilets`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `reviews` ADD CONSTRAINT `fk_reviews_user` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `toilets` ADD CONSTRAINT `fk_toilets_created_by` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `idx_bookmarks_toilet` ON `bookmarks` (`toilet_id`);--> statement-breakpoint
CREATE INDEX `idx_review_images_review` ON `review_images` (`review_id`,`sort_order`);--> statement-breakpoint
CREATE INDEX `idx_review_tags_tag` ON `review_tags` (`tag`);--> statement-breakpoint
CREATE INDEX `idx_reviews_toilet_created` ON `reviews` (`toilet_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_reviews_user` ON `reviews` (`user_id`);--> statement-breakpoint
CREATE INDEX `idx_toilets_lat_lng` ON `toilets` (`latitude`,`longitude`);--> statement-breakpoint
CREATE INDEX `idx_toilets_created_by` ON `toilets` (`created_by`);