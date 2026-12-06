ALTER TABLE "mish"."dispatch_settings" ADD COLUMN "lockout_base_pence" integer DEFAULT 9000 NOT NULL;--> statement-breakpoint
ALTER TABLE "mish"."dispatch_settings" ADD COLUMN "lockout_travel_surcharge_pence" integer DEFAULT 1000 NOT NULL;--> statement-breakpoint
ALTER TABLE "mish"."dispatch_settings" ADD COLUMN "lockout_evening_surcharge_pence" integer DEFAULT 1000 NOT NULL;--> statement-breakpoint
ALTER TABLE "mish"."dispatch_settings" ADD COLUMN "spare_key_lockout_basis_points" integer DEFAULT 5000 NOT NULL;--> statement-breakpoint
ALTER TABLE "mish"."dispatch_settings" ADD COLUMN "lockout_all_keys_lost_surcharge_pence" integer DEFAULT 5000 NOT NULL;