import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import vm from "node:vm";
import { createElement, useEffect, useRef } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Router } from "wouter";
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

test("the mobile sticky bar always offers a quote on the relevant service page and switches the contact action", () => {
  for (const available of [true, false]) {
    const callAvailability = { useCallAvailability: () => available };
    const { default: StickyCallBar } = loadModule("components/layout/StickyCallBar.tsx", {
      "@/components/contact/CallAvailability": callAvailability,
      "@/components/sections/InstantQuoteLink": loadModule("components/sections/InstantQuoteLink.tsx", {
        "@/components/contact/CallAvailability": callAvailability,
      }),
      "@/content/siteContent": { siteContent: { business: { phone: "+44 1234567890", whatsappEnabled: true, whatsappNumber: "441234567890" } } },
      "@/lib/analytics": {},
    });
    for (const [page, destination] of [
      ["/", "/services"],
      ["/services", "/services"],
      ["/vehicle-lockout", "/vehicle-lockout"],
      ["/spare-car-key", "/spare-car-key"],
    ]) {
      const rendered = renderToStaticMarkup(createElement(Router, { ssrPath: page }, createElement(StickyCallBar)));
      assert.match(rendered, new RegExp(`<a(?=[^>]* data-testid="button-instant-quote-sticky")(?=[^>]* href="${destination}")[^>]*>.*Instant Quote</a>`));
    }
    const rendered = renderToStaticMarkup(createElement(Router, { ssrPath: "/" }, createElement(StickyCallBar, {
      whatsappHref: "https://wa.me/441234567890?text=Spare%20key",
    })));

    if (available) {
      assert.match(rendered, /href="tel:\+441234567890"[^>]*>.*Call Now<\/a>/);
      assert.doesNotMatch(rendered, /href="https:\/\/wa\.me\//);
    } else {
      assert.match(rendered, /href="https:\/\/wa\.me\/441234567890\?text=Spare%20key"[^>]*>.*WhatsApp<\/a>/);
      assert.doesNotMatch(rendered, /href="tel:/);
    }
  }
});

test("the revealed homepage instant-quote choices link directly to the two service pages", () => {
  const { default: HomeInstantQuote } = loadModule("components/sections/HomeInstantQuote.tsx", {
    "@/lib/analytics": {},
    react: { useEffect, useRef, useState: () => [true] },
  });
  const rendered = renderToStaticMarkup(createElement(Router, { ssrPath: "/" }, createElement(HomeInstantQuote)));
  assert.doesNotMatch(rendered, /<button\b/);
  assert.match(rendered, /<a[^>]*href="\/vehicle-lockout"[^>]*>.*?Vehicle lockout.*?<\/a>/);
  assert.match(rendered, /<a[^>]*href="\/spare-car-key"[^>]*>.*?Spare or replacement key.*?<\/a>/);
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
