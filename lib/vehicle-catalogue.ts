import catalogue from "@/content/vehicleGenerations.json";

export type VehicleCatalogueOption = {
  id: string;
  make: string;
  model: string;
  yearFrom: number;
  yearTo: number | null;
  generation: string;
};

function optionId(option: Omit<VehicleCatalogueOption, "id">) {
  return [
    option.make,
    option.model,
    option.yearFrom,
    option.yearTo ?? "present",
    option.generation,
  ].join("::");
}

export const vehicleCatalogueOptions: VehicleCatalogueOption[] = catalogue.makes.flatMap((make) => (
  make.models.flatMap((model) => (
    model.generations.map((generation) => {
      const option = {
        make: make.name,
        model: model.name,
        yearFrom: generation.yearFrom,
        yearTo: generation.yearTo,
        generation: generation.name,
      };

      return {
        id: optionId(option),
        ...option,
      };
    })
  ))
));

const optionsById = new Map(vehicleCatalogueOptions.map((option) => [option.id, option]));

export function findVehicleCatalogueOption(id: string) {
  return optionsById.get(id) ?? null;
}

export function normaliseVehicleName(value: string) {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\bmark\b/g, "mk")
    .replace(/\bmk\s*iv\b/g, "mk4")
    .replace(/\bmk\s*iii\b/g, "mk3")
    .replace(/\bmk\s*ii\b/g, "mk2")
    .replace(/\bmk\s*i\b/g, "mk1")
    .replace(/[^a-z0-9]+/g, "");
}

export function normaliseVehicleMake(value: string) {
  const normalised = normaliseVehicleName(value);
  if (normalised === "opel" || normalised === "vauxhall") return "vauxhall";
  if (normalised === "kgm" || normalised === "ssangyong") return "kgm";
  if (normalised === "ds" || normalised === "dsautomobiles") return "ds";
  return normalised;
}
