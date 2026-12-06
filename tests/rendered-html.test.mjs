import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import test from "node:test";

const developmentPreviewMeta =
  /<meta(?=[^>]*\bname=["']codex-preview["'])(?=[^>]*\bcontent=["']development["'])[^>]*>/i;

async function getAvailablePort() {
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
  return address.port;
}

test("renders production website metadata", async (t) => {
  const port = await getAvailablePort();
  const server = spawn(
    process.execPath,
    ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", String(port)],
    { stdio: ["ignore", "pipe", "pipe"] },
  );
  const output = [];
  server.stdout.setEncoding("utf8").on("data", (chunk) => output.push(chunk));
  server.stderr.setEncoding("utf8").on("data", (chunk) => output.push(chunk));
  t.after(() => {
    if (server.exitCode === null) server.kill();
  });

  const url = `http://127.0.0.1:${port}/`;
  const deadline = Date.now() + 30_000;
  let response;
  let lastError;
  while (Date.now() < deadline) {
    if (server.exitCode !== null) {
      throw new Error(`Next.js server exited early:\n${output.join("")}`);
    }
    try {
      response = await fetch(url);
      break;
    } catch (error) {
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
  }

  assert.ok(response, `Next.js server did not start: ${lastError}\n${output.join("")}`);
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);
  const html = await response.text();
  assert.doesNotMatch(html, developmentPreviewMeta);
  assert.match(html, /https:\/\/mishautolocksmiths\.co\.uk/i);

  await t.test("shows the homepage unlocking photo and both quote choices on initial render", () => {
    const hero = html.split('data-testid="section-hero">')[1]?.split('data-testid="section-photo-collage"')[0];
    assert.ok(hero);
    assert.match(hero.replace(/<!--.*?-->|<[^>]*>/gs, ""), /Mobile Auto Locksmith Across Surrey/);
    const quote = hero.split('id="instant-quote"')[1]?.split("</section>")[0];
    assert.ok(quote);
    assert.match(quote, /Get an instant quote/);
    assert.match(quote, /href="\/vehicle-lockout"/);
    assert.match(quote, /href="\/spare-car-key"/);
    assert.doesNotMatch(quote, /<button\b/);
    assert.match(hero, /alt="Mishkah unlocking a black car at the driver’s door"/);
    assert.match(hero, /src="[^"]*%2Fimages%2Fjob2\.png/);
    assert.match(hero, /No call-out fee/);
  });
});
