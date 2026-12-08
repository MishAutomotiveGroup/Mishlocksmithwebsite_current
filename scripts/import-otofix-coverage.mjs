import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const functions = ["all_keys_lost", "add_key", "read_password", "remote_learning"];
const methods = ["OBD", "Bench or boot method"];
const markets = new Set([null, "EU", "OT/EU"]);
const datedRanges = new Set(["range", "single", "open_start", "open_end"]);
const referenceOperations = ["akl", "addKey", "readPassword", "remoteLearning"];
const referenceMethods = ["obd", "bench"];
const referenceStatuses = new Map([
  ["full", "Yes"],
  ["partial", "Partially"],
  ["not_required", "Not required"],
  ["incompatible", "Incompatible"],
  ["unknown", null],
]);
const makeAliases = { alfa: "alfaromeo", fordeu: "ford", mercedesbenzld: "mercedesbenz", opel: "vauxhall", ssangyong: "kgm" };
const modelAliases = {
  ford: { "focus cabriolet": "Focus CC", "ka plus": "Ka+" },
  mercedesbenz: { a: "A-Class", b: "B-Class", c: "C-Class", e: "E-Class", g: "G-Class", s: "S-Class", glk: "GLK-Class", "gl/gls": "GLS (GL-Class)", "m/ml/gle": "GLE (ML-Class)" },
  nissan: { "juke(2wd)": "Juke", "juke(4wd)": "Juke", "nv200 (euro product)": "NV200" },
  toyota: { "86": "GT86" },
};

function nameKey(name) {
  return name.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]/g, "");
}

function matchModel(make, model) {
  const label = model.toLowerCase().trim();
  const alias = modelAliases[make]?.[label];
  if (alias) return { model: nameKey(alias) };

  if (make === "vauxhall") {
    const match = /^(agila|astra|combo|corsa|frontera|meriva|mokka|movano|omega|vivaro|zafira) ([a-z])$/i.exec(model);
    if (match) return { model: nameKey(match[1]), generation: match[2].toUpperCase() };
  }
  if (make === "renault") {
    const match = /^(clio|espace|laguna|master|megane|scenic|captur|kangoo|trafic|twingo) (iii|iv|ii|v|i)(?: ph [12]| campus)?$/i.exec(model);
    if (match) {
      const number = ["i", "ii", "iii", "iv", "v"].indexOf(match[2].toLowerCase()) + 1;
      return { model: nameKey(match[1]), generation: `MK${number}` };
    }
  }
  if (make === "hyundai" || make === "kia") {
    const match = /^(.+?)\s*\(([a-z][a-z0-9]{1,4})\)$/i.exec(model);
    if (match) return { model: nameKey(match[1]), variant: match[2].toUpperCase() };
  }
  return { model: nameKey(model) };
}

function getMethodStatus(values, method) {
  if (values.includes(`${method} supported on all applicable models`)) return "Yes";
  if (values.includes(`${method} supported on some applicable models`)) return "Partially";
  if (values.includes("Not required")) return "Not required";
  if (values.includes("Not supported")) return "Uncompatible";
  return null;
}

function monthIndex(year, month) {
  return year * 12 + month - 1;
}

function generationTokens(name) {
  return name.toUpperCase().match(/[A-Z0-9]+/g) ?? [];
}

function summarise(records, start, end, column) {
  const statuses = new Set();
  let complete = true;

  for (let month = start; month <= end; month += 1) {
    const applicable = records.filter((record) => record.start <= month && month <= record.end);
    const monthStatuses = applicable.map((record) => record.statuses[column]);
    if (!monthStatuses.length || monthStatuses.includes(null)) complete = false;
    for (const status of monthStatuses) if (status) statuses.add(status);
  }

  if (statuses.has("Partially")) return "Partially";
  if (statuses.has("Yes")) return complete && statuses.size === 1 ? "Yes" : "Partially";
  if (complete && statuses.size === 1) return [...statuses][0];
  return null;
}

