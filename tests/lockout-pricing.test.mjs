import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

function loadPricingModule(name, dependencies = {}) {
  const source = readFileSync(new URL(`../lib/${name}.ts`, import.meta.url), "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  vm.runInNewContext(compiled, { exports, require: (path) => dependencies[path] });
  return exports;
}

const { lockoutPricePence, lockoutQuotePrices } = loadPricingModule("lockout-pricing", {
  "./booking-time": loadPricingModule("booking-time"),
});

test("applies the travel surcharge only above 30 minutes", () => {
  const daytime = new Date("2026-12-06T12:00:00Z");
  assert.equal(lockoutPricePence(1800, daytime), 9000);
  assert.equal(lockoutPricePence(1800.1, daytime), 10000);
});

test("uses the enquiry time in London in both winter and summer", () => {
  assert.equal(lockoutPricePence(1800, new Date("2026-12-06T20:00:00Z")), 9000);
  assert.equal(lockoutPricePence(1800, new Date("2026-12-06T20:00:01Z")), 10000);
  assert.equal(lockoutPricePence(1801, new Date("2026-06-06T19:00:01Z")), 11000);
  assert.equal(lockoutPricePence(1800, new Date("2026-06-06T23:00:00Z")), 9000);
});

test("returns the two locked-inside prices in order", () => {
  const lockedInside = lockoutQuotePrices("locked_inside", 11000, 12345);
  assert.deepEqual(Array.from(lockedInside, (entry) => entry.service), ["lockout", "spare_key"]);
  assert.deepEqual(Array.from(lockedInside, (entry) => entry.pricePence), [11000, 17845]);
});

test("quotes each additional key at 60% of the spare-key price, rounded to the nearest penny", () => {
  const lost = lockoutQuotePrices("lost", 11000, 12346);
  assert.deepEqual(Array.from(lost, (entry) => entry.service), ["all_keys_lost", "additional_key"]);
  assert.deepEqual(Array.from(lost, (entry) => entry.pricePence), [28346, 7408]);
});

test("keeps the lockout-only price available when the catalogue price is missing", () => {
  assert.deepEqual(Array.from(lockoutQuotePrices("locked_inside", 9000, null), (entry) => entry.pricePence), [9000, null]);
  assert.deepEqual(Array.from(lockoutQuotePrices("lost", 9000, null), (entry) => entry.pricePence), [null]);
});

test("uses saved prices for both lockout quote options and the all-keys-lost quote", () => {
  const pricing = {
    basePence: 9505,
    travelSurchargePence: 0,
    eveningSurchargePence: 1250,
    spareKeyLockoutBasisPoints: 3750,
    allKeysLostSurchargePence: 6750,
  };
  const driveSeconds = 1900;
  assert.equal(lockoutPricePence(driveSeconds, new Date("2026-12-06T19:00:00Z"), pricing), 9505);
  const lockout = lockoutPricePence(driveSeconds, new Date("2026-12-06T21:00:00Z"), pricing);
  assert.equal(lockout, 10755);
  assert.equal(lockoutQuotePrices("locked_inside", lockout, 12000, pricing)[1].pricePence, 16033);
  assert.equal(lockoutQuotePrices("lost", lockout, 12000, pricing)[0].pricePence, 29505);
});
