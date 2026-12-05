ALTER TABLE "mish"."dispatch_settings" ADD COLUMN "lockout_coverage_minutes" integer DEFAULT 50 NOT NULL;--> statement-breakpoint
ALTER TABLE "mish"."dispatch_settings" ADD CONSTRAINT "dispatch_lockout_coverage_minutes_positive" CHECK ("mish"."dispatch_settings"."lockout_coverage_minutes" > 0);
--> statement-breakpoint
-- The migrated website database retained quote IDs but lost the serial default.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'mish' AND table_name = 'quote_searches'
      AND column_name = 'id' AND column_default IS NULL AND is_identity = 'NO'
  ) THEN
    LOCK TABLE "mish"."quote_searches" IN ACCESS EXCLUSIVE MODE;
    CREATE SEQUENCE "mish"."quote_searches_id_seq" AS integer OWNED BY "mish"."quote_searches"."id";
    ALTER TABLE "mish"."quote_searches" ALTER COLUMN "id"
      SET DEFAULT nextval('mish.quote_searches_id_seq'::regclass);
    PERFORM setval('mish.quote_searches_id_seq'::regclass, COALESCE(MAX("id"), 0)::bigint + 1, false)
    FROM "mish"."quote_searches";
  END IF;
END;
$$;
