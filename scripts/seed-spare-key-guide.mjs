import { readFile } from "node:fs/promises";
import { Client } from "pg";
import { supabaseCa } from "../db/supabase-ca.ts";

const researchedOn = "2026-12-05";
const sources = {
  clinic: "https://thecarkeyclinic.co.uk/car-key-prices/",
  keymotive: "https://key-motive.co.uk/guides/spare-key-cost.php",
  scarborough: "https://www.scarboroughautolocksmith.co.uk/guides/spare-car-key-cost",
  rgr: "https://rgrcarkeys.co.uk/car-key-prices",
  tesla: "https://shop.tesla.com/en_gb/product/key-card",
  london: "https://sparekeyfob.com/london",
};

// Prices published for spare remote keys, except where the key variant is stated.
const clinicExamples = [
  ["Audi", "Q7", 2005, 2013, 270],
  ["BMW", "7 Series", 2015, 2020, 245],
  ["BMW", "7 Series", 2003, 2009, 195],
  ["Citroën", "Berlingo", 2009, 2017, 170],
  ["Ford", "Fiesta", 2009, 2016, 175],
  ["Ford", "Focus", 2009, 2015, 175],
  ["Ford", "Kuga", 2011, 2016, 175, "proximity"],
  ["Ford", "Transit", 2007, 2014, 160, "manual"],
  ["Ford", "Transit Custom", 2012, 2016, 170],
  ["Honda", "Civic", 2015, 2017, 225],
  ["Honda", "CR-V", 2010, 2013, 195],
  ["Hyundai", "Getz", 2002, 2011, 140, "manual"],
  ["Land Rover", "Range Rover Sport", 2018, 2020, 595],
  ["Mercedes-Benz", "Sprinter", 2005, 2015, 180],
  ["Mercedes-Benz", "A-Class", 2011, 2013, 180],
];

// Keymotive publishes its figures before VAT.
const keymotiveExamples = [
  ["Ford", "Fiesta", 2017, 130, "1.0 EcoBoost"],
  ["Ford", "Focus", 2019, 190, "keyless"],
  ["Vauxhall", "Corsa", 2020, 160, "from a working key"],
  ["Volkswagen", "Golf", 2017, 180, "Mk7 keyless", "Mk7 (Type 5G)"],
  ["Volkswagen", "Polo", 2018, 130, "flip key"],
  ["BMW", "1 Series", 2018, 240, "display key"],
  ["BMW", "3 Series", 2020, 260, "Comfort Access"],
  ["Mercedes-Benz", "A-Class", 2019, 220, "spare key"],
  ["Toyota", "Yaris", 2017, 160, "keyless"],
  ["Toyota", "Corolla", 2019, 190, "hybrid"],
  ["Hyundai", "i20", 2021, 160, "spare key"],
  ["Kia", "Sportage", 2020, 180, "smart key"],
  ["Land Rover", "Range Rover Evoque", 2019, 280, "spare key"],
  ["Ford", "Transit", 2018, 150, "commercial flip key"],
];

const makeRanges = {
  Audi: [[155, 210], [260, 340], [340, 450]],
  BMW: [[145, 195], [245, 320], [320, 450]],
  Citroën: [[95, 150], [170, 230], [240, 300]],
  Ford: [[85, 135], [155, 190], [220, 290]],
  "Mercedes-Benz": [[160, 220], [275, 350], [360, 490]],
  Nissan: [[90, 140], [165, 225], [245, 310]],
  Peugeot: [[95, 150], [170, 230], [240, 300]],
  Suzuki: [[90, 135], [145, 195], [195, 260]],
  Toyota: [[95, 145], [170, 230], [250, 320]],
  Vauxhall: [[85, 130], [150, 190], [210, 280]],
  Volkswagen: [[95, 145], [165, 220], [260, 340]],
};

const groupPriceMakes = new Set(["Abarth", "Alfa Romeo", "DS", "Fiat", "Honda", "Isuzu", "Mazda", "Renault", "Smart"]);
const makeAliases = { opel: "vauxhall", kgm: "ssangyong" };

