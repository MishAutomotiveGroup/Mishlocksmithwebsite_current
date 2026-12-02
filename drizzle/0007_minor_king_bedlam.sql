ALTER TABLE `bookings` ADD `appointment_at` text;--> statement-breakpoint
ALTER TABLE `bookings` ADD `travel_minutes` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `bookings` ADD `job_minutes` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `bookings` ADD `buffer_minutes` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `key_records` ADD `job_minutes` integer;