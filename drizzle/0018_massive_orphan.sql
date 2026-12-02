CREATE TABLE `dispatch_settings` (
	`id` text PRIMARY KEY NOT NULL,
	`operating_base_postcode` text DEFAULT 'GU2 7UU' NOT NULL,
	`live_location_tracking_enabled` integer DEFAULT false NOT NULL,
	`tracking_only_during_operating_hours` integer DEFAULT true NOT NULL,
	`default_buffer_minutes` integer DEFAULT 15 NOT NULL,
	`live_postcode` text,
	`live_latitude` text,
	`live_longitude` text,
	`live_location_updated_at` text,
	`updated_at` text NOT NULL
);
