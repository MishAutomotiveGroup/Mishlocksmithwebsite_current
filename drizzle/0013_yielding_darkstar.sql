CREATE TABLE `shipping_methods` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`delivery_business_days` integer NOT NULL,
	`arrival_time` text NOT NULL,
	`active` integer DEFAULT true NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `shipping_methods_profile_unique` ON `shipping_methods` (`name`,`delivery_business_days`,`arrival_time`);--> statement-breakpoint
CREATE TABLE `stock_item_suppliers` (
	`id` text PRIMARY KEY NOT NULL,
	`stock_item_id` text NOT NULL,
	`supplier_id` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`stock_item_id`) REFERENCES `stock_items`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`supplier_id`) REFERENCES `suppliers`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `stock_item_supplier_unique` ON `stock_item_suppliers` (`stock_item_id`,`supplier_id`);--> statement-breakpoint
CREATE INDEX `stock_item_supplier_item_idx` ON `stock_item_suppliers` (`stock_item_id`);--> statement-breakpoint
CREATE TABLE `supplier_shipping_methods` (
	`id` text PRIMARY KEY NOT NULL,
	`supplier_id` text NOT NULL,
	`shipping_method_id` text NOT NULL,
	`cutoff_time` text NOT NULL,
	`active` integer DEFAULT true NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`supplier_id`) REFERENCES `suppliers`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`shipping_method_id`) REFERENCES `shipping_methods`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `supplier_shipping_method_unique` ON `supplier_shipping_methods` (`supplier_id`,`shipping_method_id`);--> statement-breakpoint
CREATE INDEX `supplier_shipping_method_supplier_idx` ON `supplier_shipping_methods` (`supplier_id`);--> statement-breakpoint
ALTER TABLE `suppliers` ADD `url` text DEFAULT '' NOT NULL;