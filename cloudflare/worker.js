// Dialboard at the edge (Cloudflare Worker). Two jobs:
//   1. acme.getdialboard.com opens Acme's Dialboard, or the "claim this page" page if nobody has that address.
//   2. /slack takes sales people send from Slack and passes them to that company's Operations.
// Settings (wrangler.toml and `wrangler secret put`): DOMAIN, FIREBASE_PROJECT, SLACK_SIGNING_SECRET, and FLOORS:
//   { "<Slack team id>": { "code": "<their setup code from /admin>", "key": "<that client's SLACK_KEY>" } }
const SLUG = /^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/;
const OWN = new Set(["www", "hooks"]);

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url), host = url.hostname.toLowerCase(), root = env.DOMAIN;
    if (host === "hooks." + root) return url.pathname === "/slack" && req.method === "POST" ? slack(req, env, ctx) : new Response("Not found", { status: 404 });
    const sub = host.endsWith("." + root) ? host.slice(0, -root.length - 1) : "";
    if (!sub || OWN.has(sub)) return fetch(req);
    const go = path => Response.redirect(`https://${root}${path}`, 302);
    if (!SLUG.test(sub)) return go("/");
    if (url.pathname === "/login") return go("/login");
    return (await taken(sub, env, ctx)) === false ? go("/unclaimed?w=" + sub) : go("/" + sub);
  }
};

// true, false, or null when the database can't be reached (then the normal page decides)
async function taken(slug, env, ctx) {
  const key = new Request(`https://cache.invalid/slug/${slug}`), cache = caches.default;
  const hit = await cache.match(key); if (hit) return (await hit.text()) === "1";
  let r; try { r = await fetch(`https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT}/databases/(default)/documents/slugs/${slug}`); } catch (e) { return null; }
  if (r.status !== 200 && r.status !== 404) return null;
  const yes = r.status === 200;
  ctx.waitUntil(cache.put(key, new Response(yes ? "1" : "0", { headers: { "Cache-Control": `max-age=${yes ? 3600 : 30}` } })));
  return yes;
}

// ── Slack ──
export async function verify(body, ts, sig, secret, now = Date.now()) {
  if (!secret || !ts || !sig || Math.abs(now / 1000 - Number(ts)) > 300) return false;
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  const hex = /^v0=([0-9a-f]{64})$/.exec(sig); if (!hex) return false;
  return crypto.subtle.verify("HMAC", k, Uint8Array.from(hex[1].match(/../g), h => parseInt(h, 16)), new TextEncoder().encode(`v0:${ts}:${body}`));
}
const say = text => Response.json({ response_type: "ephemeral", text });

async function slack(req, env, ctx) {
  const body = await req.text();
  if (body.length > 50000 || !await verify(body, req.headers.get("X-Slack-Request-Timestamp"), req.headers.get("X-Slack-Signature"), env.SLACK_SIGNING_SECRET)) return new Response("Bad signature", { status: 401 });
  const f = new URLSearchParams(body), p = f.get("payload") ? JSON.parse(f.get("payload")) : null;
  let team, text, user, reply, id;
  if (p && p.type === "message_action") {           // "Add to Operations" on a message
    team = p.team.id; text = p.message.text; user = p.user.name; reply = p.response_url; id = `${p.channel.id}:${p.message.ts}`;
  } else if (f.get("command")) {                    // /sale Sam sold Phones for $450
    team = f.get("team_id"); text = f.get("text"); user = f.get("user_name"); reply = f.get("response_url"); id = f.get("trigger_id");
    if (!String(text || "").trim()) return say("Type the sale after the command, like: /sale Sam sold Phones for $450");
  } else return new Response("", { status: 200 });
  let floor; try { floor = JSON.parse(env.FLOORS || "{}")[team]; } catch (e) {}
  if (!floor) return p ? new Response("") : say("This Slack workspace isn't connected to a Dialboard yet.");
  ctx.waitUntil(deliver(env, floor, { text: plain(text), user, id }, reply));   // Slack wants an answer within 3 seconds; Apps Script can take longer
  return p ? new Response("") : say("Adding it…");
}
export const plain = t => String(t || "").replace(/<(?:https?:|mailto:|tel:)[^|>]*\|([^>]+)>/g, "$1").replace(/<(?:https?:|mailto:|tel:)([^>]+)>/g, "$1").replace(/[*_~`]/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
// where that client's app is right now
async function appUrl(code, env) {
  const r = await fetch(`https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT}/databases/(default)/documents/routes/${encodeURIComponent(code)}`);
  const url = r.ok ? ((await r.json()).fields || {}).url.stringValue : "";
  if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url)) throw new Error("No app address for this client");
  return url;
}
async function deliver(env, floor, msg, reply) {
  let out = "Couldn't reach Operations, so that sale wasn't added. Try again in a minute.";
  try { const r = await (await fetch(await appUrl(floor.code, env), { method: "POST", headers: { "Content-Type": "text/plain" }, body: JSON.stringify({ slack: { key: floor.key, ...msg } }) })).json(); out = r.text || r.msg || out; } catch (e) {}
  if (/^https:\/\/hooks\.slack\.com\//.test(reply || "")) await fetch(reply, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ response_type: "ephemeral", replace_original: false, text: out }) });
}
