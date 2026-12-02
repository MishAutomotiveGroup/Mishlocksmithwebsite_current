CREATE TABLE `booking_blocks` (
	`id` text PRIMARY KEY NOT NULL,
	`starts_at` text NOT NULL,
	`ends_at` text NOT NULL,
	`reason` text DEFAULT 'Unavailable' NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `booking_blocks_starts_at_idx` ON `booking_blocks` (`starts_at`);--> statement-breakpoint
CREATE TABLE `booking_hours` (
	`weekday` integer PRIMARY KEY NOT NULL,
	`enabled` integer DEFAULT true NOT NULL,
	`opens_at` text DEFAULT '10:00' NOT NULL,
	`closes_at` text DEFAULT '22:00' NOT NULL
);
--> statement-breakpoint
CREATE TABLE `bookings` (
	`id` text PRIMARY KEY NOT NULL,
	`status` text DEFAULT 'deposit_pending' NOT NULL,
	`starts_at` text NOT NULL,
	`ends_at` text NOT NULL,
	`customer_name` text NOT NULL,
	`contact_number` text NOT NULL,
	`email` text,
	`vehicle_registration` text NOT NULL,
	`vehicle_location` text NOT NULL,
	`vehicle_label` text NOT NULL,
	`key_record_id` text,
	`key_type` text NOT NULL,
	`key_name` text NOT NULL,
	`total_price_pence` integer NOT NULL,
	`deposit_pence` integer DEFAULT 2000 NOT NULL,
	`payment_status` text DEFAULT 'pending' NOT NULL,
	`payment_reference` text,
	`notes` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`key_record_id`) REFERENCES `key_records`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `bookings_starts_at_idx` ON `bookings` (`starts_at`);--> statement-breakpoint
CREATE INDEX `bookings_status_idx` ON `bookings` (`status`);--> statement-breakpoint
CREATE TABLE `key_profiles` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `key_profiles_name_unique` ON `key_profiles` (`name`);--> statement-breakpoint
ALTER TABLE `key_records` ADD `profile_id` text REFERENCES key_profiles(id);--> statement-breakpoint
ALTER TABLE `key_records` ADD `universal_can_supply` integer DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE `key_records` ADD `aftermarket_can_supply` integer DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE `key_records` ADD `genuine_oem_can_supply` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `key_records` ADD `genuine_oem_key_in_stock` integer;--> statement-breakpoint
ALTER TABLE `key_records` ADD `genuine_oem_key_supplier` text;--> statement-breakpoint
ALTER TABLE `key_records` ADD `genuine_oem_lead_time` text;--> statement-breakpoint
ALTER TABLE `key_records` ADD `genuine_oem_price_pence` integer;