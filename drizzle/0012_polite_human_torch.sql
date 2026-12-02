CREATE TABLE `key_record_equipment_configs` (
	`id` text PRIMARY KEY NOT NULL,
	`key_record_id` text NOT NULL,
	`service_type` text NOT NULL,
	`access_method` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`key_record_id`) REFERENCES `key_records`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `key_record_equipment_config_unique` ON `key_record_equipment_configs` (`key_record_id`,`service_type`);--> statement-breakpoint
CREATE TABLE `key_record_equipment_requirements` (
	`id` text PRIMARY KEY NOT NULL,
	`key_record_id` text NOT NULL,
	`service_type` text NOT NULL,
	`phase` text NOT NULL,
	`group_key` text NOT NULL,
	`stock_item_id` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`key_record_id`) REFERENCES `key_records`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`stock_item_id`) REFERENCES `stock_items`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `key_record_equipment_requirement_unique` ON `key_record_equipment_requirements` (`key_record_id`,`service_type`,`phase`,`group_key`,`stock_item_id`);--> statement-breakpoint
CREATE INDEX `key_record_equipment_requirement_record_idx` ON `key_record_equipment_requirements` (`key_record_id`);