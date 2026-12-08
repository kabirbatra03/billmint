CREATE TABLE `shop_payment_profiles` (
	`owner_id` text PRIMARY KEY NOT NULL,
	`upi_id` text NOT NULL,
	FOREIGN KEY (`owner_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
