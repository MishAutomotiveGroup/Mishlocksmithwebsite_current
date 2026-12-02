ALTER TABLE `key_records` ADD `key_blank_stock_item_id` text;--> statement-breakpoint
ALTER TABLE `key_records` ADD `lishi_stock_item_id` text;--> statement-breakpoint
ALTER TABLE `key_records` ADD `universal_stock_item_id` text;--> statement-breakpoint
ALTER TABLE `key_records` ADD `aftermarket_stock_item_id` text;--> statement-breakpoint
ALTER TABLE `key_records` ADD `genuine_oem_stock_item_id` text;--> statement-breakpoint
ALTER TABLE `stock_items` ADD `lead_time` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `stock_items` ADD `delivery_arrival_time` text DEFAULT '' NOT NULL;