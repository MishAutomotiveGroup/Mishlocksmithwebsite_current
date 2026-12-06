import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

function loadModule(path, dependencies, fetch) {
  const source = readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const exports = {};
  vm.runInNewContext(outputText, {
    exports, require: (name) => dependencies[name], fetch, AbortSignal, Response,
    process: { env: { GOOGLE_MAPS_API_KEY: "test-key" } },
  });
  return exports;
}

const postcode = "AB1 2CD";

function address(number, street, postalCode = postcode) {
  return {
    id: `${number}-${street}-${postalCode}`,
    formattedAddress: `${number} ${street}, Town ${postalCode}`,
    addressComponents: [
      { types: ["street_number"], longText: number },
      { types: ["route"], longText: street },
      { types: ["postal_code"], longText: postalCode },
    ],
  };
}

function addressSearch() {
  const requests = [];
  const fetch = async (url, { body }) => {
    if (url.startsWith("https://api.postcodes.io/")) {
      return Response.json({ result: { latitude: 51.5, longitude: -0.5 } });
    }
    const request = JSON.parse(body);
    if (url.endsWith(":autocomplete")) {
      return Response.json({ suggestions: [{ placePrediction: {
        placeId: "postcode", text: { text: postcode }, types: ["postal_code"],
      } }] });
    }
    requests.push(request);
    if (request.pageToken) return Response.json({ places: [address("9", "Example Road"), address("10A", "Example Road"), address("1", "Other Road", "AB1 2DE")] });
    if (request.textQuery !== postcode) {
      return Response.json({ places: request.textQuery === `4 Example Road ${postcode}` ? [address("4", "Example Road")] : [] });
    }
    return Response.json({
      places: [address("40", "Example Road"), address("10", "Example Road"), address("1", "Oak Road"), address("1", "Example Road"), address("2", "Example Road")],
      nextPageToken: "second-page",
    });
  };
  const googleAddress = loadModule("lib/google-address-server.ts", {
    "@/lib/travel-time-server": loadModule("lib/travel-time-server.ts", {}, fetch),
  }, fetch);
  const { POST } = loadModule("app/api/google-address/route.ts", {
    "@/lib/admin-auth": { requestIsSameOrigin: () => true },
    "@/lib/google-address-server": googleAddress,
  }, fetch);
  return {
    requests,
    async search(input) {
      const response = await POST({ json: async () => ({ action: "suggest", input, sessionToken: "address-search-test" }) });
      assert.equal(response.status, 200);
      return (await response.json()).suggestions.map(({ description }) => description);
    },
  };
}

test("postcode results include later pages and sort within each street by house number", async () => {
  const { search } = addressSearch();
  assert.deepEqual(await search("ab12cd"), [
    ...["1", "2", "9", "10", "10A", "40"].map((number) => `${number} Example Road, Town ${postcode}`),
    `1 Oak Road, Town ${postcode}`,
    postcode,
  ]);
});

test("postcode searches narrow as the customer adds a street or house number", async () => {
  const { search, requests } = addressSearch();
  assert.deepEqual(await search(`${postcode} oak r`), [`1 Oak Road, Town ${postcode}`]);
  assert.deepEqual(await search(`10 examp ${postcode}`), [`10 Example Road, Town ${postcode}`, `10A Example Road, Town ${postcode}`]);
  assert.deepEqual(await search(`${postcode} 4`), [`4 Example Road, Town ${postcode}`, `40 Example Road, Town ${postcode}`]);
  assert.ok(requests.some(({ textQuery }) => textQuery === `4 Example Road ${postcode}`));
});
