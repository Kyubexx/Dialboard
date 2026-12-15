// Dialboard at the edge (Cloudflare Worker, free plan): acme.getdialboard.com opens Acme's Dialboard, or the
// "claim this page" page if nobody has that address. Settings are in wrangler.toml.
const SLUG = /^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/;
const OWN = new Set(["www"]);

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url), host = url.hostname.toLowerCase(), root = env.DOMAIN;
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
