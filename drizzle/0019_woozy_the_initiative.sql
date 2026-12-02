ALTER TABLE `bookings` ADD `reference_number` integer;--> statement-breakpoint
ALTER TABLE `bookings` ADD `cancellation_reason` text;--> statement-breakpoint
ALTER TABLE `bookings` ADD `cancelled_at` text;--> statement-breakpoint
UPDATE `bookings` SET `reference_number` = 8207 WHERE `id` = '7412f415-96c1-4cf6-acf4-40c8015119e5' AND `reference_number` IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `bookings_reference_number_unique` ON `bookings` (`reference_number`);
