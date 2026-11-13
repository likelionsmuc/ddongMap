ALTER TABLE `users` ADD `suspended_at` datetime(6);--> statement-breakpoint
ALTER TABLE `users` ADD `suspend_reason` varchar(200);