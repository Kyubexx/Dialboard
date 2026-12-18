import { test } from "node:test"; import assert from "node:assert/strict"; import { readFileSync } from "node:fs";
const w = await import("data:text/javascript," + encodeURIComponent(readFileSync(new URL("../cloudflare/worker.js", import.meta.url), "utf8")));
const env = { DOMAIN: "getdialboard.com", FIREBASE_PROJECT: "p" };
let calls, answer; globalThis.caches = { default: { match: async () => null, put: async () => {} } };
globalThis.fetch = async (u, o) => { u = String(u.url || u); calls.push([u, o]); return answer(u); };
const run = async (req) => { const wait = []; calls = []; const r = await w.default.fetch(req, env, { waitUntil: p => wait.push(p) }); await Promise.all(wait); return r; };
const loc = async u => (await run(new Request(u))).headers.get("location");
test("client subdomains open their page, unclaimed ones offer to be claimed", async () => {
  answer = u => new Response("", { status: u.endsWith("/acme") ? 200 : 404 });
  assert.equal(await loc("https://acme.getdialboard.com/"), "https://getdialboard.com/acme"); assert.equal(await loc("https://nobody.getdialboard.com/x"), "https://getdialboard.com/unclaimed?w=nobody"); assert.equal(await loc("https://a_b.getdialboard.com/"), "https://getdialboard.com/");
  answer = () => new Response("", { status: 500 }); assert.equal(await loc("https://acme.getdialboard.com/"), "https://getdialboard.com/acme");
});
