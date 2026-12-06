-- Match the Boolean values that both weekly hours admin forms already send.
DO $$
DECLARE
  hours_table text;
BEGIN
  FOREACH hours_table IN ARRAY ARRAY['booking_hours', 'call_hours'] LOOP
    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'mish' AND table_name = hours_table
        AND column_name = 'enabled' AND data_type = 'integer'
    ) THEN
      EXECUTE format('ALTER TABLE mish.%I ALTER COLUMN enabled DROP DEFAULT', hours_table);
      EXECUTE format('ALTER TABLE mish.%I ALTER COLUMN enabled TYPE boolean USING enabled::boolean', hours_table);
      EXECUTE format('ALTER TABLE mish.%I ALTER COLUMN enabled SET DEFAULT true', hours_table);
    END IF;
  END LOOP;
END;
$$;