export function buildCoverage(rows, catalogue) {
  if (!rows.length || rows.some((row) => row.tool !== "OTOFIX IM1" || row.source_product !== "IM1(IMMO)")) {
    throw new Error("Expected an OTOFIX IM1 immobilizer coverage export.");
  }

  const byModel = new Map();
  for (const row of rows) {
    if (!markets.has(row.market_code) || row.year_parse_status === "unparsed") continue;
    if (row.review_flags.includes("system_needs_review")) continue;

    const sourceMake = nameKey(row.manufacturer);
    const make = makeAliases[sourceMake] ?? sourceMake;
    const match = matchModel(make, row.model);
    const dated = datedRanges.has(row.year_parse_status);
    if (!dated && !match.variant && !match.generation) continue;

    const key = `${make}:${match.model}`;
    const records = byModel.get(key) ?? [];
    records.push({
      ...match,
      dated,
      start: row.year_from === null ? -Infinity : monthIndex(row.year_from, row.month_from ?? 1),
      end: row.year_to === null ? Infinity : monthIndex(row.year_to, row.month_to ?? 12),
      statuses: functions.flatMap((operation) => methods.map((method) => getMethodStatus(row[operation], method))),
    });
    byModel.set(key, records);
  }

  const coverage = {};
  const sourceYear = Math.max(...rows.map((row) => Number(row.date_extracted.slice(0, 4))));
  for (const make of catalogue.makes) {
    for (const model of make.models) {
      const makeName = nameKey(make.name);
      const candidates = byModel.get(`${makeAliases[makeName] ?? makeName}:${nameKey(model.name)}`);
      if (!candidates) continue;
      const modelTokens = new Set(model.generations.flatMap((generation) => generationTokens(generation.name)));
      for (const generation of model.generations) {
        const tokens = generationTokens(generation.name);
        const records = candidates.filter((record) => {
          if (record.generation) return tokens.includes(record.generation);
          if (record.variant && modelTokens.has(record.variant)) return tokens.includes(record.variant);
          return record.dated;
        });
        const start = monthIndex(generation.yearFrom, 1);
        const end = monthIndex(generation.yearTo ?? sourceYear, 12);
        const statuses = functions.flatMap((_, index) => methods.map((_, method) => summarise(records, start, end, index * methods.length + method)));
        const id = [make.name, model.name, generation.yearFrom, generation.yearTo ?? "present", generation.name].join("::");
        if (statuses.some(Boolean)) coverage[id] = statuses;
      }
    }
  }
  return coverage;
}

export function importReferenceCoverage(rows, catalogue) {
  const catalogueIds = new Set(catalogue.makes.flatMap((make) =>
    make.models.flatMap((model) => model.generations.map((generation) =>
      [make.name, model.name, generation.yearFrom, generation.yearTo ?? "present", generation.name].join("::"),
    )),
  ));
  const coverage = {};
  for (const row of rows) {
    const id = [row.make, row.model, row.yearFrom, row.yearTo ?? "present", row.generation].join("::");
    if (!catalogueIds.delete(id)) throw new Error(`Unknown or duplicate vehicle generation: ${id}`);

    const statuses = referenceOperations.flatMap((operation) => referenceMethods.map((method) => {
      const status = row.otofixIm1Reference?.[operation]?.[method];
      if (!referenceStatuses.has(status)) throw new Error(`Invalid ${operation}.${method} status for ${id}: ${status}`);
      return referenceStatuses.get(status);
    }));
    if (statuses.some(Boolean)) coverage[id] = statuses;
  }
  if (catalogueIds.size) throw new Error(`Reference is missing ${catalogueIds.size} vehicle generations.`);
  return coverage;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const input = process.argv[2];
  if (!input) throw new Error("Pass the path to an OTOFIX IM1 reference or raw coverage JSON file.");
  const rows = JSON.parse(readFileSync(input, "utf8").replace(/^\uFEFF/, ""));
  const catalogue = JSON.parse(readFileSync(new URL("../content/vehicleGenerations.json", import.meta.url), "utf8"));
  const coverage = rows[0]?.otofixIm1Reference
    ? importReferenceCoverage(rows, catalogue)
    : buildCoverage(rows, catalogue);
  const entries = Object.entries(coverage).map(([id, statuses]) => `    ${JSON.stringify(id)}: ${JSON.stringify(statuses)}`);
  const output = `{\n  "source": "OTOFIX IM1",\n  "coverage": {\n${entries.join(",\n")}\n  }\n}\n`;
  writeFileSync(new URL("../content/otofix-im1-coverage.json", import.meta.url), output);
  console.log(`Imported ${entries.length} vehicle generations from ${rows.length} source records.`);
}