const readJson = async (path) => JSON.parse(await readFile(new URL(path, import.meta.url), "utf8"));
const normalise = (name) => name.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]/g, "");
const modelKey = (make, model) => `${make}:${normalise(model)}`;
const listings = (await readJson("../content/spare-key-model-prices.json"))
  .map(([brand, slug, model, keyType, price]) => ({ brand, slug, model, keyType, price }));
const modelPrices = new Map(listings.map((listing) => [modelKey(normalise(listing.brand), listing.model), listing]));
const listingsByMake = Map.groupBy(listings, ({ brand }) => normalise(brand));
const catalogue = await readJson("../content/vehicleGenerations.json");

function evidence(kind, source, note, lowPence, highPence = null) {
  return {
    spare_price_pence: highPence === null ? lowPence : Math.round((lowPence + highPence) / 2),
    source_low_pence: lowPence,
    source_high_pence: highPence,
    evidence: kind,
    source_url: source,
    source_note: note,
    researched_on: researchedOn,
  };
}

function band(kind, source, note, [low, high]) {
  return evidence(kind, source, note, low * 100, high * 100);
}

function bestGeneration(generations, from, to, name) {
  if (name) return generations.find((generation) => generation.name === name &&
    generation.yearFrom <= from && (generation.yearTo ?? Infinity) >= to);

  const candidates = generations.map((generation) => ({
    generation,
    years: Math.min(generation.yearTo ?? Infinity, to) - Math.max(generation.yearFrom, from) + 1,
  })).filter(({ years }) => years > 0).sort((first, second) => second.years - first.years);
  return candidates[0]?.years === candidates[1]?.years ? undefined : candidates[0]?.generation;
}

const modelYearPrices = new Map();
function recordExample(makeName, modelName, from, to, price, source, note, generationName) {
  const make = catalogue.makes.find(({ name }) => name === makeName);
  const model = make?.models.find(({ name }) => normalise(name) === normalise(modelName));
  const generation = bestGeneration(model?.generations ?? [], from, to, generationName);
  if (!generation) return;
  modelYearPrices.set(generation, evidence("model_year_example", source, note, price, price));
}

for (const [make, model, from, to, price, key = "remote"] of clinicExamples) {
  recordExample(make, model, from, to, price * 100, sources.clinic,
    `Published ${key} spare example for ${from}–${to}, assigned to the generation with the greatest year overlap.`);
}
for (const [make, model, year, price, variant, generationName] of keymotiveExamples) {
  recordExample(make, model, year, year, price * 120, sources.keymotive,
    `Published ${year} example (${variant}), adjusted from the advertised ex-VAT price at 20%.`, generationName);
}

function teslaPrice(model, year) {
  const cardCompatible = /^Model [3Y]( |$)/.test(model) ||
    (/^Model [SX]( |$)/.test(model) && year >= 2021);
  if (cardCompatible) {
    return evidence("manufacturer_price", sources.tesla,
      "Tesla UK price for two backup cards. Owner pairing with a working key. Availability may vary.", 3000, 3000);
  }
  if (/^Model [SX]( |$)|^Roadster$/.test(model)) {
    const [slug, price] = model.startsWith("Model S") ? ["model-s", 280]
      : model.startsWith("Model X") ? ["model-x", 300] : ["roadster", 240];
    return evidence("model_starting_price", `${sources.london}/tesla/${slug}-spare-key-fob`,
      "Advertised Tesla fob starting price. Check generation compatibility and fitting.", price * 100);
  }
}

