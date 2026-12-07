import assert from "node:assert/strict";
import test from "node:test";
import { buildCoverage } from "../scripts/import-otofix-coverage.mjs";

const catalogue = {
  makes: [{
    name: "Vauxhall",
    models: [{
      name: "Corsa",
      generations: [
        { name: "E", yearFrom: 2014, yearTo: 2019 },
        { name: "F", yearFrom: 2019, yearTo: 2024 },
      ],
    }],
  }],
};
const corsaE = "Vauxhall::Corsa::2014::2019::E";
const corsaF = "Vauxhall::Corsa::2019::2024::F";
const obd = "OBD supported on all applicable models";
const bench = "Bench or boot method supported on all applicable models";
const partialObd = "OBD supported on some applicable models";

function record(overrides = {}) {
  return {
    tool: "OTOFIX IM1",
    source_product: "IM1(IMMO)",
    date_extracted: "2026-12-07",
    manufacturer: "Opel",
    market_code: "EU",
    model: "Corsa E",
    year_parse_status: "range",
    year_from: 2014,
    year_to: 2019,
    month_from: null,
    month_to: null,
    review_flags: [],
    all_keys_lost: [obd],
    add_key: [partialObd, bench],
    read_password: ["Not required"],
    remote_learning: ["Not supported"],
    ...overrides,
  };
}

test("imports method-specific statuses in table order and matches the generation", () => {
  const coverage = buildCoverage([
    record(),
    record({ model: "Corsa F", year_from: 2019, year_to: 2024, market_code: "CN" }),
  ], catalogue);
  assert.deepEqual(coverage, {
    [corsaE]: ["Yes", null, "Partially", "Yes", "Not required", "Not required", "Uncompatible", "Uncompatible"],
  });
  assert.equal(coverage[corsaF], undefined);
});

test("marks a date or variant split as partial and keeps missing methods unknown", () => {
  const coverage = buildCoverage([
    record({ month_from: 6 }),
    record({ all_keys_lost: ["Not supported"] }),
  ], catalogue);
  assert.deepEqual(coverage[corsaE].slice(0, 2), ["Partially", null]);
});

test("does not apply undated model-only records to every generation", () => {
  const coverage = buildCoverage([
    record({ model: "Corsa", year_parse_status: "unspecified", year_from: null, year_to: null }),
  ], catalogue);
  assert.deepEqual(coverage, {});
});
