import { and, eq, gte, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { bookingStockUsage, keyRecords, stockItems, stockMovements } from "@/db/schema";
import type { BookableKeyType } from "@/lib/booking-options";

export const STOCK_CATEGORIES = ["key_blank", "key_remote_universal", "key_remote_aftermarket", "key_remote_oem", "battery", "transponder", "lishi", "programmer_diagnostic", "programming_accessory", "power_supply", "tool", "equipment", "consumable", "other"] as const;

const REMOTE_STOCK_CATEGORIES = new Set(["key_remote_universal", "key_remote_aftermarket", "key_remote_oem"]);

const REUSABLE_STOCK_CATEGORIES = new Set(["lishi", "programmer_diagnostic", "programming_accessory", "power_supply", "tool", "equipment"]);
const SKU_PREFIXES: Record<string, string> = {
  key_blank: "KB",
  key_remote_universal: "KU",
  key_remote_aftermarket: "KA",
  key_remote_oem: "KO",
  battery: "BA",
  transponder: "TR",
  lishi: "LI",
  programmer_diagnostic: "PR",
  programming_accessory: "PA",
  power_supply: "PS",
  tool: "TL",
  equipment: "EQ",
  consumable: "CO",
  other: "OT",
};

export function isConsumableStockCategory(category: string) {
  return !REUSABLE_STOCK_CATEGORIES.has(category);
}

export function isRemoteStockCategory(category: string) {
  return REMOTE_STOCK_CATEGORIES.has(category);
}

export function automaticStockSku(category: string, id: string) {
  const code = id.replace(/[^a-z0-9]/gi, "").slice(0, 10).toUpperCase();
  return `${SKU_PREFIXES[category] ?? "ST"}-${code}`;
}

export async function ensurePowerSupplyStockItem() {
  const db = getDb();
  const [existing] = await db.select().from(stockItems).where(eq(stockItems.category, "power_supply")).limit(1);
  if (existing) return existing;
  const id = "vehicle-power-supply";
  const now = new Date().toISOString();
  await db.insert(stockItems).values({
    id,
    category: "power_supply",
    name: "Vehicle power supply",
    sku: automaticStockSku("power_supply", id),
    quantityOnHand: 0,
    deductOnBooking: false,
    createdAt: now,
    updatedAt: now,
  }).onConflictDoNothing();
  const [created] = await db.select().from(stockItems).where(eq(stockItems.category, "power_supply")).limit(1);
  return created;
}

export async function reserveStockForBooking(bookingId: string, keyRecordId: string, keyType: BookableKeyType, selectedStockItemId?:string|null) {
  const db = getDb();
  const [record] = await db.select().from(keyRecords).where(eq(keyRecords.id, keyRecordId)).limit(1);
  if (!record) return;
  const remoteId = selectedStockItemId||(keyType === "universal" ? record.universalStockItemId : keyType === "aftermarket" ? record.aftermarketStockItemId : record.genuineOemStockItemId);
  const selected = [
    { id: remoteId, quantity: 1 },
    ...(keyType==="universal"?[{id:record.keyBlankStockItemId,quantity:1}]:[]),
  ].filter((line): line is { id: string; quantity: number } => Boolean(line.id));
  const planned = new Map<string, { item: typeof stockItems.$inferSelect; quantity: number }>();
  for (const line of selected) {
    const [item] = await db.select().from(stockItems).where(eq(stockItems.id, line.id)).limit(1);
    if (item) planned.set(item.id, { item, quantity: line.quantity });
  }
  const remote = remoteId ? planned.get(remoteId)?.item : null;
  if (remote?.batteryRequirement === "stock_item" && remote.batteryStockItemId) {
    const [battery] = await db.select().from(stockItems).where(eq(stockItems.id, remote.batteryStockItemId)).limit(1);
    if (battery?.category === "battery") planned.set(battery.id, { item: battery, quantity: 1 });
  }
  const now = new Date().toISOString();
  for (const { item, quantity } of planned.values()) {
    let deducted = false;
    if (isConsumableStockCategory(item.category)) {
      const updated = await db.update(stockItems)
        .set({ quantityOnHand: sql`${stockItems.quantityOnHand} - ${quantity}`, updatedAt: now })
        .where(and(eq(stockItems.id, item.id), gte(stockItems.quantityOnHand, quantity)))
        .returning({ id: stockItems.id });
      deducted = updated.length > 0;
      if (deducted) await db.insert(stockMovements).values({ id: crypto.randomUUID(), stockItemId: item.id, bookingId, quantityChange: -quantity, reason: "booking_reserved", createdAt: now });
    }
    await db.insert(bookingStockUsage).values({
      id: crypto.randomUUID(), bookingId, stockItemId: item.id,
      itemNameSnapshot: item.name, categorySnapshot: item.category,
      plannedQuantity: quantity, deducted,
      status: "planned", createdAt: now, updatedAt: now,
    });
  }
}

export async function restoreCancelledBookingStock(bookingId: string) {
  const db = getDb();
  const rows = await db.select().from(bookingStockUsage).where(and(eq(bookingStockUsage.bookingId, bookingId), eq(bookingStockUsage.status, "planned")));
  const now = new Date().toISOString();
  for (const row of rows) {
    if (row.deducted && row.stockItemId) {
      const [item] = await db.select().from(stockItems).where(eq(stockItems.id, row.stockItemId)).limit(1);
      if (item) {
        await db.update(stockItems).set({ quantityOnHand: Math.max(0, item.quantityOnHand) + row.plannedQuantity, updatedAt: now }).where(eq(stockItems.id, item.id));
        await db.insert(stockMovements).values({ id: crypto.randomUUID(), stockItemId: item.id, bookingId, quantityChange: row.plannedQuantity, reason: "booking_cancelled", createdAt: now });
      }
    }
    await db.update(bookingStockUsage).set({ status: "cancelled", updatedAt: now }).where(eq(bookingStockUsage.id, row.id));
  }
}

export async function verifyBookingStock(bookingId: string, lines: Array<{ usageId?: string; stockItemId: string; quantity: number }>) {
  const db = getDb();
  const current = await db.select().from(bookingStockUsage).where(eq(bookingStockUsage.bookingId, bookingId));
  const now = new Date().toISOString();
  const submitted = new Map(lines.filter(l => l.usageId).map(l => [l.usageId!, l]));
  for (const row of current.filter(r => r.status === "planned")) {
    const line = submitted.get(row.id);
    const actual = Math.max(0, Math.floor(line?.quantity ?? 0));
    const newItemId = line?.stockItemId || row.stockItemId;
    if (row.deducted && row.stockItemId) await adjust(row.stockItemId, row.plannedQuantity, bookingId, "verification_restore", now);
    const [newItem] = newItemId ? await db.select().from(stockItems).where(eq(stockItems.id, newItemId)).limit(1) : [];
    const deducted = Boolean(newItem && isConsumableStockCategory(newItem.category));
    if (newItem && actual && deducted) await adjust(newItem.id, -actual, bookingId, "verified_usage", now);
    await db.update(bookingStockUsage).set({ stockItemId: newItem?.id ?? row.stockItemId, itemNameSnapshot: newItem?.name ?? row.itemNameSnapshot, categorySnapshot: newItem?.category ?? row.categorySnapshot, actualQuantity: actual, deducted, status: "verified", updatedAt: now }).where(eq(bookingStockUsage.id, row.id));
  }
  for (const line of lines.filter(l => !l.usageId && l.quantity > 0)) {
    const [item] = await db.select().from(stockItems).where(eq(stockItems.id, line.stockItemId)).limit(1);
    if (!item) continue;
    const qty = Math.max(0, Math.floor(line.quantity));
    const deducted = isConsumableStockCategory(item.category);
    if (deducted) await adjust(item.id, -qty, bookingId, "verified_extra_usage", now);
    await db.insert(bookingStockUsage).values({ id: crypto.randomUUID(), bookingId, stockItemId: item.id, itemNameSnapshot: item.name, categorySnapshot: item.category, plannedQuantity: 0, actualQuantity: qty, deducted, status: "verified", createdAt: now, updatedAt: now });
  }
}

export async function updateBookingStockQuantities(bookingId: string, lines: Array<{ usageId: string; quantity: number }>) {
  const db = getDb();
  const current = await db.select().from(bookingStockUsage).where(eq(bookingStockUsage.bookingId, bookingId));
  const submitted = new Map(lines.map((line) => [line.usageId, Math.max(0, Math.floor(Number(line.quantity) || 0))]));
  const now = new Date().toISOString();
  for (const row of current) {
    const quantity = submitted.get(row.id);
    if (quantity === undefined || row.status === "cancelled") continue;
    const previous = row.status === "verified" ? (row.actualQuantity ?? row.plannedQuantity) : row.plannedQuantity;
    if (row.deducted && row.stockItemId && quantity !== previous) {
      await adjust(row.stockItemId, previous - quantity, bookingId, "booking_usage_adjustment", now);
    }
    await db.update(bookingStockUsage).set(row.status === "verified" ? { actualQuantity: quantity, updatedAt: now } : { plannedQuantity: quantity, updatedAt: now }).where(eq(bookingStockUsage.id, row.id));
  }
}

async function adjust(itemId: string, delta: number, bookingId: string, reason: string, now: string) {
  const db = getDb();
  const [item] = await db.select().from(stockItems).where(eq(stockItems.id, itemId)).limit(1);
  if (!item || !delta) return;
  const nextQuantity = Math.max(0, item.quantityOnHand + delta);
  const appliedDelta = nextQuantity - item.quantityOnHand;
  if (!appliedDelta) return;
  await db.update(stockItems).set({ quantityOnHand: nextQuantity, updatedAt: now }).where(eq(stockItems.id, itemId));
  await db.insert(stockMovements).values({ id: crypto.randomUUID(), stockItemId: itemId, bookingId, quantityChange: appliedDelta, reason, createdAt: now });
}
