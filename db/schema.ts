import { sql } from "drizzle-orm";
import { boolean as pgBoolean, check, date, index, integer as pgInteger, jsonb, pgSchema, serial, text, uniqueIndex } from "drizzle-orm/pg-core";
import type { QuoteDetails } from "@/lib/quote-details";

export const mishSchema = pgSchema("mish");
const sqliteTable = mishSchema.table;

export const spareKeyGuidePrices = mishSchema.table("spare_key_guide_prices", {
  vehicleGenerationId: text("vehicle_generation_id").primaryKey(),
  make: text("make").notNull(),
  model: text("model").notNull(),
  generation: text("generation").notNull(),
  yearFrom: pgInteger("year_from").notNull(),
  yearTo: pgInteger("year_to"),
  sparePricePence: pgInteger("spare_price_pence").notNull(),
  sourceLowPence: pgInteger("source_low_pence").notNull(),
  sourceHighPence: pgInteger("source_high_pence"),
  evidence: text("evidence").notNull(),
  sourceUrl: text("source_url").notNull(),
  sourceNote: text("source_note").notNull(),
  researchedOn: date("researched_on").notNull(),
}, (table) => [
  check("spare_key_guide_price_in_range", sql`${table.sourceLowPence} > 0 and ${table.sparePricePence} >= ${table.sourceLowPence} and (${table.sourceHighPence} is null or ${table.sparePricePence} <= ${table.sourceHighPence})`),
  check("spare_key_guide_evidence", sql`${table.evidence} in ('model_year_example', 'manufacturer_price', 'model_starting_price', 'make_benchmark', 'market_benchmark')`),
]).enableRLS();

// Keep the existing application boolean values using PostgreSQL's native type.
function integer<T extends string>(name: T): ReturnType<typeof pgInteger<T>>;
function integer<T extends string>(name: T, options: { mode: "boolean" }): ReturnType<typeof pgBoolean<T>>;
function integer(name: string, options?: { mode: "boolean" }) {
  return options?.mode === "boolean" ? pgBoolean(name) : pgInteger(name);
}

/** Independent reusable key-profile catalogue. */
export const keyProfiles = sqliteTable(
  "key_profiles",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [uniqueIndex("key_profiles_name_unique").on(table.name)],
);

/**
 * One row represents one vehicle/key application. Nullable boolean fields are
 * intentional: an unanswered compatibility question must not be mistaken for
 * a confirmed "no".
 */
