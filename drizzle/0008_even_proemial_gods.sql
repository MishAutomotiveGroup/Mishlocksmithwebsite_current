CREATE TABLE `booking_stock_usage` (
	`id` text PRIMARY KEY NOT NULL,
	`booking_id` text NOT NULL,
	`stock_item_id` text,
	`item_name_snapshot` text NOT NULL,
	`category_snapshot` text NOT NULL,
	`planned_quantity` integer NOT NULL,
	`actual_quantity` integer,
	`deducted` integer DEFAULT true NOT NULL,
	`status` text DEFAULT 'planned' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`booking_id`) REFERENCES `bookings`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`stock_item_id`) REFERENCES `stock_items`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `booking_stock_usage_booking_idx` ON `booking_stock_usage` (`booking_id`);--> statement-breakpoint
CREATE INDEX `booking_stock_usage_status_idx` ON `booking_stock_usage` (`status`);--> statement-breakpoint
CREATE TABLE `key_record_stock_requirements` (
	`id` text PRIMARY KEY NOT NULL,
	`key_record_id` text NOT NULL,
	`stock_item_id` text NOT NULL,
	`quantity` integer DEFAULT 1 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`key_record_id`) REFERENCES `key_records`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`stock_item_id`) REFERENCES `stock_items`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `key_record_stock_requirement_unique` ON `key_record_stock_requirements` (`key_record_id`,`stock_item_id`);--> statement-breakpoint
CREATE INDEX `key_record_stock_requirement_record_idx` ON `key_record_stock_requirements` (`key_record_id`);--> statement-breakpoint
CREATE TABLE `stock_items` (
	`id` text PRIMARY KEY NOT NULL,
	`category` text NOT NULL,
	`name` text NOT NULL,
	`sku` text DEFAULT '' NOT NULL,
	`quantity_on_hand` integer DEFAULT 0 NOT NULL,
	`deduct_on_booking` integer DEFAULT true NOT NULL,
	`active` integer DEFAULT true NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `stock_items_category_name_unique` ON `stock_items` (`category`,`name`);--> statement-breakpoint
CREATE INDEX `stock_items_category_idx` ON `stock_items` (`category`);--> statement-breakpoint
CREATE TABLE `stock_movements` (
	`id` text PRIMARY KEY NOT NULL,
	`stock_item_id` text NOT NULL,
	`booking_id` text,
	`quantity_change` integer NOT NULL,
	`reason` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`stock_item_id`) REFERENCES `stock_items`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`booking_id`) REFERENCES `bookings`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `stock_movements_item_idx` ON `stock_movements` (`stock_item_id`);