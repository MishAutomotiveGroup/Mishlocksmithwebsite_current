function vehicleSlug(value: string) {
  return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, "-");
}

export function carKeyHelperUrl(vehicle: { make: string; model: string; yearFrom: number }, searchedYear?: number | null) {
  const year = searchedYear ?? vehicle.yearFrom;
  return `https://www.carkeyhelper.com/keys/${vehicleSlug(vehicle.make)}/${vehicleSlug(vehicle.model)}/${year}?market=eu`;
}