export const keyRecords = sqliteTable(
  "key_records",
  {
    id: text("id").primaryKey(),
    make: text("make").notNull(),
    model: text("model").notNull(),
    yearFrom: integer("year_from").notNull(),
    yearTo: integer("year_to"),
    generation: text("generation").notNull().default(""),
    market: text("market").notNull().default("EU"),
    profileName: text("profile_name").notNull().default(""),
    profileId: text("profile_id").references(() => keyProfiles.id, { onDelete: "set null" }),

    carPhotoKey: text("car_photo_key"),
    oemKeyPhotoKey: text("oem_key_photo_key"),
    universalKeyPhotoKey: text("universal_key_photo_key"),
    obdLocationPhotoKey: text("obd_location_photo_key"),
    immobiliserLocationPhotoKey: text("immobiliser_location_photo_key"),

    transponderChip: text("transponder_chip").notNull().default(""),
    frequency: text("frequency").notNull().default(""),
    system: text("system").notNull().default(""),
    dealerKeyPreparationRequired: integer("dealer_key_preparation_required", { mode: "boolean" }),
    remoteFunctionProgramming: text("remote_function_programming").notNull().default(""),
    existingKeysEraseAddKey: integer("existing_keys_erase_add_key", { mode: "boolean" }),
    existingKeysEraseAkl: integer("existing_keys_erase_akl", { mode: "boolean" }),
    numberOfKeysAllowed: integer("number_of_keys_allowed"),
    obdLocationComments: text("obd_location_comments").notNull().default(""),
    immobiliserLocationComments: text("immobiliser_location_comments").notNull().default(""),

    transponderClonable: integer("transponder_clonable", {
      mode: "boolean",
    }),
    powerSupplyRequirement: text("power_supply_requirement"),
    aklCompatible: integer("akl_compatible", { mode: "boolean" }),
    addKeyCompatible: integer("add_key_compatible", { mode: "boolean" }),

    aklPinMethod: text("akl_pin_method"),
    aklPinSupplier: text("akl_pin_supplier"),
    addKeyPinMethod: text("add_key_pin_method"),
    addKeyPinSupplier: text("add_key_pin_supplier"),

    keyCloning: integer("key_cloning", { mode: "boolean" }),
    keyBlankCode: text("key_blank_code"),
    keyBlankStockItemId: text("key_blank_stock_item_id"),
    lishiStockItemId: text("lishi_stock_item_id"),
    lishiInStock: integer("lishi_in_stock", { mode: "boolean" }),
    keyBlanksInStock: integer("key_blanks_in_stock", { mode: "boolean" }),

    universalKeyCompatible: integer("universal_key_compatible", {
      mode: "boolean",
    }),
    universalCanSupply: integer("universal_can_supply", { mode: "boolean" }).notNull().default(true),
    compatibleUniversalKeys: text("compatible_universal_keys"),
    universalKeyInStock: integer("universal_key_in_stock", {
      mode: "boolean",
    }),
    universalKeySupplier: text("universal_key_supplier"),
    universalStockItemId: text("universal_stock_item_id"),
    oemKeyInStock: integer("oem_key_in_stock", { mode: "boolean" }),
    oemKeySupplier: text("oem_key_supplier"),
    aftermarketStockItemId: text("aftermarket_stock_item_id"),
    aftermarketCanSupply: integer("aftermarket_can_supply", { mode: "boolean" }).notNull().default(true),
    genuineOemCanSupply: integer("genuine_oem_can_supply", { mode: "boolean" }).notNull().default(false),
    genuineOemKeyInStock: integer("genuine_oem_key_in_stock", { mode: "boolean" }),
    genuineOemKeySupplier: text("genuine_oem_key_supplier"),
    genuineOemStockItemId: text("genuine_oem_stock_item_id"),

    // Kept for backwards compatibility with records created before lead times
    // were split by remote type.
    leadTime: text("lead_time"),
    universalLeadTime: text("universal_lead_time"),
    aftermarketLeadTime: text("aftermarket_lead_time"),
    genuineOemLeadTime: text("genuine_oem_lead_time"),
    universalDeliveryArrivalTime: text("universal_delivery_arrival_time").notNull().default(""),
    aftermarketDeliveryArrivalTime: text("aftermarket_delivery_arrival_time").notNull().default(""),
    genuineOemDeliveryArrivalTime: text("genuine_oem_delivery_arrival_time").notNull().default(""),
    oemPricePence: integer("oem_price_pence"),
    universalPricePence: integer("universal_price_pence"),
    genuineOemPricePence: integer("genuine_oem_price_pence"),
    jobMinutes: integer("job_minutes"),
    aklJobMinutes: integer("akl_job_minutes"),
    notes: text("notes"),

    createdBy: text("created_by").notNull(),
    updatedBy: text("updated_by").notNull(),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    index("key_records_vehicle_idx").on(
      table.make,
      table.model,
      table.yearFrom,
    ),
    index("key_records_updated_at_idx").on(table.updatedAt),
  ],
);

/**
 * Durable, revocable admin browser sessions. The browser receives the random
 * token while D1 stores only its SHA-256 digest, so a database leak does not
 * expose usable login cookies.
 */
export const adminSessions = sqliteTable(
  "admin_sessions",
  {
    tokenHash: text("token_hash").primaryKey(),
    userId: text("user_id").notNull(),
    adminEmail: text("admin_email").notNull(),
    authUpdatedAt: text("auth_updated_at").notNull(),
    createdAt: text("created_at").notNull(),
    lastUsedAt: text("last_used_at").notNull(),
  },
  (table) => [
    index("admin_sessions_user_idx").on(table.userId),
    index("admin_sessions_email_idx").on(table.adminEmail),
  ],
);

