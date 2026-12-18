export const APP_URL = /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{20,200}\/exec$/;

export async function ask(url, method, params, body, opts) {
  const post = method === "POST", r = await fetch(post ? url : url + "?" + new URLSearchParams(params || {}), Object.assign({ method: post ? "POST" : "GET", credentials: "omit", cache: "no-store", redirect: "follow" }, post ? { body: String(body == null ? "" : body), headers: { "Content-Type": "text/plain;charset=utf-8" } } : {}, opts));
  if (!r.ok) throw new Error("The server answered " + r.status); return r.text();
}
export const askJson = async (url, params, opts) => JSON.parse(await ask(url, "GET", params, "", opts));

export const oldApp = j => /^dialboard-1\./.test(String(j && j.v));

const FETCH = { ops: ["ops_rev", "ops_html"], display: ["display_rev", "display_app"] };
export async function page(url, kind) {
  const key = "https://cache.dialboard.invalid/" + kind + "?" + url, store = await (window.caches ? caches.open("dialboard-floor") : Promise.reject()).catch(() => null);
  const had = store && await store.match(key).then(r => r && r.json()).catch(() => null);
  if (had && had.html) {
    try { const { rev } = await askJson(url, { action: FETCH[kind][0] }); if (rev === had.rev) return had; } catch (e) { return had; }
  }
  const j = await askJson(url, { action: FETCH[kind][1] }); if (typeof j.html !== "string" || !j.html.includes("<head>") || oldApp(j)) throw Object.assign(new Error("That script needs the newest Dialboard files."), { code: "old-app" });
  if (store) store.put(key, new Response(JSON.stringify({ html: j.html, rev: j.rev }))).catch(() => {});
  return j;
}

export function bridge(win, url) {
  function runner() {
    var ok = function () {}, bad = function () {};
    var r = { withSuccessHandler: function (f) { ok = f; return r; }, withFailureHandler: function (f) { bad = f; return r; },
      apiCall: function (m, p, b) {
        var post = m === "POST", o = { method: post ? "POST" : "GET", credentials: "omit", cache: "no-store", keepalive: !post && p && p.action === "logout" };
        if (post) { o.body = String(b == null ? "" : b); o.headers = { "Content-Type": "text/plain;charset=utf-8" }; }
        send(post ? url : url + "?" + new URLSearchParams(p || {}), o).then(function (x) { if (!x.ok) throw new Error("The server answered " + x.status); return x.text(); }).then(ok, bad);
      } };
    return r;
  }
  var send = win.fetch.bind(win);
  win.google = { script: { get run() { return runner(); } } };
}

function inside(win, seed) {
  win.DIALBOARD_WEB = true;
  ["sessionStorage", "localStorage"].forEach(function (name) {
    var mem = Object.assign({}, seed[name]), tell = function (k, v) { win.parent.postMessage({ dialboard: "store", area: name, k: k, v: v }, "*"); };
    var s = { getItem: function (k) { return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null; }, setItem: function (k, v) { mem[k] = String(v); tell(k, mem[k]); }, removeItem: function (k) { delete mem[k]; tell(k, null); },
      clear: function () { Object.keys(mem).forEach(s.removeItem); }, key: function (i) { return Object.keys(mem)[i] || null; }, get length() { return Object.keys(mem).length; } };
    Object.defineProperty(win, name, { configurable: true, get: function () { return s; } });
  });
  var boot; Object.defineProperty(win, "BOOT", { configurable: true, get: function () { return boot; }, set: function (v) { boot = Object.assign({}, v, seed.arrive); } });
}
const safe = v => JSON.stringify(v).replace(/[<>&\u2028\u2029]/g, c => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"));
export const prepared = (html, url, seed) => html.replace("<head>", () => `<head><script>(${inside})(window,${safe(seed)});(${bridge})(window,${safe(url)});<\/script>`);
