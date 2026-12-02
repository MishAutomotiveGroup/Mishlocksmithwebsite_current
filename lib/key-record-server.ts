import "server-only";

import { env } from "cloudflare:workers";
import type { KeyRecord } from "@/db/schema";
import type { KeyRecordView } from "@/lib/key-records";

type StorageEnv = {
  BUCKET: R2Bucket;
};

export const photoSlots = [
  "car",
  "oem-key",
  "universal-key",
  "obd-location",
  "immobiliser-location",
] as const;

export type PhotoSlot = (typeof photoSlots)[number];

export function getBucket() {
  const bucket = (env as unknown as StorageEnv).BUCKET;
  if (!bucket) throw new Error("Photo storage is unavailable.");
  return bucket;
}

export function photoKeyForSlot(record: KeyRecord, slot: PhotoSlot) {
  if (slot === "car") return record.carPhotoKey;
  if (slot === "oem-key") return record.oemKeyPhotoKey;
  if (slot === "universal-key") return record.universalKeyPhotoKey;
  if (slot === "obd-location") return record.obdLocationPhotoKey;
  return record.immobiliserLocationPhotoKey;
}

export function recordToView(record: KeyRecord): KeyRecordView {
  const version = encodeURIComponent(record.updatedAt);
  const base = `/api/key-records/${encodeURIComponent(record.id)}/photos`;
  return {
    id: record.id,
    make: record.make,
    model: record.model,
    yearFrom: record.yearFrom,
    yearTo: record.yearTo,
    generation: record.generation,
    market: record.market ?? "EU",
    profileName: record.profileName,
    transponderChip: record.transponderChip ?? "",
    frequency: record.frequency ?? "",
    system: record.system ?? "",
    dealerKeyPreparationRequired: record.dealerKeyPreparationRequired,
    remoteFunctionProgramming: (record.remoteFunctionProgramming ?? "") as KeyRecordView["remoteFunctionProgramming"],
    existingKeysEraseAddKey: record.existingKeysEraseAddKey,
    existingKeysEraseAkl: record.existingKeysEraseAkl,
    numberOfKeysAllowed: record.numberOfKeysAllowed,
    obdLocationComments: record.obdLocationComments ?? "",
    immobiliserLocationComments: record.immobiliserLocationComments ?? "",
    transponderClonable: record.transponderClonable,
    powerSupplyRequirement:
      record.powerSupplyRequirement as KeyRecordView["powerSupplyRequirement"],
    aklCompatible: record.aklCompatible,
    addKeyCompatible: record.addKeyCompatible,
    aklPinMethod: record.aklPinMethod as KeyRecordView["aklPinMethod"],
    aklPinSupplier: record.aklPinSupplier ?? "",
    addKeyPinMethod: record.addKeyPinMethod as KeyRecordView["addKeyPinMethod"],
    addKeyPinSupplier: record.addKeyPinSupplier ?? "",
    keyCloning: record.keyCloning,
    keyBlankCode: record.keyBlankCode ?? "",
    keyBlankStockItemId: record.keyBlankStockItemId ?? "",
    lishiStockItemId: record.lishiStockItemId ?? "",
    lishiInStock: record.lishiInStock,
    keyBlanksInStock: record.keyBlanksInStock,
    universalKeyCompatible: record.universalKeyCompatible,
    universalCanSupply: record.universalCanSupply,
    compatibleUniversalKeys: record.compatibleUniversalKeys ?? "",
    universalKeyInStock: record.universalKeyInStock,
    universalKeySupplier: record.universalKeySupplier ?? "",
    universalStockItemId: record.universalStockItemId ?? "",
    oemKeyInStock: record.oemKeyInStock,
    oemKeySupplier: record.oemKeySupplier ?? "",
    aftermarketStockItemId: record.aftermarketStockItemId ?? "",
    aftermarketCanSupply: record.aftermarketCanSupply,
    genuineOemCanSupply: record.genuineOemCanSupply,
    genuineOemKeyInStock: record.genuineOemKeyInStock,
    genuineOemKeySupplier: record.genuineOemKeySupplier ?? "",
    genuineOemStockItemId: record.genuineOemStockItemId ?? "",
    universalLeadTime: record.universalLeadTime ?? record.leadTime ?? "",
    aftermarketLeadTime: record.aftermarketLeadTime ?? record.leadTime ?? "",
    genuineOemLeadTime: record.genuineOemLeadTime ?? "",
    universalDeliveryArrivalTime: record.universalDeliveryArrivalTime ?? "",
    aftermarketDeliveryArrivalTime: record.aftermarketDeliveryArrivalTime ?? "",
    genuineOemDeliveryArrivalTime: record.genuineOemDeliveryArrivalTime ?? "",
    oemPricePence: record.oemPricePence,
    universalPricePence: record.universalPricePence,
    genuineOemPricePence: record.genuineOemPricePence,
    jobMinutes: record.jobMinutes,
    aklJobMinutes: record.aklJobMinutes ?? record.jobMinutes,
    notes: record.notes ?? "",
    carPhotoUrl: record.carPhotoKey ? `${base}/car?v=${version}` : null,
    oemKeyPhotoUrl: record.oemKeyPhotoKey
      ? `${base}/oem-key?v=${version}`
      : null,
    universalKeyPhotoUrl: record.universalKeyPhotoKey
      ? `${base}/universal-key?v=${version}`
      : null,
    obdLocationPhotoUrl: record.obdLocationPhotoKey
      ? `${base}/obd-location?v=${version}`
      : null,
    immobiliserLocationPhotoUrl: record.immobiliserLocationPhotoKey
      ? `${base}/immobiliser-location?v=${version}`
      : null,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

const imageTypes: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

export function validImageFile(value: FormDataEntryValue | null) {
  if (!(value instanceof File) || value.size === 0) return null;
  const extension = imageTypes[value.type];
  if (!extension) throw new Error("Photos must be JPG, PNG, WebP or GIF files.");
  if (value.size > 8 * 1024 * 1024) {
    throw new Error("Each photo must be 8 MB or smaller.");
  }
  return { file: value, extension };
}

export async function storePhoto(
  recordId: string,
  slot: PhotoSlot,
  value: FormDataEntryValue | null,
) {
  const image = validImageFile(value);
  if (!image) return null;
  const key = `key-records/${recordId}/${slot}-${crypto.randomUUID()}.${image.extension}`;
  await getBucket().put(key, image.file.stream(), {
    httpMetadata: { contentType: image.file.type },
  });
  return key;
}

export async function deletePhotos(keys: Array<string | null | undefined>) {
  const present = keys.filter((key): key is string => Boolean(key));
  if (present.length) await getBucket().delete(present);
}
