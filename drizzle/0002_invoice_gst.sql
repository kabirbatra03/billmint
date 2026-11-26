CREATE TABLE `shop_tax_profiles` (
	`owner_id` text PRIMARY KEY NOT NULL,
	`gstin` text NOT NULL,
	`state_code` text NOT NULL,
	FOREIGN KEY (`owner_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
ALTER TABLE `invoices` ADD `shop_gstin` text;--> statement-breakpoint
ALTER TABLE `invoices` ADD `shop_state_code` text;--> statement-breakpoint
ALTER TABLE `invoices` ADD `place_of_supply` text;