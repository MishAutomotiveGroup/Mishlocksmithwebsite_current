CREATE SCHEMA "mish";
--> statement-breakpoint
CREATE TABLE "mish"."admin_sessions" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"admin_email" text NOT NULL,
	"auth_updated_at" text NOT NULL,
	"created_at" text NOT NULL,
	"last_used_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mish"."booking_blocks" (
	"id" text PRIMARY KEY NOT NULL,
	"starts_at" text NOT NULL,
	"ends_at" text NOT NULL,
	"reason" text DEFAULT 'Unavailable' NOT NULL,
	"created_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mish"."booking_hours" (
	"weekday" integer PRIMARY KEY NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"opens_at" text DEFAULT '10:00' NOT NULL,
	"closes_at" text DEFAULT '22:00' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mish"."booking_stock_usage" (
	"id" text PRIMARY KEY NOT NULL,
	"booking_id" text NOT NULL,
	"stock_item_id" text,
	"item_name_snapshot" text NOT NULL,
	"category_snapshot" text NOT NULL,
	"planned_quantity" integer NOT NULL,
	"actual_quantity" integer,
	"deducted" boolean DEFAULT true NOT NULL,
	"status" text DEFAULT 'planned' NOT NULL,
	"created_at" text NOT NULL,
	"updated_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mish"."bookings" (
	"id" text PRIMARY KEY NOT NULL,
	"reference_number" integer,
	"status" text DEFAULT 'deposit_pending' NOT NULL,
	"starts_at" text NOT NULL,
	"appointment_at" text,
	"ends_at" text NOT NULL,
	"customer_name" text NOT NULL,
	"contact_number" text NOT NULL,
	"email" text,
	"vehicle_registration" text NOT NULL,
	"vehicle_location" text NOT NULL,
	"vehicle_postcode" text DEFAULT '' NOT NULL,
	"vehicle_label" text NOT NULL,
	"key_record_id" text,
	"key_type" text NOT NULL,
	"key_name" text NOT NULL,
	"total_price_pence" integer NOT NULL,
	"deposit_pence" integer DEFAULT 2000 NOT NULL,
	"travel_minutes" integer DEFAULT 0 NOT NULL,
	"job_minutes" integer DEFAULT 0 NOT NULL,
	"buffer_minutes" integer DEFAULT 0 NOT NULL,
	"payment_status" text DEFAULT 'pending' NOT NULL,
	"payment_reference" text,
	"notes" text,
	"cancellation_reason" text,
	"cancelled_at" text,
	"created_at" text NOT NULL,
	"updated_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mish"."call_availability_settings" (
	"id" text PRIMARY KEY NOT NULL,
	"override_mode" text DEFAULT 'auto' NOT NULL,
	"updated_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mish"."call_blocks" (
	"id" text PRIMARY KEY NOT NULL,
	"starts_at" text NOT NULL,
	"ends_at" text NOT NULL,
	"reason" text DEFAULT 'Unavailable' NOT NULL,
	"created_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mish"."call_hours" (
	"weekday" integer PRIMARY KEY NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"opens_at" text DEFAULT '10:00' NOT NULL,
	"closes_at" text DEFAULT '22:00' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mish"."contact_enquiries" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" text NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"phone" text,
	"message" text NOT NULL,
	"quote_reference" integer,
	"source_page" text DEFAULT 'website' NOT NULL,
	"status" text DEFAULT 'new' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mish"."dispatch_settings" (
	"id" text PRIMARY KEY NOT NULL,
	"operating_base_postcode" text DEFAULT 'GU2 7UU' NOT NULL,
	"live_location_tracking_enabled" boolean DEFAULT false NOT NULL,
	"tracking_only_during_operating_hours" boolean DEFAULT true NOT NULL,
	"default_buffer_minutes" integer DEFAULT 15 NOT NULL,
	"live_postcode" text,
	"live_latitude" text,
	"live_longitude" text,
	"live_location_updated_at" text,
	"updated_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mish"."key_profiles" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"created_at" text NOT NULL,
	"updated_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mish"."key_record_equipment_configs" (
	"id" text PRIMARY KEY NOT NULL,
	"key_record_id" text NOT NULL,
	"service_type" text NOT NULL,
	"access_method" text NOT NULL,
	"pin_required" boolean DEFAULT false NOT NULL,
	"created_at" text NOT NULL,
	"updated_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mish"."key_record_equipment_requirements" (
	"id" text PRIMARY KEY NOT NULL,
	"key_record_id" text NOT NULL,
	"service_type" text NOT NULL,
	"phase" text NOT NULL,
	"group_key" text NOT NULL,
	"stock_item_id" text NOT NULL,
	"created_at" text NOT NULL,
	"updated_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mish"."key_record_pin_supplier_requirements" (
	"id" text PRIMARY KEY NOT NULL,
	"key_record_id" text NOT NULL,
	"service_type" text NOT NULL,
	"group_key" text NOT NULL,
	"supplier_id" text NOT NULL,
	"created_at" text NOT NULL,
	"updated_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mish"."key_record_stock_requirements" (
	"id" text PRIMARY KEY NOT NULL,
	"key_record_id" text NOT NULL,
	"stock_item_id" text NOT NULL,
	"quantity" integer DEFAULT 1 NOT NULL,
	"created_at" text NOT NULL,
	"updated_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mish"."key_record_universal_options" (
	"id" text PRIMARY KEY NOT NULL,
	"key_record_id" text NOT NULL,
	"stock_item_id" text NOT NULL,
	"compatible_ids" text DEFAULT '[]' NOT NULL,
	"created_at" text NOT NULL,
	"updated_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mish"."key_records" (
	"id" text PRIMARY KEY NOT NULL,
	"make" text NOT NULL,
	"model" text NOT NULL,
	"year_from" integer NOT NULL,
	"year_to" integer,
	"generation" text DEFAULT '' NOT NULL,
	"market" text DEFAULT 'EU' NOT NULL,
	"profile_name" text DEFAULT '' NOT NULL,
	"profile_id" text,
	"car_photo_key" text,
	"oem_key_photo_key" text,
	"universal_key_photo_key" text,
	"obd_location_photo_key" text,
	"immobiliser_location_photo_key" text,
	"transponder_chip" text DEFAULT '' NOT NULL,
	"frequency" text DEFAULT '' NOT NULL,
	"system" text DEFAULT '' NOT NULL,
	"dealer_key_preparation_required" boolean,
	"remote_function_programming" text DEFAULT '' NOT NULL,
	"existing_keys_erase_add_key" boolean,
	"existing_keys_erase_akl" boolean,
	"number_of_keys_allowed" integer,
	"obd_location_comments" text DEFAULT '' NOT NULL,
	"immobiliser_location_comments" text DEFAULT '' NOT NULL,
	"transponder_clonable" boolean,
	"power_supply_requirement" text,
	"akl_compatible" boolean,
	"add_key_compatible" boolean,
	"akl_pin_method" text,
	"akl_pin_supplier" text,
	"add_key_pin_method" text,
	"add_key_pin_supplier" text,
	"key_cloning" boolean,
	"key_blank_code" text,
	"key_blank_stock_item_id" text,
	"lishi_stock_item_id" text,
	"lishi_in_stock" boolean,
	"key_blanks_in_stock" boolean,
	"universal_key_compatible" boolean,
	"universal_can_supply" boolean DEFAULT true NOT NULL,
	"compatible_universal_keys" text,
	"universal_key_in_stock" boolean,
	"universal_key_supplier" text,
	"universal_stock_item_id" text,
	"oem_key_in_stock" boolean,
	"oem_key_supplier" text,
	"aftermarket_stock_item_id" text,
	"aftermarket_can_supply" boolean DEFAULT true NOT NULL,
	"genuine_oem_can_supply" boolean DEFAULT false NOT NULL,
	"genuine_oem_key_in_stock" boolean,
	"genuine_oem_key_supplier" text,
	"genuine_oem_stock_item_id" text,
	"lead_time" text,
	"universal_lead_time" text,
	"aftermarket_lead_time" text,
	"genuine_oem_lead_time" text,
	"universal_delivery_arrival_time" text DEFAULT '' NOT NULL,
	"aftermarket_delivery_arrival_time" text DEFAULT '' NOT NULL,
	"genuine_oem_delivery_arrival_time" text DEFAULT '' NOT NULL,
	"oem_price_pence" integer,
	"universal_price_pence" integer,
	"genuine_oem_price_pence" integer,
	"job_minutes" integer,
	"akl_job_minutes" integer,
	"notes" text,
	"created_by" text NOT NULL,
	"updated_by" text NOT NULL,
	"created_at" text NOT NULL,
	"updated_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mish"."quote_searches" (
	"id" serial PRIMARY KEY NOT NULL,
	"created_at" text NOT NULL,
	"make" text NOT NULL,
	"model" text NOT NULL,
	"year" integer NOT NULL,
	"year_to" integer,
	"generation" text,
	"service_type" text NOT NULL,
	"has_working_key" boolean NOT NULL,
	"result_status" text NOT NULL,
	"source_page" text NOT NULL,
	"reference_number" integer
);
--> statement-breakpoint
CREATE TABLE "mish"."shipping_methods" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"delivery_business_days" integer NOT NULL,
	"arrival_time" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" text NOT NULL,
	"updated_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mish"."stock_item_suppliers" (
	"id" text PRIMARY KEY NOT NULL,
	"stock_item_id" text NOT NULL,
	"supplier_id" text NOT NULL,
	"created_at" text NOT NULL,
	"updated_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mish"."stock_item_vehicle_compatibilities" (
	"id" text PRIMARY KEY NOT NULL,
	"stock_item_id" text NOT NULL,
	"vehicle_generation_id" text NOT NULL,
	"created_at" text NOT NULL,
	"updated_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mish"."stock_items" (
	"id" text PRIMARY KEY NOT NULL,
	"category" text NOT NULL,
	"name" text NOT NULL,
	"sku" text DEFAULT '' NOT NULL,
	"purchase_url" text DEFAULT '' NOT NULL,
	"quantity_on_hand" integer DEFAULT 0 NOT NULL,
	"supplier_id" text,
	"lead_time" text DEFAULT '' NOT NULL,
	"delivery_arrival_time" text DEFAULT '' NOT NULL,
	"deduct_on_booking" boolean DEFAULT true NOT NULL,
	"battery_requirement" text DEFAULT 'unconfigured' NOT NULL,
	"battery_stock_item_id" text,
	"active" boolean DEFAULT true NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"created_at" text NOT NULL,
	"updated_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mish"."stock_movements" (
	"id" text PRIMARY KEY NOT NULL,
	"stock_item_id" text NOT NULL,
	"booking_id" text,
	"quantity_change" integer NOT NULL,
	"reason" text NOT NULL,
	"created_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mish"."supplier_shipping_methods" (
	"id" text PRIMARY KEY NOT NULL,
	"supplier_id" text NOT NULL,
	"shipping_method_id" text NOT NULL,
	"cutoff_time" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" text NOT NULL,
	"updated_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mish"."suppliers" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"category" text DEFAULT 'equipment' NOT NULL,
	"url" text DEFAULT '' NOT NULL,
	"delivery_days" integer NOT NULL,
	"delivery_time" text NOT NULL,
	"cutoff_time" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" text NOT NULL,
	"updated_at" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "mish"."booking_stock_usage" ADD CONSTRAINT "booking_stock_usage_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "mish"."bookings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mish"."booking_stock_usage" ADD CONSTRAINT "booking_stock_usage_stock_item_id_stock_items_id_fk" FOREIGN KEY ("stock_item_id") REFERENCES "mish"."stock_items"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mish"."bookings" ADD CONSTRAINT "bookings_key_record_id_key_records_id_fk" FOREIGN KEY ("key_record_id") REFERENCES "mish"."key_records"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mish"."key_record_equipment_configs" ADD CONSTRAINT "key_record_equipment_configs_key_record_id_key_records_id_fk" FOREIGN KEY ("key_record_id") REFERENCES "mish"."key_records"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mish"."key_record_equipment_requirements" ADD CONSTRAINT "key_record_equipment_requirements_key_record_id_key_records_id_fk" FOREIGN KEY ("key_record_id") REFERENCES "mish"."key_records"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mish"."key_record_equipment_requirements" ADD CONSTRAINT "key_record_equipment_requirements_stock_item_id_stock_items_id_fk" FOREIGN KEY ("stock_item_id") REFERENCES "mish"."stock_items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mish"."key_record_pin_supplier_requirements" ADD CONSTRAINT "key_record_pin_supplier_requirements_key_record_id_key_records_id_fk" FOREIGN KEY ("key_record_id") REFERENCES "mish"."key_records"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mish"."key_record_pin_supplier_requirements" ADD CONSTRAINT "key_record_pin_supplier_requirements_supplier_id_suppliers_id_fk" FOREIGN KEY ("supplier_id") REFERENCES "mish"."suppliers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mish"."key_record_stock_requirements" ADD CONSTRAINT "key_record_stock_requirements_key_record_id_key_records_id_fk" FOREIGN KEY ("key_record_id") REFERENCES "mish"."key_records"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mish"."key_record_stock_requirements" ADD CONSTRAINT "key_record_stock_requirements_stock_item_id_stock_items_id_fk" FOREIGN KEY ("stock_item_id") REFERENCES "mish"."stock_items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mish"."key_record_universal_options" ADD CONSTRAINT "key_record_universal_options_key_record_id_key_records_id_fk" FOREIGN KEY ("key_record_id") REFERENCES "mish"."key_records"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mish"."key_record_universal_options" ADD CONSTRAINT "key_record_universal_options_stock_item_id_stock_items_id_fk" FOREIGN KEY ("stock_item_id") REFERENCES "mish"."stock_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mish"."key_records" ADD CONSTRAINT "key_records_profile_id_key_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "mish"."key_profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mish"."stock_item_suppliers" ADD CONSTRAINT "stock_item_suppliers_stock_item_id_stock_items_id_fk" FOREIGN KEY ("stock_item_id") REFERENCES "mish"."stock_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mish"."stock_item_suppliers" ADD CONSTRAINT "stock_item_suppliers_supplier_id_suppliers_id_fk" FOREIGN KEY ("supplier_id") REFERENCES "mish"."suppliers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mish"."stock_item_vehicle_compatibilities" ADD CONSTRAINT "stock_item_vehicle_compatibilities_stock_item_id_stock_items_id_fk" FOREIGN KEY ("stock_item_id") REFERENCES "mish"."stock_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mish"."stock_items" ADD CONSTRAINT "stock_items_supplier_id_suppliers_id_fk" FOREIGN KEY ("supplier_id") REFERENCES "mish"."suppliers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mish"."stock_movements" ADD CONSTRAINT "stock_movements_stock_item_id_stock_items_id_fk" FOREIGN KEY ("stock_item_id") REFERENCES "mish"."stock_items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mish"."stock_movements" ADD CONSTRAINT "stock_movements_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "mish"."bookings"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mish"."supplier_shipping_methods" ADD CONSTRAINT "supplier_shipping_methods_supplier_id_suppliers_id_fk" FOREIGN KEY ("supplier_id") REFERENCES "mish"."suppliers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mish"."supplier_shipping_methods" ADD CONSTRAINT "supplier_shipping_methods_shipping_method_id_shipping_methods_id_fk" FOREIGN KEY ("shipping_method_id") REFERENCES "mish"."shipping_methods"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "admin_sessions_user_idx" ON "mish"."admin_sessions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "admin_sessions_email_idx" ON "mish"."admin_sessions" USING btree ("admin_email");--> statement-breakpoint
CREATE INDEX "booking_blocks_starts_at_idx" ON "mish"."booking_blocks" USING btree ("starts_at");--> statement-breakpoint
CREATE INDEX "booking_stock_usage_booking_idx" ON "mish"."booking_stock_usage" USING btree ("booking_id");--> statement-breakpoint
CREATE INDEX "booking_stock_usage_status_idx" ON "mish"."booking_stock_usage" USING btree ("status");--> statement-breakpoint
CREATE INDEX "bookings_starts_at_idx" ON "mish"."bookings" USING btree ("starts_at");--> statement-breakpoint
CREATE INDEX "bookings_status_idx" ON "mish"."bookings" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "bookings_reference_number_unique" ON "mish"."bookings" USING btree ("reference_number");--> statement-breakpoint
CREATE INDEX "call_blocks_starts_at_idx" ON "mish"."call_blocks" USING btree ("starts_at");--> statement-breakpoint
CREATE INDEX "contact_enquiries_created_at_idx" ON "mish"."contact_enquiries" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "contact_enquiries_status_idx" ON "mish"."contact_enquiries" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "key_profiles_name_unique" ON "mish"."key_profiles" USING btree ("name");--> statement-breakpoint
CREATE UNIQUE INDEX "key_record_equipment_config_unique" ON "mish"."key_record_equipment_configs" USING btree ("key_record_id","service_type");--> statement-breakpoint
CREATE UNIQUE INDEX "key_record_equipment_requirement_unique" ON "mish"."key_record_equipment_requirements" USING btree ("key_record_id","service_type","phase","group_key","stock_item_id");--> statement-breakpoint
CREATE INDEX "key_record_equipment_requirement_record_idx" ON "mish"."key_record_equipment_requirements" USING btree ("key_record_id");--> statement-breakpoint
CREATE UNIQUE INDEX "key_record_pin_supplier_requirement_unique" ON "mish"."key_record_pin_supplier_requirements" USING btree ("key_record_id","service_type","group_key","supplier_id");--> statement-breakpoint
CREATE INDEX "key_record_pin_supplier_requirement_record_idx" ON "mish"."key_record_pin_supplier_requirements" USING btree ("key_record_id");--> statement-breakpoint
CREATE UNIQUE INDEX "key_record_stock_requirement_unique" ON "mish"."key_record_stock_requirements" USING btree ("key_record_id","stock_item_id");--> statement-breakpoint
CREATE INDEX "key_record_stock_requirement_record_idx" ON "mish"."key_record_stock_requirements" USING btree ("key_record_id");--> statement-breakpoint
CREATE UNIQUE INDEX "key_record_universal_option_unique" ON "mish"."key_record_universal_options" USING btree ("key_record_id","stock_item_id");--> statement-breakpoint
CREATE INDEX "key_record_universal_option_record_idx" ON "mish"."key_record_universal_options" USING btree ("key_record_id");--> statement-breakpoint
CREATE INDEX "key_records_vehicle_idx" ON "mish"."key_records" USING btree ("make","model","year_from");--> statement-breakpoint
CREATE INDEX "key_records_updated_at_idx" ON "mish"."key_records" USING btree ("updated_at");--> statement-breakpoint
CREATE INDEX "quote_searches_created_at_idx" ON "mish"."quote_searches" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "quote_searches_reference_number_unique" ON "mish"."quote_searches" USING btree ("reference_number");--> statement-breakpoint
CREATE UNIQUE INDEX "shipping_methods_profile_unique" ON "mish"."shipping_methods" USING btree ("name","delivery_business_days","arrival_time");--> statement-breakpoint
CREATE UNIQUE INDEX "stock_item_supplier_unique" ON "mish"."stock_item_suppliers" USING btree ("stock_item_id","supplier_id");--> statement-breakpoint
CREATE INDEX "stock_item_supplier_item_idx" ON "mish"."stock_item_suppliers" USING btree ("stock_item_id");--> statement-breakpoint
CREATE UNIQUE INDEX "stock_item_vehicle_compatibility_unique" ON "mish"."stock_item_vehicle_compatibilities" USING btree ("stock_item_id","vehicle_generation_id");--> statement-breakpoint
CREATE INDEX "stock_item_vehicle_compatibility_vehicle_idx" ON "mish"."stock_item_vehicle_compatibilities" USING btree ("vehicle_generation_id");--> statement-breakpoint
CREATE INDEX "stock_item_vehicle_compatibility_item_idx" ON "mish"."stock_item_vehicle_compatibilities" USING btree ("stock_item_id");--> statement-breakpoint
CREATE UNIQUE INDEX "stock_items_category_name_unique" ON "mish"."stock_items" USING btree ("category","name");--> statement-breakpoint
CREATE INDEX "stock_items_category_idx" ON "mish"."stock_items" USING btree ("category");--> statement-breakpoint
CREATE INDEX "stock_movements_item_idx" ON "mish"."stock_movements" USING btree ("stock_item_id");--> statement-breakpoint
CREATE UNIQUE INDEX "supplier_shipping_method_unique" ON "mish"."supplier_shipping_methods" USING btree ("supplier_id","shipping_method_id");--> statement-breakpoint
CREATE INDEX "supplier_shipping_method_supplier_idx" ON "mish"."supplier_shipping_methods" USING btree ("supplier_id");--> statement-breakpoint
CREATE UNIQUE INDEX "suppliers_name_unique" ON "mish"."suppliers" USING btree ("name");