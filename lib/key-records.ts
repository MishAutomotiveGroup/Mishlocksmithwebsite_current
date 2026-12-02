export type YesNoUnknown = boolean | null;

export type PowerSupplyRequirement =
  | "required"
  | "not_required"
  | "optional"
  | null;

export const pinMethodOptions = [
  "readable_by_autel",
  "purchase_online",
  "not_required",
  "unobtainable",
] as const;

export const vehicleMarketOptions = ["EU", "USA", "MEA", "AUO", "CA", "ASIA"] as const;

export const keyFrequencyOptions = ["315 MHz", "433.92 MHz", "434.79 MHz", "868 MHz", "902 MHz", "915 MHz"] as const;

export type PinMethod = (typeof pinMethodOptions)[number] | null;

export type KeyRecordPayload = {
  make: string;
  model: string;
  yearFrom: number;
  yearTo: number | null;
  generation: string;
  market: string;
  profileName: string;
  transponderChip: string;
  frequency: string;
  system: string;
  dealerKeyPreparationRequired: YesNoUnknown;
  remoteFunctionProgramming: "manual" | "automatic" | "";
  existingKeysEraseAddKey: YesNoUnknown;
  existingKeysEraseAkl: YesNoUnknown;
  numberOfKeysAllowed: number | null;
  obdLocationComments: string;
  immobiliserLocationComments: string;
  transponderClonable: YesNoUnknown;
  powerSupplyRequirement: PowerSupplyRequirement;
  aklCompatible: YesNoUnknown;
  addKeyCompatible: YesNoUnknown;
  aklPinMethod: PinMethod;
  aklPinSupplier: string;
  addKeyPinMethod: PinMethod;
  addKeyPinSupplier: string;
  keyCloning: YesNoUnknown;
  keyBlankCode: string;
  keyBlankStockItemId: string;
  lishiStockItemId: string;
  lishiInStock: YesNoUnknown;
  keyBlanksInStock: YesNoUnknown;
  universalKeyCompatible: YesNoUnknown;
  universalCanSupply: boolean;
  compatibleUniversalKeys: string;
  universalKeyInStock: YesNoUnknown;
  universalKeySupplier: string;
  universalStockItemId: string;
  oemKeyInStock: YesNoUnknown;
  oemKeySupplier: string;
  aftermarketStockItemId: string;
  aftermarketCanSupply: boolean;
  genuineOemCanSupply: boolean;
  genuineOemKeyInStock: YesNoUnknown;
  genuineOemKeySupplier: string;
  genuineOemStockItemId: string;
  universalLeadTime: string;
  aftermarketLeadTime: string;
  genuineOemLeadTime: string;
  universalDeliveryArrivalTime: string;
  aftermarketDeliveryArrivalTime: string;
  genuineOemDeliveryArrivalTime: string;
  oemPricePence: number | null;
  universalPricePence: number | null;
  genuineOemPricePence: number | null;
  jobMinutes: number | null;
  aklJobMinutes: number | null;
  notes: string;
};

export type KeyRecordView = KeyRecordPayload & {
  id: string;
  carPhotoUrl: string | null;
  oemKeyPhotoUrl: string | null;
  universalKeyPhotoUrl: string | null;
  obdLocationPhotoUrl: string | null;
  immobiliserLocationPhotoUrl: string | null;
  createdAt: string;
  updatedAt: string;
  aklCapability?: KeyJobCapabilityView;
  addKeyCapability?: KeyJobCapabilityView;
  quoteOptions?: KeyProfileOptionView[];
};

export type KeyProfileOptionView = {
  keyType: "universal" | "aftermarket" | "oem";
  label: string;
  pricePence: number | null;
  available: boolean;
  leadTime: string;
};

export type KeyJobCapabilityView = {
  compatible: boolean;
  leadTime: string | null;
  allRequiredItemsInStock: boolean;
  missing: string[];
};

export const emptyKeyRecord: KeyRecordPayload = {
  make: "",
  model: "",
  yearFrom: new Date().getFullYear(),
  yearTo: null,
  generation: "",
  market: "EU",
  profileName: "",
  transponderChip: "",
  frequency: "",
  system: "",
  dealerKeyPreparationRequired: null,
  remoteFunctionProgramming: "",
  existingKeysEraseAddKey: null,
  existingKeysEraseAkl: null,
  numberOfKeysAllowed: null,
  obdLocationComments: "",
  immobiliserLocationComments: "",
  transponderClonable: null,
  powerSupplyRequirement: null,
  aklCompatible: null,
  addKeyCompatible: null,
  aklPinMethod: null,
  aklPinSupplier: "",
  addKeyPinMethod: null,
  addKeyPinSupplier: "",
  keyCloning: null,
  keyBlankCode: "",
  keyBlankStockItemId: "",
  lishiStockItemId: "",
  lishiInStock: null,
  keyBlanksInStock: null,
  universalKeyCompatible: null,
  universalCanSupply: false,
  compatibleUniversalKeys: "",
  universalKeyInStock: null,
  universalKeySupplier: "",
  universalStockItemId: "",
  oemKeyInStock: null,
  oemKeySupplier: "",
  aftermarketStockItemId: "",
  aftermarketCanSupply: false,
  genuineOemCanSupply: false,
  genuineOemKeyInStock: null,
  genuineOemKeySupplier: "",
  genuineOemStockItemId: "",
  universalLeadTime: "",
  aftermarketLeadTime: "",
  genuineOemLeadTime: "",
  universalDeliveryArrivalTime: "",
  aftermarketDeliveryArrivalTime: "",
  genuineOemDeliveryArrivalTime: "",
  oemPricePence: null,
  universalPricePence: null,
  genuineOemPricePence: null,
  jobMinutes: null,
  aklJobMinutes: null,
  notes: "",
};

export function formatVehicleYears(yearFrom: number, yearTo: number | null) {
  if (!yearTo || yearTo === yearFrom) return String(yearFrom);
  return `${yearFrom}–${yearTo}`;
}

export function formatPrice(pricePence: number | null) {
  if (pricePence === null) return "Not set";
  return new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: "GBP",
  }).format(pricePence / 100);
}

export function yesNoLabel(value: YesNoUnknown) {
  if (value === true) return "Yes";
  if (value === false) return "No";
  return "Not checked";
}
