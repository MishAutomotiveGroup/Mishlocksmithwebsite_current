import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import vm from "node:vm";
import { createElement } from "react";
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

function availabilityServer(hours = [], initialSettings = undefined) {
  let settings = initialSettings;
  return loadModule("lib/call-availability-server.ts", {
    "@/db": {
      getDb: () => ({
        select: () => ({
          from: (table) => {
            if (table === "call settings") {
              return { where: (id) => settings?.id === id ? [settings] : [] };
            }
            assert.equal(table, "booking hours");
            return { where: (weekday) => hours.filter((row) => row.weekday === weekday) };
          },
        }),
        insert: (table) => {
          assert.equal(table, "call settings");
          return {
            values: (row) => ({
              onConflictDoUpdate: ({ set }) => { settings = settings ? { ...settings, ...set } : row; },
            }),
          };
        },
      }),
    },
    "@/db/schema": { bookingHours: "booking hours", callAvailabilitySettings: "call settings" },
    "@/lib/booking-time": loadModule("lib/booking-time.ts"),
    "drizzle-orm": { eq: (_column, weekday) => weekday },
  });
}

test("call buttons follow the default opening hours when no schedule is saved", async () => {
  const { getCallAvailability: check } = availabilityServer();
  assert.equal((await check(new Date("2026-12-05T09:59:59Z"))).reason, "outside_hours");
  assert.equal((await check(new Date("2026-12-05T10:00:00Z"))).available, true);
  const beforeClose = await check(new Date("2026-12-05T21:59:59Z"));
  assert.equal(beforeClose.available, true);
  assert.equal(beforeClose.closesAt, "2026-12-05T22:00:00.000Z");
  const afterClose = await check(new Date("2026-12-05T22:00:00Z"));
  assert.equal(afterClose.available, false);
  assert.equal(afterClose.reason, "outside_hours");
  assert.equal((await check(new Date("2026-12-06T12:00:00Z"))).reason, "outside_hours");
});

test("uses configured opening hours and closed days in British Summer Time", async () => {
  const { getCallAvailability: check } = availabilityServer([
    { weekday: 6, enabled: true, opensAt: "09:00", closesAt: "18:00" },
    { weekday: 5, enabled: false, opensAt: "09:00", closesAt: "18:00" },
    { weekday: 0, enabled: true, opensAt: "09:00", closesAt: "18:00" },
  ]);
  assert.equal((await check(new Date("2026-06-05T12:00:00Z"))).reason, "outside_hours");
  assert.equal((await check(new Date("2026-06-06T07:59:59Z"))).available, false);
  assert.equal((await check(new Date("2026-06-06T08:00:00Z"))).closesAt, "2026-06-06T17:00:00.000Z");
  assert.equal((await check(new Date("2026-06-06T17:00:00Z"))).reason, "outside_hours");
  assert.equal((await check(new Date("2026-06-07T12:00:00Z"))).available, true);
});

test("manual closure takes precedence across days and clearing it restores the schedule", async () => {
  const { getCallAvailability, setClosedOverride } = availabilityServer([], { id: "main", overrideMode: "off" });
  const firstDay = new Date("2026-12-05T12:00:00Z");
  const closedDay = new Date("2026-12-06T12:00:00Z");
  const nextOpenDay = new Date("2026-12-07T12:00:00Z");
  assert.equal((await getCallAvailability(firstDay)).available, true);
  await setClosedOverride(true);
  for (const date of [firstDay, closedDay, nextOpenDay]) {
    const status = await getCallAvailability(date);
    assert.equal(status.available, false);
    assert.equal(status.reason, "manual_closed");
    assert.equal(status.closesAt, null);
  }
  await setClosedOverride(false);
  assert.equal((await getCallAvailability(closedDay)).reason, "outside_hours");
  assert.equal((await getCallAvailability(nextOpenDay)).available, true);
});

test("manual closure displays Closed without promising a reply tomorrow", () => {
  const dependencies = {
    "@/components/contact/CallAvailability": { useCallAvailabilityStatus: () => ({ available: false, reason: "manual_closed" }) },
    "@/content/siteContent": { siteContent: { business: { whatsappEnabled: true, whatsappNumber: "441234567890" } } },
  };
  const { default: OpenIndicator } = loadModule("components/sections/OpenIndicator.tsx", dependencies);
  const { default: ClosedQuoteNotice } = loadModule("components/contact/ClosedQuoteNotice.tsx", dependencies);
  assert.match(renderToStaticMarkup(createElement(OpenIndicator)), />Closed<\/span>/);
  const notice = renderToStaticMarkup(createElement(ClosedQuoteNotice));
  assert.match(notice, /respond when we reopen/);
  assert.doesNotMatch(notice, /tomorrow/);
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

test("the homepage instant-quote choices link directly to the two service pages", () => {
  const { default: HomeInstantQuote } = loadModule("components/sections/HomeInstantQuote.tsx", {
    "@/lib/analytics": {},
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
