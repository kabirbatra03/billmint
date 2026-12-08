CREATE TABLE `udhaar_repayments` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`customer_id` text NOT NULL,
	`amount` real NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `udhaar_repayments_owner_customer_idx` ON `udhaar_repayments` (`owner_id`,`customer_id`);--> statement-breakpoint
ALTER TABLE `invoices` ADD `paid_amount` real DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `invoices` ADD `balance_due` real DEFAULT 0 NOT NULL;--> statement-breakpoint
UPDATE `invoices` SET `paid_amount` = `total`;--> statement-breakpoint
CREATE INDEX `invoices_udhaar_idx` ON `invoices` (`owner_id`,`customer_id`) WHERE "invoices"."balance_due" > 0;