/**
 * The vehicle and job details supplied for a public quote lookup.
 */
export const quoteSearches = sqliteTable(
  "quote_searches",
  {
    id: serial("id").primaryKey(),
    createdAt: text("created_at").notNull(),
    make: text("make").notNull(),
    model: text("model").notNull(),
    year: integer("year").notNull(),
    yearTo: integer("year_to"),
    generation: text("generation"),
    serviceType: text("service_type").notNull(),
    hasWorkingKey: integer("has_working_key", { mode: "boolean" }).notNull(),
    resultStatus: text("result_status").notNull(),
    sourcePage: text("source_page").notNull(),
    referenceNumber: integer("reference_number"),
    details: jsonb("details").$type<QuoteDetails>(),
  },
  (table) => [
    index("quote_searches_created_at_idx").on(table.createdAt),
    uniqueIndex("quote_searches_reference_number_unique").on(table.referenceNumber),
  ],
);

export const bookingHours = sqliteTable(
  "booking_hours",
  {
    weekday: integer("weekday").primaryKey(),
    enabled: integer("enabled", { mode: "boolean" }).notNull().default(true),
    opensAt: text("opens_at").notNull().default("10:00"),
    closesAt: text("closes_at").notNull().default("22:00"),
  },
);

export const bookingBlocks = sqliteTable(
  "booking_blocks",
  {
    id: text("id").primaryKey(),
    startsAt: text("starts_at").notNull(),
    endsAt: text("ends_at").notNull(),
    reason: text("reason").notNull().default("Unavailable"),
    createdAt: text("created_at").notNull(),
  },
  (table) => [index("booking_blocks_starts_at_idx").on(table.startsAt)],
);

/** One-row dispatch and lockout pricing settings. */
export const dispatchSettings = sqliteTable("dispatch_settings", {
  id: text("id").primaryKey(),
  operatingBasePostcode: text("operating_base_postcode").notNull().default("GU2 7UU"),
  lockoutCoverageMinutes: integer("lockout_coverage_minutes").notNull().default(50),
  basePence: integer("lockout_base_pence").notNull().default(9000),
  travelSurchargePence: integer("lockout_travel_surcharge_pence").notNull().default(1000),
  eveningSurchargePence: integer("lockout_evening_surcharge_pence").notNull().default(1000),
  spareKeyLockoutBasisPoints: integer("spare_key_lockout_basis_points").notNull().default(5000),
  allKeysLostSurchargePence: integer("lockout_all_keys_lost_surcharge_pence").notNull().default(5000),
  // Legacy columns retained for compatibility with earlier deployments.
  liveLocationTrackingEnabled: integer("live_location_tracking_enabled", { mode: "boolean" }).notNull().default(false),
  trackingOnlyDuringOperatingHours: integer("tracking_only_during_operating_hours", { mode: "boolean" }).notNull().default(true),
  defaultBufferMinutes: integer("default_buffer_minutes").notNull().default(15),
  livePostcode: text("live_postcode"),
  liveLatitude: text("live_latitude"),
  liveLongitude: text("live_longitude"),
  liveLocationUpdatedAt: text("live_location_updated_at"),
  updatedAt: text("updated_at").notNull(),
}, (table) => [
  check("dispatch_lockout_coverage_minutes_positive", sql`${table.lockoutCoverageMinutes} > 0`),
]);

/** Controls whether public call buttons are currently displayed. */
export const callAvailabilitySettings = sqliteTable("call_availability_settings", {
  id: text("id").primaryKey(),
  overrideMode: text("override_mode").notNull().default("auto"),
  updatedAt: text("updated_at").notNull(),
});

export const callHours = sqliteTable(
  "call_hours",
  {
    weekday: integer("weekday").primaryKey(),
    enabled: integer("enabled", { mode: "boolean" }).notNull().default(true),
    opensAt: text("opens_at").notNull().default("10:00"),
    closesAt: text("closes_at").notNull().default("22:00"),
  },
);

