import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const source = readFileSync(new URL("../app/api/spare-key-quote/route.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const pricing = {};
const quoteDetails = {};
const quoteDetailsSource = readFileSync(new URL("../lib/quote-details.ts", import.meta.url), "utf8");
vm.runInNewContext(ts.transpileModule(quoteDetailsSource, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, { exports: quoteDetails });
const pricingSource = readFileSync(new URL("../lib/spare-key-pricing.ts", import.meta.url), "utf8");
vm.runInNewContext(ts.transpileModule(pricingSource, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, { exports: pricing });
const location = { placeId: "guildford-car-park", address: "Car Park, Guildford GU1 1AA", postcode: "GU1 1AA" };
const sessionToken = "spare-key-session-token";
const outsideArea = "Sorry, your location is outside our service area.";
const specificLocationRequired = "Choose a specific UK address or place.";

function loadQuoteRoute(sparePrice, covered = true) {
  const quotes = [];
  const coverageChecks = [];
  const vehicle = { make: "Ford", model: "Fiesta", yearFrom: 2017, yearTo: 2023, generation: "Mk7" };
  class LockoutCoverageError extends Error {
    constructor(message, status) {
      super(message);
      this.status = status;
    }
  }
  const dependencies = {
    "@/lib/admin-auth": { requestIsSameOrigin: () => true },
    "@/lib/lockout-coverage": { OUTSIDE_LOCKOUT_AREA: outsideArea },
    "@/lib/lockout-coverage-server": {
      LockoutCoverageError,
      checkLockoutCoverage: async (placeId, token) => {
        if (!placeId) throw new LockoutCoverageError(specificLocationRequired, 400);
        coverageChecks.push({ placeId, token });
        return covered ? { covered, location, driveSeconds: 1200 } : { covered };
      },
    },
    "@/lib/quote-reference-server": {
      createQuoteReference: async (quote) => {
        quotes.push(quote);
        return 1234;
      },
    },
    "@/lib/spare-key-guide-server": {
      getSpareKeyGuidePrice: async ({ recordId }) => {
        assert.equal(recordId, "fiesta");
        return sparePrice;
      },
    },
    "@/lib/spare-key-pricing": pricing,
    "@/lib/quote-details": quoteDetails,
    "@/lib/vehicle-catalogue": { findVehicleCatalogueOption: (id) => id === "fiesta" ? vehicle : null },
  };
  const exports = {};
  vm.runInNewContext(compiled, { exports, require: (path) => dependencies[path], Response });
  const quote = (hasWorkingKey, placeId = location.placeId, vehicleDetails = {}) => exports.POST(new Request("https://example.com/api/spare-key-quote", {
    method: "POST",
    body: JSON.stringify({ recordId: "fiesta", hasWorkingKey, placeId, sessionToken, ...vehicleDetails }),
  }));
  return { quote, quotes, coverageChecks };
}

test("quotes the database price with a working key and adds £100 when all keys are lost", async () => {
  const { quote, quotes, coverageChecks } = loadQuoteRoute(12345);
  const spare = await quote(true);
  const lost = await quote(false);
  assert.equal(spare.status, 201);
  assert.equal(lost.status, 201);
  assert.deepEqual(await spare.json(), { pricePence: 12345, reference: "#1234", location: location.address });
  assert.deepEqual(await lost.json(), { pricePence: 22345, reference: "#1234", location: location.address });
  assert.deepEqual(coverageChecks, [
    { placeId: location.placeId, token: sessionToken },
    { placeId: location.placeId, token: sessionToken },
  ]);
  assert.equal(quotes[0].serviceType, "spare_key");
  assert.equal(quotes[1].serviceType, "all_keys_lost");
});

test("requires a location before recording a quote", async () => {
  const { quote, quotes } = loadQuoteRoute(12345);
  const response = await quote(true, "");
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: specificLocationRequired });
  assert.equal(quotes.length, 0);
});

test("retains the supplied registration, exact year and location for the quote log", async () => {
  const { quote, quotes } = loadQuoteRoute(12345);
  const response = await quote(true, location.placeId, { registration: "ab20cde", vehicleYear: 2020 });
  assert.equal(response.status, 201);
  assert.deepEqual(JSON.parse(JSON.stringify(quotes[0].details)), {
    registration: "AB20CDE",
    exactYear: 2020,
    address: location.address,
    postcode: location.postcode,
    pricePence: 12345,
  });
});

test("does not record a quote outside the travel-time coverage area", async () => {
  const { quote, quotes } = loadQuoteRoute(12345, false);
  const response = await quote(true);
  assert.equal(response.status, 422);
  assert.deepEqual(await response.json(), { error: outsideArea });
  assert.equal(quotes.length, 0);
});

test("requires manual confirmation when the database has no spare-key price", async () => {
  const { quote, quotes } = loadQuoteRoute(null);
  const response = await quote(false);
  assert.equal(response.status, 201);
  assert.equal((await response.json()).pricePence, null);
  assert.equal(quotes[0].resultStatus, "manual_check");
});
