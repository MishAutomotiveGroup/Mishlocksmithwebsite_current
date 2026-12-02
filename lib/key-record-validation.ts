import {
  pinMethodOptions,
  type KeyRecordPayload,
  type PinMethod,
  type PowerSupplyRequirement,
  type YesNoUnknown,
  vehicleMarketOptions,
} from "@/lib/key-records";

const MAX_TEXT = 500;

function textValue(value: unknown, field: string, required = false, maxLength = MAX_TEXT) {
  if (typeof value !== "string") {
    if (required) throw new Error(`${field} is required.`);
    return "";
  }
  const cleaned = value.trim();
  if (required && !cleaned) throw new Error(`${field} is required.`);
  if (cleaned.length > maxLength) throw new Error(`${field} is too long.`);
  return cleaned;
}

function booleanValue(value: unknown, field: string): YesNoUnknown {
  if (value === true || value === false || value === null) return value;
  throw new Error(`${field} must be yes, no or not checked.`);
}

function pinMethodValue(value: unknown, field: string): PinMethod {
  if (value === null) return null;
  if (
    typeof value === "string" &&
    (pinMethodOptions as readonly string[]).includes(value)
  ) {
    return value as PinMethod;
  }
  throw new Error(`${field} is invalid.`);
}

function powerSupplyValue(value: unknown): PowerSupplyRequirement {
  if (value === null) return null;
  if (value === "required" || value === "not_required" || value === "optional") return value;
  throw new Error("Power supply requirement is invalid.");
}

function yearValue(value: unknown, field: string, required: boolean) {
  if (value === null && !required) return null;
  if (!Number.isInteger(value)) throw new Error(`${field} must be a whole year.`);
  const year = value as number;
  const maxYear = new Date().getFullYear() + 3;
  if (year < 1886 || year > maxYear) {
    throw new Error(`${field} must be between 1886 and ${maxYear}.`);
  }
  return year;
}

function priceValue(value: unknown, field: string) {
  if (value === null) return null;
  if (!Number.isInteger(value) || (value as number) < 0 || (value as number) > 10_000_000) {
    throw new Error(`${field} is invalid.`);
  }
  return value as number;
}

function minutesValue(value: unknown) {
  if (value === null) return null;
  if (!Number.isInteger(value) || (value as number) < 1 || (value as number) > 480) {
    throw new Error("Job time must be between 1 and 480 minutes.");
  }
  return value as number;
}

function marketValue(value: unknown) {
  const market = typeof value === "string" ? value.trim().toUpperCase() : "EU";
  if (!(vehicleMarketOptions as readonly string[]).includes(market)) throw new Error("Select a valid vehicle market.");
  return market;
}

function timeValue(value: unknown, field: string) {
  const time=textValue(value,field);
  if(time&&!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new Error(`${field} must be a valid time.`);
  return time;
}

function numberOfKeysValue(value: unknown) {
  if (value === null || value === undefined || value === "") return null;
  const number = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(number) || number < 1 || number > 20) throw new Error("Number of keys allowed must be between 1 and 20.");
  return number;
}

function remoteProgrammingValue(value: unknown): "manual" | "automatic" | "" {
  if (value === undefined || value === "") return "";
  if (value === "manual" || value === "automatic") return value;
  throw new Error("Remote function programming must be Manual or Automatic.");
}

