ALTER TABLE `bookings` ADD `vehicle_postcode` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `key_records` ADD `universal_delivery_arrival_time` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `key_records` ADD `aftermarket_delivery_arrival_time` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `key_records` ADD `genuine_oem_delivery_arrival_time` text DEFAULT '' NOT NULL;