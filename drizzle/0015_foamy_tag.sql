CREATE TABLE `stock_item_vehicle_compatibilities` (
	`id` text PRIMARY KEY NOT NULL,
	`stock_item_id` text NOT NULL,
	`vehicle_generation_id` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`stock_item_id`) REFERENCES `stock_items`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `stock_item_vehicle_compatibility_unique` ON `stock_item_vehicle_compatibilities` (`stock_item_id`,`vehicle_generation_id`);--> statement-breakpoint
CREATE INDEX `stock_item_vehicle_compatibility_vehicle_idx` ON `stock_item_vehicle_compatibilities` (`vehicle_generation_id`);--> statement-breakpoint
CREATE INDEX `stock_item_vehicle_compatibility_item_idx` ON `stock_item_vehicle_compatibilities` (`stock_item_id`);
--> statement-breakpoint
INSERT OR IGNORE INTO `stock_item_vehicle_compatibilities` (`id`, `stock_item_id`, `vehicle_generation_id`, `created_at`, `updated_at`)
SELECT lower(hex(randomblob(16))), `aftermarket_stock_item_id`, `make` || '::' || `model` || '::' || `year_from` || '::' || COALESCE(`year_to`, 'present') || '::' || `generation`, `created_at`, `updated_at`
FROM `key_records`
WHERE `aftermarket_stock_item_id` IS NOT NULL AND `aftermarket_stock_item_id` != '';