export function parseKeyRecordPayload(input: unknown): KeyRecordPayload {
  if (!input || typeof input !== "object") throw new Error("Record details are missing.");
  const value = input as Record<string, unknown>;
  const yearFrom = yearValue(value.yearFrom, "Start year", true) as number;
  const yearTo = yearValue(value.yearTo, "End year", false);
  if (yearTo !== null && yearTo < yearFrom) {
    throw new Error("End year cannot be earlier than start year.");
  }

  const aklPinMethod = pinMethodValue(value.aklPinMethod, "AKL PIN method");
  const addKeyPinMethod = pinMethodValue(value.addKeyPinMethod, "Add-key PIN method");
  const aklPinSupplier = textValue(value.aklPinSupplier, "AKL PIN supplier");
  const addKeyPinSupplier = textValue(value.addKeyPinSupplier, "Add-key PIN supplier");
  return {
    make: textValue(value.make, "Make", true),
    model: textValue(value.model, "Model", true),
    yearFrom,
    yearTo,
    generation: textValue(value.generation, "Generation", true),
    market: marketValue(value.market),
    profileName: textValue(value.profileName, "OEM key profile name", true),
    transponderChip: textValue(value.transponderChip, "Transponder chip"),
    frequency: textValue(value.frequency, "Frequency"),
    system: textValue(value.system, "System"),
    dealerKeyPreparationRequired: value.dealerKeyPreparationRequired === undefined ? null : booleanValue(value.dealerKeyPreparationRequired, "Dealer key preparation required"),
    remoteFunctionProgramming: remoteProgrammingValue(value.remoteFunctionProgramming),
    existingKeysEraseAddKey: value.existingKeysEraseAddKey === undefined ? null : booleanValue(value.existingKeysEraseAddKey, "Add-key existing keys erase"),
    existingKeysEraseAkl: value.existingKeysEraseAkl === undefined ? null : booleanValue(value.existingKeysEraseAkl, "AKL existing keys erase"),
    numberOfKeysAllowed: numberOfKeysValue(value.numberOfKeysAllowed),
    obdLocationComments: textValue(value.obdLocationComments, "OBD location comments", false, 2000),
    immobiliserLocationComments: textValue(value.immobiliserLocationComments, "Immobiliser location comments", false, 2000),
    transponderClonable: booleanValue(value.transponderClonable, "Transponder clonable"),
    powerSupplyRequirement: powerSupplyValue(value.powerSupplyRequirement),
    aklCompatible: booleanValue(value.aklCompatible, "AKL compatible"),
    addKeyCompatible: booleanValue(value.addKeyCompatible, "Add key compatible"),
    aklPinMethod,
    aklPinSupplier,
    addKeyPinMethod,
    addKeyPinSupplier,
    keyCloning: booleanValue(value.keyCloning, "Remote button cloning"),
    keyBlankCode: textValue(value.keyBlankCode, "Key blank code"),
    keyBlankStockItemId: textValue(value.keyBlankStockItemId,"Key blank stock product"),
    lishiStockItemId: textValue(value.lishiStockItemId,"Lishi stock product"),
    lishiInStock: booleanValue(value.lishiInStock, "Lishi in stock"),
    keyBlanksInStock: booleanValue(value.keyBlanksInStock, "Key blanks in stock"),
    universalKeyCompatible: booleanValue(value.universalKeyCompatible, "Universal key compatible"),
    universalCanSupply: booleanValue(value.universalCanSupply, "Universal key supply") === true,
    compatibleUniversalKeys: textValue(value.compatibleUniversalKeys, "Compatible universal keys"),
    universalKeyInStock: booleanValue(value.universalKeyInStock, "Universal key in stock"),
    universalKeySupplier: textValue(value.universalKeySupplier, "Universal key supplier"),
    universalStockItemId: textValue(value.universalStockItemId,"Universal stock product"),
    oemKeyInStock: booleanValue(value.oemKeyInStock, "Aftermarket key in stock"),
    oemKeySupplier: textValue(value.oemKeySupplier, "Aftermarket key supplier"),
    aftermarketStockItemId: textValue(value.aftermarketStockItemId,"Aftermarket stock product"),
    aftermarketCanSupply: booleanValue(value.aftermarketCanSupply, "Aftermarket key supply") === true,
    genuineOemCanSupply: booleanValue(value.genuineOemCanSupply, "OEM key supply") === true,
    genuineOemKeyInStock: booleanValue(value.genuineOemKeyInStock, "OEM key in stock"),
    genuineOemKeySupplier: textValue(value.genuineOemKeySupplier, "OEM key supplier"),
    genuineOemStockItemId: textValue(value.genuineOemStockItemId,"OEM stock product"),
    universalLeadTime: textValue(value.universalLeadTime, "Universal remote lead time"),
    aftermarketLeadTime: textValue(value.aftermarketLeadTime, "Aftermarket remote lead time"),
    genuineOemLeadTime: textValue(value.genuineOemLeadTime, "OEM remote lead time"),
    universalDeliveryArrivalTime: timeValue(value.universalDeliveryArrivalTime,"Universal delivery arrival time"),
    aftermarketDeliveryArrivalTime: timeValue(value.aftermarketDeliveryArrivalTime,"Aftermarket delivery arrival time"),
    genuineOemDeliveryArrivalTime: timeValue(value.genuineOemDeliveryArrivalTime,"OEM delivery arrival time"),
    oemPricePence: priceValue(value.oemPricePence, "Aftermarket key price"),
    universalPricePence: priceValue(value.universalPricePence, "Universal key price"),
    genuineOemPricePence: priceValue(value.genuineOemPricePence, "OEM key price"),
    jobMinutes: minutesValue(value.jobMinutes),
    aklJobMinutes: minutesValue(value.aklJobMinutes),
    notes: textValue(value.notes, "Notes"),
  };
}
