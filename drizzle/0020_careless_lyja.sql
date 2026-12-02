ALTER TABLE `stock_items` ADD `battery_requirement` text DEFAULT 'unconfigured' NOT NULL;--> statement-breakpoint
ALTER TABLE `stock_items` ADD `battery_stock_item_id` text;