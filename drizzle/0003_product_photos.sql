CREATE TABLE `product_photos` (
	`product_id` text PRIMARY KEY NOT NULL,
	`jpeg` text NOT NULL,
	`fingerprint` text NOT NULL,
	FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE cascade
);
