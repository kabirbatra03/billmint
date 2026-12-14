CREATE TABLE `marketplace_connections` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`marketplace` text NOT NULL,
	`mode` text DEFAULT 'csv' NOT NULL,
	`enabled` integer DEFAULT true NOT NULL,
	`seller_id` text,
	`marketplace_region_id` text,
	`api_endpoint` text,
	`credentials` text DEFAULT '{}',
	`last_synced_at` integer,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`owner_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `marketplace_connections_owner_marketplace_idx` ON `marketplace_connections` (`owner_id`,`marketplace`);--> statement-breakpoint
CREATE TABLE `marketplace_sku_mappings` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`marketplace` text NOT NULL,
	`product_variant_id` text NOT NULL,
	`external_sku` text NOT NULL,
	`external_product_id` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`owner_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`product_variant_id`) REFERENCES `product_variants`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `marketplace_sku_mappings_owner_mkt_variant_idx` ON `marketplace_sku_mappings` (`owner_id`,`marketplace`,`product_variant_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `marketplace_sku_mappings_owner_mkt_sku_idx` ON `marketplace_sku_mappings` (`owner_id`,`marketplace`,`external_sku`);--> statement-breakpoint
CREATE INDEX `marketplace_sku_mappings_variant_idx` ON `marketplace_sku_mappings` (`owner_id`,`product_variant_id`);--> statement-breakpoint
CREATE TABLE `marketplace_sync_jobs` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`marketplace` text NOT NULL,
	`product_variant_id` text NOT NULL,
	`external_sku` text NOT NULL,
	`external_product_id` text,
	`target_quantity` integer NOT NULL,
	`synced_quantity` integer,
	`status` text DEFAULT 'pending' NOT NULL,
	`trigger_source` text DEFAULT 'stock_edit' NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`last_error` text,
	`last_attempt_at` integer,
	`last_synced_at` integer,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`owner_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`product_variant_id`) REFERENCES `product_variants`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `marketplace_sync_jobs_owner_mkt_variant_idx` ON `marketplace_sync_jobs` (`owner_id`,`marketplace`,`product_variant_id`);--> statement-breakpoint
CREATE INDEX `marketplace_sync_jobs_owner_status_idx` ON `marketplace_sync_jobs` (`owner_id`,`status`);
