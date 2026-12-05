-- Align the legacy SQLite flags with the application's PostgreSQL schema.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'mish' AND table_name = 'quote_searches'
      AND column_name = 'has_working_key' AND data_type = 'integer'
  ) THEN
    ALTER TABLE "mish"."quote_searches" ALTER COLUMN "has_working_key"
      TYPE boolean USING "has_working_key"::boolean;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'mish' AND table_name = 'dispatch_settings'
      AND column_name = 'live_location_tracking_enabled' AND data_type = 'integer'
  ) THEN
    ALTER TABLE "mish"."dispatch_settings" ALTER COLUMN "live_location_tracking_enabled" DROP DEFAULT;
    ALTER TABLE "mish"."dispatch_settings" ALTER COLUMN "live_location_tracking_enabled"
      TYPE boolean USING "live_location_tracking_enabled"::boolean;
    ALTER TABLE "mish"."dispatch_settings" ALTER COLUMN "live_location_tracking_enabled" SET DEFAULT false;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'mish' AND table_name = 'dispatch_settings'
      AND column_name = 'tracking_only_during_operating_hours' AND data_type = 'integer'
  ) THEN
    ALTER TABLE "mish"."dispatch_settings" ALTER COLUMN "tracking_only_during_operating_hours" DROP DEFAULT;
    ALTER TABLE "mish"."dispatch_settings" ALTER COLUMN "tracking_only_during_operating_hours"
      TYPE boolean USING "tracking_only_during_operating_hours"::boolean;
    ALTER TABLE "mish"."dispatch_settings" ALTER COLUMN "tracking_only_during_operating_hours" SET DEFAULT true;
  END IF;
END;
$$;
