import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const compiled = ts.transpileModule(readFileSync(new URL("../lib/admin-auth.ts", import.meta.url), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

function harness({ passwordValid = true, returnedEmail = "admin@example.com", factors = [] } = {}) {
  const requests = [];
  const sessions = [];
  const exports = {};
  vm.runInNewContext(compiled, {
    exports, crypto: webcrypto, TextEncoder, btoa,
    process: { env: { SUPABASE_URL: "https://auth.example.com", SUPABASE_SECRET_KEY: "test-key", KEY_DATABASE_ADMIN_EMAIL: "admin@example.com" } },
    require(name) {
      if (name === "@/db") return { getDb: () => ({ insert: () => ({ values: async (value) => sessions.push(value) }) }) };
      if (name === "@/db/schema") return { adminSessions: {} };
      return {};
    },
    async fetch(url) {
      requests.push(url);
      const user = { id: "admin-id", email: returnedEmail, factors };
      return { ok: passwordValid, json: async () => url.includes("grant_type=password") ? { access_token: "test-token", user } : user };
    },
  });
  return { login: exports.startAdminLogin, requests, sessions };
}

for (const factors of [[], [{ id: "existing-factor", factor_type: "totp", status: "verified" }]]) {
  test(`password login creates a session with ${factors.length} enrolled factors`, async () => {
    const h = harness({ factors });
    const result = await h.login(" ADMIN@example.com ", "correct-password");
    assert.ok(result.sessionToken);
    assert.equal(h.sessions.length, 1);
    assert.equal(h.sessions[0].userId, "admin-id");
    assert.notEqual(h.sessions[0].tokenHash, result.sessionToken);
    assert.equal(h.requests.length, 2);
    assert.ok(h.requests.every((url) => !url.includes("/factors")));
  });
}
test("rejects a non-admin email before authentication", async () => {
  const h = harness();
  assert.equal(await h.login("other@example.com", "password"), null);
  assert.equal(h.requests.length, 0);
  assert.equal(h.sessions.length, 0);
});
test("rejects an incorrect password without creating a session", async () => {
  const h = harness({ passwordValid: false });
  assert.equal(await h.login("admin@example.com", "wrong-password"), null);
  assert.equal(h.sessions.length, 0);
});
test("rejects an authentication response for a different account", async () => {
  const h = harness({ returnedEmail: "other@example.com" });
  assert.equal(await h.login("admin@example.com", "password"), null);
  assert.equal(h.sessions.length, 0);
});
