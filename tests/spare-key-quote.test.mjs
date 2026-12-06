import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const source = readFileSync(new URL("../app/api/spare-key-quote/route.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

function loadQuoteRoute(sparePrice) {
  const quotes = [];
  const vehicle = { make: "Ford", model: "Fiesta", yearFrom: 2017, yearTo: 2023, generation: "Mk7" };
  const dependencies = {
    "@/lib/admin-auth": { requestIsSameOrigin: () => true },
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
    "@/lib/vehicle-catalogue": { findVehicleCatalogueOption: (id) => id === "fiesta" ? vehicle : null },
  };
  const exports = {};
  vm.runInNewContext(compiled, { exports, require: (path) => dependencies[path], Response });
  const quote = (hasWorkingKey, location = "GU1 1AA") => exports.POST(new Request("https://example.com/api/spare-key-quote", {
    method: "POST",
    body: JSON.stringify({ recordId: "fiesta", hasWorkingKey, location }),
  }));
  return { quote, quotes };
}

test("quotes the database price with a working key and adds £100 when all keys are lost", async () => {
  const { quote, quotes } = loadQuoteRoute(12345);
  const spare = await quote(true);
  const lost = await quote(false);
  assert.equal(spare.status, 201);
  assert.equal(lost.status, 201);
  assert.deepEqual(await spare.json(), { pricePence: 12345, reference: "#1234" });
  assert.deepEqual(await lost.json(), { pricePence: 22345, reference: "#1234" });
  assert.equal(quotes[0].serviceType, "spare_key");
  assert.equal(quotes[1].serviceType, "all_keys_lost");
});

test("requires a location before recording a quote", async () => {
  const { quote, quotes } = loadQuoteRoute(12345);
  const response = await quote(true, "   ");
  assert.equal(response.status, 400);
  assert.equal(quotes.length, 0);
});

test("requires manual confirmation when the database has no spare-key price", async () => {
  const { quote, quotes } = loadQuoteRoute(null);
  const response = await quote(false);
  assert.equal(response.status, 201);
  assert.equal((await response.json()).pricePence, null);
  assert.equal(quotes[0].resultStatus, "manual_check");
});