function makeBenchmark(make, year) {
  const comparableMake = make === "Opel" ? "Vauxhall" : make;
  const ranges = makeRanges[comparableMake];
  if (ranges) {
    const tier = year < 2005 ? 0 : year < 2019 ? 1 : 2;
    return band("make_benchmark", sources.scarborough,
      `${comparableMake} ${["basic", "remote", "proximity"][tier]} benchmark. Key type inferred from generation start year.`, ranges[tier]);
  }
  if (make === "SEAT" || make === "Škoda") {
    return band("make_benchmark", sources.rgr,
      "RGR VAG spare-key starts, adjusted for VAT. The latest published band is also used as a proxy for newer vehicles.",
      year < 2006 ? [180, 180] : year < 2012 ? [204, 300] : [312, 432]);
  }
  if (make === "MINI" && year >= 2000 && year <= 2020) {
    const pounds = year < 2005 ? 150 : year < 2007 ? 180 : year < 2010 ? 190 : 300;
    return evidence("make_benchmark", sources.rgr, "RGR BMW/MINI spare-key starting price with VAT added.", pounds * 120);
  }
  if ((make === "Jaguar" || make === "Land Rover") && year >= 2004 && year <= 2020) {
    const pounds = year < 2008 ? 150 : year < 2011 ? 220 : 300;
    return evidence("make_benchmark", sources.rgr, "RGR Jaguar/Land Rover spare-key starting price with VAT added.", pounds * 120);
  }
  if (groupPriceMakes.has(make) && year >= 2000 && year <= 2020) {
    return band("make_benchmark", sources.rgr,
      "Published spare-key starts for the provider's make group, with VAT added. Related makes use the same group.",
      year < 2012 ? [180, 180] : [192, 264]);
  }
}

function listedMakeBenchmark(makeSlug) {
  const related = listingsByMake.get(makeAliases[makeSlug] ?? makeSlug);
  if (!related || related.length < 3) return;
  const starts = related.map(({ price }) => price).sort((first, second) => first - second);
  return band("make_benchmark", `${sources.london}/${related[0].brand}`,
    "Middle half of the provider's same-make model starting prices. The vehicle model or generation needs a quote.",
    [starts[Math.floor((starts.length - 1) * 0.25)], starts[Math.ceil((starts.length - 1) * 0.75)]]);
}

function marketBenchmark(year) {
  if (year < 1995) {
    return band("market_benchmark", sources.scarborough,
      "Classic plain-cut UK key benchmark. Specialist blanks and alarm remotes can cost more.", [45, 80]);
  }
  if (year < 2005) {
    return band("market_benchmark", sources.keymotive,
      "Older UK basic spare benchmark with VAT added. Key type inferred from the start year.", [108, 168]);
  }
  if (year < 2019) {
    return band("market_benchmark", sources.keymotive,
      "UK spare remote benchmark with VAT added. Key type inferred from the start year.", [156, 216]);
  }
  return band("market_benchmark", sources.keymotive,
    "UK spare proximity benchmark with VAT added. Key type inferred from the start year.", [216, 336]);
}

function priceFor(make, model, generation) {
  const year = generation.yearFrom;
  const example = modelYearPrices.get(generation);
  if (example) return example;
  if (make === "Tesla") return teslaPrice(model, year) ?? marketBenchmark(year);

  const makeSlug = normalise(make);
  const listing = modelPrices.get(modelKey(makeAliases[makeSlug] ?? makeSlug, model));
  if (listing && year >= 2005) {
    return evidence("model_starting_price", `${sources.london}/${listing.brand}/${listing.slug}-spare-key-fob`,
      `Advertised ${listing.keyType.toLowerCase()} starting price for the model. Exact vehicle generation and final price require confirmation.`,
      listing.price * 100);
  }
  if (year >= 1995) {
    return makeBenchmark(make, year) ?? (year >= 2005 ? listedMakeBenchmark(makeSlug) : undefined) ?? marketBenchmark(year);
  }
  return marketBenchmark(year);
}

