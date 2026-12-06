ALTER TABLE "mish"."bookings" ADD COLUMN "quote_search_id" integer;--> statement-breakpoint
ALTER TABLE "mish"."quote_searches" ADD COLUMN "details" jsonb;--> statement-breakpoint
ALTER TABLE "mish"."bookings" ADD CONSTRAINT "bookings_quote_search_id_quote_searches_id_fk" FOREIGN KEY ("quote_search_id") REFERENCES "mish"."quote_searches"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "bookings_quote_search_id_idx" ON "mish"."bookings" USING btree ("quote_search_id");