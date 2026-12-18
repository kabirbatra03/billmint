CREATE TABLE `shops` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_user_id` text NOT NULL,
	`name` text NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`owner_user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `shops_owner_user_id_idx` ON `shops` (`owner_user_id`);--> statement-breakpoint
CREATE TABLE `shop_members` (
	`id` text PRIMARY KEY NOT NULL,
	`shop_id` text NOT NULL,
	`user_id` text NOT NULL,
	`role` text NOT NULL,
	`can_bill` integer DEFAULT false NOT NULL,
	`can_inventory` integer DEFAULT false NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`shop_id`) REFERENCES `shops`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `shop_members_user_id_idx` ON `shop_members` (`user_id`);--> statement-breakpoint
CREATE INDEX `shop_members_shop_status_idx` ON `shop_members` (`shop_id`,`status`);--> statement-breakpoint
CREATE TABLE `shop_invites` (
	`id` text PRIMARY KEY NOT NULL,
	`shop_id` text NOT NULL,
	`code` text NOT NULL,
	`can_bill` integer DEFAULT true NOT NULL,
	`can_inventory` integer DEFAULT false NOT NULL,
	`created_by_user_id` text NOT NULL,
	`expires_at` integer NOT NULL,
	`used_by_user_id` text,
	`used_at` integer,
	`revoked_at` integer,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`shop_id`) REFERENCES `shops`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`created_by_user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`used_by_user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `shop_invites_active_code_idx` ON `shop_invites` (`code`) WHERE "shop_invites"."used_at" IS NULL AND "shop_invites"."revoked_at" IS NULL;--> statement-breakpoint
CREATE INDEX `shop_invites_shop_idx` ON `shop_invites` (`shop_id`);--> statement-breakpoint
CREATE TABLE `shop_join_attempts` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`attempted_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `shop_join_attempts_user_time_idx` ON `shop_join_attempts` (`user_id`,`attempted_at`);--> statement-breakpoint
INSERT OR IGNORE INTO `shops` (`id`, `owner_user_id`, `name`)
SELECT `id`, `id`, `name` FROM `user`;--> statement-breakpoint
INSERT OR IGNORE INTO `shop_members` (`id`, `shop_id`, `user_id`, `role`, `can_bill`, `can_inventory`, `status`)
SELECT 'owner_' || `id`, `id`, `id`, 'owner', 1, 1, 'active' FROM `user`;