const rows = catalogue.makes.flatMap((make) => make.models.flatMap((model) => model.generations.map((generation) => ({
  vehicle_generation_id: [make.name, model.name, generation.yearFrom, generation.yearTo ?? "present", generation.name].join("::"),
  make: make.name,
  model: model.name,
  generation: generation.name,
  year_from: generation.yearFrom,
  year_to: generation.yearTo,
  ...priceFor(make.name, model.name, generation),
}))));
const ids = rows.map(({ vehicle_generation_id }) => vehicle_generation_id);
if (new Set(ids).size !== ids.length || rows.some((row) => !Number.isInteger(row.spare_price_pence) || row.spare_price_pence <= 0)) {
  throw new Error("Each unique catalogue generation must have a positive whole-pence guide price.");
}

async function verifyRows(client) {
  const coverage = await client.query(`
    select count(*)::int as rows,
      count(*) filter (where vehicle_generation_id = any($1::text[]))::int as matching
    from mish.spare_key_guide_prices
  `, [ids]);
  if (coverage.rows[0].matching !== rows.length) throw new Error("The database is missing catalogue generation IDs.");
  const summary = await client.query(`
    select evidence, count(*)::int as generations
    from mish.spare_key_guide_prices
    where vehicle_generation_id = any($1::text[])
    group by evidence order by evidence
  `, [ids]);
  console.log(JSON.stringify({ ...coverage.rows[0], expected: rows.length, evidence: summary.rows }, null, 2));
}

async function applyRows(client) {
  const migration = await readFile(new URL("../drizzle-postgres/0001_spare_key_guide_prices.sql", import.meta.url), "utf8");
  await client.query("begin");
  await client.query("select pg_advisory_xact_lock(hashtext('mish.spare_key_guide_prices.seed'))");
  const table = await client.query("select to_regclass('mish.spare_key_guide_prices') as name");
  if (!table.rows[0].name) await client.query(migration);
  const insert = await client.query(`
    insert into mish.spare_key_guide_prices
      (vehicle_generation_id, make, model, generation, year_from, year_to, spare_price_pence,
       source_low_pence, source_high_pence, evidence, source_url, source_note, researched_on)
    select * from jsonb_to_recordset($1::jsonb) as guide
      (vehicle_generation_id text, make text, model text, generation text, year_from integer, year_to integer,
       spare_price_pence integer, source_low_pence integer, source_high_pence integer, evidence text,
       source_url text, source_note text, researched_on date)
    on conflict (vehicle_generation_id) do nothing
  `, [JSON.stringify(rows)]);
  await verifyRows(client);
  await client.query("commit");
  console.log(`Inserted ${insert.rowCount} guide prices.`);
}

const [mode] = process.argv.slice(2);
if (mode === "--ids") {
  console.log(JSON.stringify(ids));
} else if (mode === "--apply" || mode === "--verify") {
  if (!process.env.SUPABASE_DATABASE_URL) throw new Error("Set SUPABASE_DATABASE_URL for the website database.");
  const url = new URL(process.env.SUPABASE_DATABASE_URL);
  if (!url.hostname.endsWith(".pooler.supabase.com") || !process.env.SUPABASE_PROJECT_REF ||
      !decodeURIComponent(url.username).endsWith(`.${process.env.SUPABASE_PROJECT_REF}`)) {
    throw new Error("The database connection must match the configured website Supabase project.");
  }
  const client = new Client({
    host: url.hostname,
    port: Number(url.port || 5432),
    user: decodeURIComponent(url.username),
    password: process.env.SUPABASE_DATABASE_PASSWORD || decodeURIComponent(url.password),
    database: url.pathname.slice(1),
    ssl: { ca: supabaseCa, rejectUnauthorized: true },
    connectionTimeoutMillis: 10000,
    statement_timeout: 30000,
  });
  await client.connect();
  try {
    if (mode === "--apply") await applyRows(client);
    else await verifyRows(client);
  } finally {
    await client.end();
  }
} else if (mode === undefined) {
  const counts = {};
  for (const { evidence: kind } of rows) counts[kind] = (counts[kind] ?? 0) + 1;
  console.log(JSON.stringify({ generations: rows.length, evidence: counts }, null, 2));
} else {
  throw new Error("Use --apply, --verify, --ids, or no argument for the local summary.");
}