export const callBlocks = sqliteTable(
  "call_blocks",
  {
    id: text("id").primaryKey(),
    startsAt: text("starts_at").notNull(),
    endsAt: text("ends_at").notNull(),
    reason: text("reason").notNull().default("Unavailable"),
    createdAt: text("created_at").notNull(),
  },
  (table) => [index("call_blocks_starts_at_idx").on(table.startsAt)],
);

/** Messages sent through the public email-enquiry form. */
export const contactEnquiries = sqliteTable(
  "contact_enquiries",
  {
    id: text("id").primaryKey(),
    createdAt: text("created_at").notNull(),
    name: text("name").notNull(),
    email: text("email").notNull(),
    phone: text("phone"),
    message: text("message").notNull(),
    quoteReference: integer("quote_reference"),
    sourcePage: text("source_page").notNull().default("website"),
    status: text("status").notNull().default("new"),
  },
  (table) => [
    index("contact_enquiries_created_at_idx").on(table.createdAt),
    index("contact_enquiries_status_idx").on(table.status),
  ],
);

export const bookings = sqliteTable(
  "bookings",
  {
    id: text("id").primaryKey(),
    referenceNumber: integer("reference_number"),
    quoteSearchId: pgInteger("quote_search_id").references(() => quoteSearches.id, { onDelete: "set null" }),
    status: text("status").notNull().default("deposit_pending"),
    startsAt: text("starts_at").notNull(),
    appointmentAt: text("appointment_at"),
    endsAt: text("ends_at").notNull(),
    customerName: text("customer_name").notNull(),
    contactNumber: text("contact_number").notNull(),
    email: text("email"),
    vehicleRegistration: text("vehicle_registration").notNull(),
    vehicleLocation: text("vehicle_location").notNull(),
    vehiclePostcode: text("vehicle_postcode").notNull().default(""),
    vehicleLabel: text("vehicle_label").notNull(),
    keyRecordId: text("key_record_id").references(() => keyRecords.id, { onDelete: "set null" }),
    keyType: text("key_type").notNull(),
    keyName: text("key_name").notNull(),
    totalPricePence: integer("total_price_pence").notNull(),
    depositPence: integer("deposit_pence").notNull().default(2000),
    travelMinutes: integer("travel_minutes").notNull().default(0),
    jobMinutes: integer("job_minutes").notNull().default(0),
    bufferMinutes: integer("buffer_minutes").notNull().default(0),
    paymentStatus: text("payment_status").notNull().default("pending"),
    paymentReference: text("payment_reference"),
    notes: text("notes"),
    cancellationReason: text("cancellation_reason"),
    cancelledAt: text("cancelled_at"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    index("bookings_starts_at_idx").on(table.startsAt),
    index("bookings_status_idx").on(table.status),
    uniqueIndex("bookings_reference_number_unique").on(table.referenceNumber),
    index("bookings_quote_search_id_idx").on(table.quoteSearchId),
  ],
);

/** Reusable delivery terms shared by every product bought from a supplier. */
export const suppliers = sqliteTable(
  "suppliers",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    category: text("category").notNull().default("equipment"),
    url: text("url").notNull().default(""),
    deliveryDays: integer("delivery_days").notNull(),
    deliveryTime: text("delivery_time").notNull(),
    cutoffTime: text("cutoff_time").notNull(),
    active: integer("active", { mode: "boolean" }).notNull().default(true),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [uniqueIndex("suppliers_name_unique").on(table.name)],
);

/** Reusable carrier/service timing. Cutoffs remain supplier-specific. */
export const shippingMethods = sqliteTable(
  "shipping_methods",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    deliveryBusinessDays: integer("delivery_business_days").notNull(),
    arrivalTime: text("arrival_time").notNull(),
    active: integer("active", { mode: "boolean" }).notNull().default(true),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [uniqueIndex("shipping_methods_profile_unique").on(table.name, table.deliveryBusinessDays, table.arrivalTime)],
);

/** Shipping services offered by a supplier, with its own order cutoff. */
export const supplierShippingMethods = sqliteTable(
  "supplier_shipping_methods",
  {
    id: text("id").primaryKey(),
    supplierId: text("supplier_id").notNull().references(() => suppliers.id, { onDelete: "cascade" }),
    shippingMethodId: text("shipping_method_id").notNull().references(() => shippingMethods.id, { onDelete: "cascade" }),
    cutoffTime: text("cutoff_time").notNull(),
    active: integer("active", { mode: "boolean" }).notNull().default(true),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("supplier_shipping_method_unique").on(table.supplierId, table.shippingMethodId),
    index("supplier_shipping_method_supplier_idx").on(table.supplierId),
  ],
);

/** Independent stock catalogue. Items are never owned by a key record. */
export const stockItems = sqliteTable(
  "stock_items",
  {
    id: text("id").primaryKey(),
    category: text("category").notNull(),
    name: text("name").notNull(),
    sku: text("sku").notNull().default(""),
    purchaseUrl: text("purchase_url").notNull().default(""),
    quantityOnHand: integer("quantity_on_hand").notNull().default(0),
    supplierId: text("supplier_id").references(() => suppliers.id, { onDelete: "set null" }),
    leadTime: text("lead_time").notNull().default(""),
    deliveryArrivalTime: text("delivery_arrival_time").notNull().default(""),
    deductOnBooking: integer("deduct_on_booking", { mode: "boolean" }).notNull().default(true),
    batteryRequirement: text("battery_requirement").notNull().default("unconfigured"),
    batteryStockItemId: text("battery_stock_item_id"),
    active: integer("active", { mode: "boolean" }).notNull().default(true),
    notes: text("notes").notNull().default(""),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("stock_items_category_name_unique").on(table.category, table.name),
    index("stock_items_category_idx").on(table.category),
  ],
);

/** A product may be sourced from several suppliers. */
export const stockItemSuppliers = sqliteTable(
  "stock_item_suppliers",
  {
    id: text("id").primaryKey(),
    stockItemId: text("stock_item_id").notNull().references(() => stockItems.id, { onDelete: "cascade" }),
    supplierId: text("supplier_id").notNull().references(() => suppliers.id, { onDelete: "cascade" }),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("stock_item_supplier_unique").on(table.stockItemId, table.supplierId),
    index("stock_item_supplier_item_idx").on(table.stockItemId),
  ],
);

/** Vehicle generations that an aftermarket remote part number can serve. */
export const stockItemVehicleCompatibilities = sqliteTable(
  "stock_item_vehicle_compatibilities",
  {
    id: text("id").primaryKey(),
    stockItemId: text("stock_item_id").notNull().references(() => stockItems.id, { onDelete: "cascade" }),
    vehicleGenerationId: text("vehicle_generation_id").notNull(),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("stock_item_vehicle_compatibility_unique").on(table.stockItemId, table.vehicleGenerationId),
    index("stock_item_vehicle_compatibility_vehicle_idx").on(table.vehicleGenerationId),
    index("stock_item_vehicle_compatibility_item_idx").on(table.stockItemId),
  ],
);

/** Default stock plan used only when creating future booking snapshots. */
export const keyRecordStockRequirements = sqliteTable(
  "key_record_stock_requirements",
  {
    id: text("id").primaryKey(),
    keyRecordId: text("key_record_id").notNull().references(() => keyRecords.id, { onDelete: "cascade" }),
    stockItemId: text("stock_item_id").notNull().references(() => stockItems.id),
    quantity: integer("quantity").notNull().default(1),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("key_record_stock_requirement_unique").on(table.keyRecordId, table.stockItemId),
    index("key_record_stock_requirement_record_idx").on(table.keyRecordId),
  ],
);

/** Alternative universal remotes that can satisfy the same key record. */
export const keyRecordUniversalOptions = sqliteTable(
  "key_record_universal_options",
  {
    id: text("id").primaryKey(),
    keyRecordId: text("key_record_id").notNull().references(() => keyRecords.id, { onDelete: "cascade" }),
    stockItemId: text("stock_item_id").notNull().references(() => stockItems.id, { onDelete: "cascade" }),
    compatibleIds: text("compatible_ids").notNull().default("[]"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("key_record_universal_option_unique").on(table.keyRecordId, table.stockItemId),
    index("key_record_universal_option_record_idx").on(table.keyRecordId),
  ],
);

/** How a key application can be accessed for each service type. */
export const keyRecordEquipmentConfigs = sqliteTable(
  "key_record_equipment_configs",
  {
    id: text("id").primaryKey(),
    keyRecordId: text("key_record_id").notNull().references(() => keyRecords.id, { onDelete: "cascade" }),
    serviceType: text("service_type").notNull(),
    accessMethod: text("access_method").notNull(),
    pinRequired: integer("pin_required", { mode: "boolean" }).notNull().default(false),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [uniqueIndex("key_record_equipment_config_unique").on(table.keyRecordId, table.serviceType)],
);

/** Online PIN-code suppliers used as steps inside alternative PIN routes. */
export const keyRecordPinSupplierRequirements = sqliteTable(
  "key_record_pin_supplier_requirements",
  {
    id: text("id").primaryKey(),
    keyRecordId: text("key_record_id").notNull().references(() => keyRecords.id, { onDelete: "cascade" }),
    serviceType: text("service_type").notNull(),
    groupKey: text("group_key").notNull(),
    supplierId: text("supplier_id").notNull().references(() => suppliers.id, { onDelete: "cascade" }),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("key_record_pin_supplier_requirement_unique").on(table.keyRecordId, table.serviceType, table.groupKey, table.supplierId),
    index("key_record_pin_supplier_requirement_record_idx").on(table.keyRecordId),
  ],
);

/** AND-items inside OR-routes for programming, PIN reading and accessories. */
export const keyRecordEquipmentRequirements = sqliteTable(
  "key_record_equipment_requirements",
  {
    id: text("id").primaryKey(),
    keyRecordId: text("key_record_id").notNull().references(() => keyRecords.id, { onDelete: "cascade" }),
    serviceType: text("service_type").notNull(),
    phase: text("phase").notNull(),
    groupKey: text("group_key").notNull(),
    stockItemId: text("stock_item_id").notNull().references(() => stockItems.id),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("key_record_equipment_requirement_unique").on(table.keyRecordId, table.serviceType, table.phase, table.groupKey, table.stockItemId),
    index("key_record_equipment_requirement_record_idx").on(table.keyRecordId),
  ],
);

/** Immutable-at-booking stock snapshot, later corrected against actual usage. */
export const bookingStockUsage = sqliteTable(
  "booking_stock_usage",
  {
    id: text("id").primaryKey(),
    bookingId: text("booking_id").notNull().references(() => bookings.id, { onDelete: "cascade" }),
    stockItemId: text("stock_item_id").references(() => stockItems.id, { onDelete: "set null" }),
    itemNameSnapshot: text("item_name_snapshot").notNull(),
    categorySnapshot: text("category_snapshot").notNull(),
    plannedQuantity: integer("planned_quantity").notNull(),
    actualQuantity: integer("actual_quantity"),
    deducted: integer("deducted", { mode: "boolean" }).notNull().default(true),
    status: text("status").notNull().default("planned"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    index("booking_stock_usage_booking_idx").on(table.bookingId),
    index("booking_stock_usage_status_idx").on(table.status),
  ],
);

export const stockMovements = sqliteTable(
  "stock_movements",
  {
    id: text("id").primaryKey(),
    stockItemId: text("stock_item_id").notNull().references(() => stockItems.id),
    bookingId: text("booking_id").references(() => bookings.id, { onDelete: "set null" }),
    quantityChange: integer("quantity_change").notNull(),
    reason: text("reason").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (table) => [index("stock_movements_item_idx").on(table.stockItemId)],
);

export type KeyRecord = typeof keyRecords.$inferSelect;
export type NewKeyRecord = typeof keyRecords.$inferInsert;
