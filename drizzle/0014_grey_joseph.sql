CREATE TABLE `key_record_pin_supplier_requirements` (
	`id` text PRIMARY KEY NOT NULL,
	`key_record_id` text NOT NULL,
	`service_type` text NOT NULL,
	`group_key` text NOT NULL,
	`supplier_id` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`key_record_id`) REFERENCES `key_records`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`supplier_id`) REFERENCES `suppliers`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `key_record_pin_supplier_requirement_unique` ON `key_record_pin_supplier_requirements` (`key_record_id`,`service_type`,`group_key`,`supplier_id`);--> statement-breakpoint
CREATE INDEX `key_record_pin_supplier_requirement_record_idx` ON `key_record_pin_supplier_requirements` (`key_record_id`);--> statement-breakpoint
CREATE TABLE `key_record_universal_options` (
	`id` text PRIMARY KEY NOT NULL,
	`key_record_id` text NOT NULL,
	`stock_item_id` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`key_record_id`) REFERENCES `key_records`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`stock_item_id`) REFERENCES `stock_items`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `key_record_universal_option_unique` ON `key_record_universal_options` (`key_record_id`,`stock_item_id`);--> statement-breakpoint
CREATE INDEX `key_record_universal_option_record_idx` ON `key_record_universal_options` (`key_record_id`);--> statement-breakpoint
ALTER TABLE `key_record_equipment_configs` ADD `pin_required` integer DEFAULT false NOT NULL;