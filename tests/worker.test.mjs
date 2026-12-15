import { test } from "node:test"; import assert from "node:assert/strict"; import { createHmac } from "node:crypto"; import { readFileSync } from "node:fs";
const w = await import("data:text/javascript," + encodeURIComponent(readFileSync(new URL("../cloudflare/worker.js", import.meta.url), "utf8")));
const env = { DOMAIN: "getdialboard.com", FIREBASE_PROJECT: "p", SLACK_SIGNING_SECRET: "shh", FLOORS: JSON.stringify({ T1: { code: "c1", key: "k" } }) };
let calls, answer; globalThis.caches = { default: { match: async () => null, put: async () => {} } };
globalThis.fetch = async (u, o) => { u = String(u.url || u); calls.push([u, o]); return answer(u); };
const run = async (req) => { const wait = []; calls = []; const r = await w.default.fetch(req, env, { waitUntil: p => wait.push(p) }); await Promise.all(wait); return r; };
const loc = async u => (await run(new Request(u))).headers.get("location");
test("client subdomains open their page, unclaimed ones offer to be claimed", async () => {
  answer = u => new Response("", { status: u.endsWith("/acme") ? 200 : 404 });
  assert.equal(await loc("https://acme.getdialboard.com/"), "https://getdialboard.com/acme"); assert.equal(await loc("https://nobody.getdialboard.com/x"), "https://getdialboard.com/unclaimed?w=nobody"); assert.equal(await loc("https://a_b.getdialboard.com/"), "https://getdialboard.com/");
  answer = () => new Response("", { status: 500 }); assert.equal(await loc("https://acme.getdialboard.com/"), "https://getdialboard.com/acme");
});
const post = (o, secret = "shh", ts = Math.floor(Date.now() / 1000)) => { const body = new URLSearchParams(o).toString(); return new Request("https://hooks.getdialboard.com/slack", { method: "POST", body, headers: { "X-Slack-Request-Timestamp": String(ts), "X-Slack-Signature": "v0=" + createHmac("sha256", secret).update(`v0:${ts}:${body}`).digest("hex") } }); };
test("Slack: only real Slack messages get through, to the right company", async () => {
  let app = "https://script.google.com/macros/s/AAA/exec"; answer = u => u.endsWith("/routes/c1") ? Response.json({ fields: { url: { stringValue: app } } }) : u.startsWith("https://script.google") ? Response.json({ ok: true, text: "Added" }) : new Response("ok"); const cmd = { command: "/sale", team_id: "T1", text: "Sam sold <https://x.co|Phones>", user_name: "dana", response_url: "https://hooks.slack.com/r", trigger_id: "1" };
  assert.equal((await run(post(cmd, "wrong"))).status, 401); assert.equal((await run(post(cmd, "shh", 1000))).status, 401); assert.equal(calls.length, 0);
  assert.equal((await run(post(cmd))).status, 200); assert.deepEqual(JSON.parse(calls[1][1].body).slack, { key: "k", text: "Sam sold Phones", user: "dana", id: "1" }); assert.equal(calls[2][0], "https://hooks.slack.com/r");
  app = "https://script.google.com/macros/s/BBB/exec"; await run(post(cmd)); assert.equal(calls[1][0], app);   // moved client: the next sale follows
  app = "https://evil.example/exec"; await run(post(cmd)); assert.equal(calls.length, 2);
  await run(post({ ...cmd, response_url: "https://evil.example" })); app = "https://script.google.com/macros/s/AAA/exec"; assert.ok(!calls.some(c => c[0].includes("evil.example") && c[1])); await run(post({ ...cmd, team_id: "T9" })); assert.equal(calls.length, 0);
});
