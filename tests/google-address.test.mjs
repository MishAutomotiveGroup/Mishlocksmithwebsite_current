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
    exports, require: (name) => dependencies[name], fetch, AbortSignal, Response, URL,
    process: { env: { GOOGLE_MAPS_API_KEY: "test-key" } },
  });
  return exports;
}

const postcode = "AB1 2CD";

const autocompletePredictions = {
  [postcode]: [{ placeId: "postcode", text: { text: postcode }, types: ["postal_code"] }],
  [`Rose Cottage ${postcode}`]: [{
    placeId: "cottage", text: { text: `Rose Cottage, Town ${postcode}` }, types: ["premise"],
  }],
  [`10 examp ${postcode}`]: [{
    placeId: "flat", text: { text: `Flat 2, 10 Example Road, Town ${postcode}` }, types: ["subpremise"],
  }, {
    placeId: "street", text: { text: `Example Road, Town ${postcode}` }, types: ["route"],
  }],
};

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
      assert.equal(request.includedRegionCodes, undefined);
      assert.equal(request.includedPrimaryTypes, undefined);
      const predictions = autocompletePredictions[request.input] ?? [];
      return Response.json({ suggestions: predictions.map((placePrediction) => ({ placePrediction })) });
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
  assert.deepEqual(await search(`${postcode} 4`), [`4 Example Road, Town ${postcode}`, `40 Example Road, Town ${postcode}`]);
  assert.ok(requests.some(({ textQuery }) => textQuery === `4 Example Road ${postcode}`));
});

test("postcode searches retain Google suggestions with and without numbered address matches", async () => {
  const { search } = addressSearch();
  assert.deepEqual(await search(`10 examp ${postcode}`), [
    `10 Example Road, Town ${postcode}`, `10A Example Road, Town ${postcode}`,
    `Flat 2, 10 Example Road, Town ${postcode}`, `Example Road, Town ${postcode}`,
  ]);
  assert.deepEqual(await search(`Rose Cottage ${postcode}`), [`Rose Cottage, Town ${postcode}`]);
});

test("coverage uses the selected Google place ID even when the result is broad or lacks a UK postcode", async () => {
  const destinations = [];
  const fetch = async (url, options) => {
    if (String(url).endsWith("/cottage")) {
      return Response.json({
        formattedAddress: `Rose Cottage, Town ${postcode}`, types: ["premise"],
        addressComponents: [
          { types: ["postal_code"], longText: postcode }, { types: ["country"], shortText: "GB" },
        ],
      });
    }
    if (String(url).endsWith("/postcode")) {
      return Response.json({
        formattedAddress: postcode, types: ["postal_code"],
        addressComponents: [
          { types: ["postal_code"], longText: postcode }, { types: ["country"], shortText: "GB" },
        ],
      });
    }
    if (String(url).endsWith("/layby")) {
      return Response.json({ formattedAddress: "A3 lay-by, Surrey", types: ["route"] });
    }
    if (String(url).endsWith("/distant")) {
      return Response.json({ formattedAddress: "Distant place" });
    }
    assert.ok(String(url).endsWith(":computeRoutes"));
    const { destination } = JSON.parse(options.body);
    destinations.push(destination);
    return Response.json({ routes: [{ duration: destination.placeId === "distant" ? "3600s" : "300s" }] });
  };
  const travel = loadModule("lib/travel-time-server.ts", {}, fetch);
  const coverageMessages = loadModule("lib/lockout-coverage.ts", {}, fetch);
  const { checkLockoutCoverage } = loadModule("lib/lockout-coverage-server.ts", {
    "@/lib/travel-time-server": travel,
    "@/lib/lockout-coverage": coverageMessages,
    "@/lib/booking-availability-server": {
      ensureDispatchSettings: async () => ({ operatingBasePostcode: "GU1 4AA", lockoutCoverageMinutes: 50 }),
    },
    "@/lib/google-address-server": loadModule("lib/google-address-server.ts", { "@/lib/travel-time-server": travel }, fetch),
  }, fetch);
  const broad = await checkLockoutCoverage("postcode");
  assert.equal(broad.covered, true);
  assert.equal(broad.driveSeconds, 300);
  assert.equal(broad.location.postcode, postcode);
  const cottage = await checkLockoutCoverage("cottage");
  assert.equal(cottage.location.address, `Rose Cottage, Town ${postcode}`);
  const layby = await checkLockoutCoverage("layby");
  assert.equal(layby.covered, true);
  assert.equal(layby.location.postcode, undefined);
  const distant = await checkLockoutCoverage("distant");
  assert.equal(distant.covered, false);
  assert.deepEqual(destinations, ["postcode", "cottage", "layby", "distant"].map((placeId) => ({ placeId })));
});
