import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import vm from "node:vm";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const require = createRequire(import.meta.url);

function loadModule(path, dependencies = {}) {
  const { outputText } = ts.transpileModule(readFileSync(new URL(`../${path}`, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  });
  const exports = {};
  vm.runInNewContext(outputText, { exports, require: (name) => dependencies[name] ?? require(name) });
  return exports;
}

function availability({ overrideMode = "auto", operating = [], calls = [], blocks = [], jobs = [] } = {}) {
  const rows = { settings: [{ overrideMode }], operating, calls, blocks, jobs };
  const getDb = () => ({
    select: () => ({
      from: (table) => Object.assign(Promise.resolve(rows[table]), {
        limit: () => rows[table],
        where: () => rows[table],
      }),
    }),
  });
  return loadModule("lib/call-availability-server.ts", {
    "@/db": { getDb },
    "@/db/schema": { bookingHours: "operating", bookings: "jobs", callAvailabilitySettings: "settings", callBlocks: "blocks", callHours: "calls" },
    "@/lib/booking-time": loadModule("lib/booking-time.ts"),
    "drizzle-orm": { and: () => null, gt: () => null, inArray: () => null, lte: () => null },
  }).getCallAvailability;
}

test("call buttons close at the configured time even with a legacy force-on override", async () => {
  const check = availability({ overrideMode: "on" });
  const before = await check(new Date("2026-12-05T21:59:59Z"));
  assert.equal(before.available, true);
  assert.equal(before.closesAt, "2026-12-05T22:00:00.000Z");
  const after = await check(new Date("2026-12-05T22:00:00Z"));
  assert.equal(after.available, false);
  assert.equal(after.reason, "outside_hours");
  assert.equal((await check(new Date("2026-12-06T12:00:00Z"))).reason, "outside_hours");
});

test("uses the overlap of opening and calling hours in British Summer Time", async () => {
  const check = availability({
    operating: [{ weekday: 6, enabled: true, opensAt: "09:00", closesAt: "18:00" }],
    calls: [{ weekday: 6, enabled: true, opensAt: "10:00", closesAt: "20:00" }],
  });
  assert.equal((await check(new Date("2026-06-06T08:30:00Z"))).available, false);
  assert.equal((await check(new Date("2026-06-06T09:00:00Z"))).closesAt, "2026-06-06T17:00:00.000Z");
  assert.equal((await check(new Date("2026-06-06T17:00:00Z"))).reason, "outside_hours");
});

test("distinguishes temporarily unavailable calls from being outside opening hours", async () => {
  const withinHours = new Date("2026-12-05T12:00:00Z");
  assert.equal((await availability({ overrideMode: "off" })(withinHours)).reason, "manual_off");
  assert.equal((await availability({ blocks: [{}] })(withinHours)).reason, "blocked");
});

test("closed quote notice offers a WhatsApp reply tomorrow and the call link renders nothing", () => {
  const { CallLink } = loadModule("components/contact/CallAvailability.tsx");
  const notice = loadModule("components/contact/ClosedQuoteNotice.tsx", {
    "@/components/contact/CallAvailability": { useCallAvailabilityStatus: () => ({ reason: "outside_hours" }) },
    "@/content/siteContent": { siteContent: { business: { whatsappEnabled: true, whatsappNumber: "441234567890" } } },
  }).default;
  assert.equal(renderToStaticMarkup(createElement(CallLink, { href: "tel:+441234567890" }, "Call now")), "");
  const rendered = renderToStaticMarkup(createElement(notice, { className: "quote-notice" }));
  assert.match(rendered, /We’re currently closed/);
  assert.match(rendered, /Message us on WhatsApp and we’ll respond tomorrow/);
});
