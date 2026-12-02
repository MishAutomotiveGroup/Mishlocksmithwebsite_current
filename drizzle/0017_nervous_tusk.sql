CREATE TABLE `call_availability_settings` (
	`id` text PRIMARY KEY NOT NULL,
	`override_mode` text DEFAULT 'auto' NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `call_blocks` (
	`id` text PRIMARY KEY NOT NULL,
	`starts_at` text NOT NULL,
	`ends_at` text NOT NULL,
	`reason` text DEFAULT 'Unavailable' NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `call_blocks_starts_at_idx` ON `call_blocks` (`starts_at`);--> statement-breakpoint
CREATE TABLE `call_hours` (
	`weekday` integer PRIMARY KEY NOT NULL,
	`enabled` integer DEFAULT true NOT NULL,
	`opens_at` text DEFAULT '10:00' NOT NULL,
	`closes_at` text DEFAULT '22:00' NOT NULL
);
--> statement-breakpoint
CREATE TABLE `contact_enquiries` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`phone` text,
	`message` text NOT NULL,
	`quote_reference` integer,
	`source_page` text DEFAULT 'website' NOT NULL,
	`status` text DEFAULT 'new' NOT NULL
);
--> statement-breakpoint
CREATE INDEX `contact_enquiries_created_at_idx` ON `contact_enquiries` (`created_at`);--> statement-breakpoint
CREATE INDEX `contact_enquiries_status_idx` ON `contact_enquiries` (`status`);