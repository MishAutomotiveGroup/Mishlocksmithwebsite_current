import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const fields = ["transponder", "blade", "battery", "frequency"];
const notes = {
  assigned: "",
  multiple_values: "Multiple variants",
  partial_year_coverage: "Partial year coverage",
  other_market_only: "Other markets only",
  no_spec_in_source: "",
  no_matching_vehicle_year: "",
};

function vehicleId({ make, model, generation, yearFrom, yearTo }) {
  return [make, model, yearFrom, yearTo ?? "present", generation].join("::");
}

function describeVariant(variant, record) {
  const yearRanges = new Set(variant.sources.map(({ yearFrom, yearTo }) =>
    yearFrom === yearTo ? String(yearFrom) : `${yearFrom}–${yearTo}`,
  ));
  const coversGeneration = variant.sources.some(({ yearFrom, yearTo }) =>
    yearFrom === record.yearFrom && yearTo === record.yearTo,
  );
  const market = {
    uk_or_europe: "UK/Europe",
    market_unspecified: "Market unspecified",
    other_market: [...new Set(variant.sources.map(({ marketLabel }) => marketLabel).filter(Boolean))].join(", ") || "Other market",
  }[variant.market];
  return {
    value: variant.value,
    detail: [coversGeneration ? "" : [...yearRanges].join(", "), market].filter(Boolean).join(" · "),
  };
}

const inputDirectory = process.argv[2];
if (!inputDirectory) throw new Error("Pass the directory containing the four mish-deployed specification exports.");

const catalogue = JSON.parse(readFileSync(new URL("../content/vehicleGenerations.json", import.meta.url), "utf8"));
const catalogueIds = catalogue.makes.flatMap((make) =>
  make.models.flatMap((model) => model.generations.map((generation) =>
    vehicleId({ ...generation, make: make.name, model: model.name, generation: generation.name }),
  )),
);
const specifications = new Map(catalogueIds.map((id) => [id, {}]));
if (specifications.size !== catalogueIds.length) throw new Error("The catalogue contains duplicate vehicle generations.");

for (const field of fields) {
  const { field: exportedField, records } = JSON.parse(
    readFileSync(join(inputDirectory, `mish-deployed-${field}.json`), "utf8").replace(/^\uFEFF/, ""),
  );
  if (exportedField !== field) throw new Error(`Expected a ${field} export, got ${exportedField}.`);
  const remaining = new Set(catalogueIds);

  for (const record of records) {
    const id = vehicleId(record);
    if (!remaining.delete(id)) throw new Error(`Unknown or duplicate ${field} vehicle generation: ${id}`);
    if (!Object.hasOwn(notes, record.status)) throw new Error(`Unknown ${field} status for ${id}: ${record.status}`);
    const variants = record.variants ?? [];
    const assigned = record[field];
    const options = assigned
      ? [{ value: assigned }, ...variants.filter(({ value, market }) =>
        value !== assigned && market === "other_market",
      ).map((variant) => describeVariant(variant, record))]
      : variants.map((variant) => describeVariant(variant, record));
    if (options.length) specifications.get(id)[field] = { options, note: notes[record.status] };
  }

  if (remaining.size) throw new Error(`The ${field} export is missing ${remaining.size} vehicle generations.`);
}

const rows = [...specifications].filter(([, specs]) => Object.keys(specs).length);
const entries = rows.map(([id, specs]) => `  ${JSON.stringify(id)}: ${JSON.stringify(specs)}`);
writeFileSync(new URL("../content/vehicle-key-specifications.json", import.meta.url), `{\n${entries.join(",\n")}\n}\n`);
console.log(`Matched all four exports to ${catalogueIds.length} vehicle generations. ${rows.length} have reported specifications.`);
