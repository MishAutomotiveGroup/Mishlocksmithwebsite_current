CREATE TABLE "mish"."spare_key_guide_prices" (
	"vehicle_generation_id" text PRIMARY KEY NOT NULL,
	"make" text NOT NULL,
	"model" text NOT NULL,
	"generation" text NOT NULL,
	"year_from" integer NOT NULL,
	"year_to" integer,
	"spare_price_pence" integer NOT NULL,
	"source_low_pence" integer NOT NULL,
	"source_high_pence" integer,
	"evidence" text NOT NULL,
	"source_url" text NOT NULL,
	"source_note" text NOT NULL,
	"researched_on" date NOT NULL,
	CONSTRAINT "spare_key_guide_price_in_range" CHECK ("mish"."spare_key_guide_prices"."source_low_pence" > 0 and "mish"."spare_key_guide_prices"."spare_price_pence" >= "mish"."spare_key_guide_prices"."source_low_pence" and ("mish"."spare_key_guide_prices"."source_high_pence" is null or "mish"."spare_key_guide_prices"."spare_price_pence" <= "mish"."spare_key_guide_prices"."source_high_pence")),
	CONSTRAINT "spare_key_guide_evidence" CHECK ("mish"."spare_key_guide_prices"."evidence" in ('model_year_example', 'manufacturer_price', 'model_starting_price', 'make_benchmark', 'market_benchmark'))
);
--> statement-breakpoint
ALTER TABLE "mish"."spare_key_guide_prices" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
REVOKE ALL ON TABLE "mish"."spare_key_guide_prices" FROM PUBLIC, anon, authenticated;
