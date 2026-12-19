import * as fb from "./fb.js";
import { APP_URL, askJson, page, prepared } from "./floor.js";
import { useIcon } from "./brand.js";
let $ = id => document.getElementById(id), slug = String(new URLSearchParams(location.search).get("w") || "").toLowerCase(), KEY = "floor:" + slug + ":";
let frame = null, url = "", seen = "", shown = 0;

function step(n, text) { shown = Math.max(shown, n); $("fill").style.transform = `scaleX(${shown / 100})`; $("bar").setAttribute("aria-valuenow", shown); if (text) $("step").textContent = text; }
let creep = setInterval(() => { if (shown < 92) step(shown + Math.max(.2, (92 - shown) / 60)); }, 250);
function stop(icon, title, text, go, href, alt, onAlt) {
  clearInterval(creep); $("busy").hidden = true; $("stop").hidden = false; $("load").classList.remove("gone"); if (frame) { frame.remove(); frame = null; }
  $("sIcon").textContent = icon; $("sTitle").textContent = title; $("sText").textContent = text; $("sGo").textContent = go; $("sGo").href = href;
  $("sAlt").hidden = !alt; $("sAlt").textContent = alt || ""; $("sAlt").onclick = onAlt || null; $("sGo").focus();
}
const out = () => fb.signOut().then(() => location.replace("/login?next=" + encodeURIComponent("/operations?w=" + slug)));
const WHY = {
  "not-member": () => stop("🔒", "You're not on this team", "Ask an admin to invite " + fb.currentUser().email + ", or use a different account.", "Go to my Dialboard", "/login", "Use a different account", out),
  "not-set-up": () => stop("🛠️", "Almost ready", "We're still setting up your floor. We'll email you as soon as it's done.", "Back to my Dialboard", "/" + slug),
  ended: () => stop("⏳", "This Dialboard is paused", "The free trial or plan has ended. Your sales, boards and settings are all saved.", "See billing", "/" + slug + "#billing", "Back to my Dialboard", () => { location.href = "/" + slug; }),
  "old-app": async () => { try { const to = new URL(url); to.searchParams.set("grant", await fb.makeGrant(slug)); location.replace(to.toString()); } catch (e) { stop("🛠️", "Your floor is being updated", "Try again in a few minutes.", "Try again", location.href); } }
};
const fail = e => { console.error(e);
  if (e.code === "permission-denied" && fb.isStaff(fb.currentUser())) return stop("🛠️", "One step left", "Dialboard staff can open this once the newest security rules are published in Firebase.", "Try again", location.href, "Back to " + slug, () => { location.href = "/" + slug; });
  (WHY[e.code] || (() => stop("📡", "Can't open Operations", e.code === "permission-denied" ? "Your account doesn't have access right now." : "Your floor didn't answer. Check your internet and try again.", "Try again", location.href, "Back to my Dialboard", () => { location.href = "/" + slug; })))(); };
const bag = area => { const s = area === "localStorage" ? localStorage : sessionStorage, o = {}; try { Object.keys(s).forEach(k => { if (k.startsWith(KEY)) o[k.slice(KEY.length)] = s.getItem(k); }); } catch (e) {} return o; };

let started = false;
fb.onUser(async u => {
  if (started) return; started = true;
  if (!fb.okSlug(slug)) return stop("🔍", "That link isn't right", "Open Operations from your Dialboard page.", "Go to my Dialboard", "/login");
  if (!u || !u.emailVerified) return location.replace("/login?next=" + encodeURIComponent("/operations?w=" + slug));
  try {
    step(15, "Opening your workspace");
    slug = await fb.realSlug(slug); KEY = "floor:" + slug + ":";
    const w = await fb.loadWorkspace(slug);
    if (!w.access) throw Object.assign(new Error(), { code: "not-member" });
    $("where").textContent = w.ws.name; document.title = "Operations · " + w.ws.name; useIcon(w.brand);
    url = String(w.links.ops || "").split("?")[0]; if (!APP_URL.test(url)) throw Object.assign(new Error(), { code: "not-set-up" });
    seen = fb.accessKey(w.me, w.plan, w.config); if (!fb.planLive(w.plan)) throw Object.assign(new Error(), { code: "ended" });
    step(35, "Getting the newest version");
    const files = page(url, "ops").then(p => { step(70); return p; }); files.catch(() => {});
    const had = bag("sessionStorage"), sid = had.dialboard_admin_sid; let arrive = {};
    if (!(sid && (await askJson(url, { action: "ping", session: sid }).catch(() => ({}))).valid)) { step(50, "Signing you in"); arrive = await askJson(url, { action: "open", grant: await fb.makeGrant(slug) }); if (!arrive.login && !arrive.capped && !arrive.err) throw Object.assign(new Error("no answer to open"), { code: "old-app" }); }
    const p = await files; step(80, "Loading your floor");
    frame = document.createElement("iframe"); frame.className = "floor"; frame.title = "Operations"; frame.allow = "autoplay; fullscreen; clipboard-read; clipboard-write; microphone";
    frame.setAttribute("sandbox", "allow-scripts allow-forms allow-modals allow-downloads allow-popups allow-popups-to-escape-sandbox allow-top-navigation-by-user-activation");
    frame.srcdoc = prepared(p.html, url, { sessionStorage: had, localStorage: bag("localStorage"), arrive: Object.assign({ site: location.origin }, arrive) }); document.body.prepend(frame);
    setTimeout(up, 25000);
    setInterval(() => { if (document.visibilityState === "visible") fresh(); }, 60000);
  } catch (e) { fail(e); }
});
function up() { if (!frame || $("load").classList.contains("gone")) return; clearInterval(creep); step(100, "Ready"); setTimeout(() => { $("load").classList.add("gone"); if (frame) frame.focus(); }, 250); }
addEventListener("message", e => {
  if (!frame || e.source !== frame.contentWindow || !e.data) return; const d = e.data;
  if (d.dialboard === "ready") up();
  if (d.dialboard === "store" && /^dialboard[._]/.test(d.k)) { const s = d.area === "localStorage" ? localStorage : sessionStorage; try { if (d.v === null) s.removeItem(KEY + d.k); else s.setItem(KEY + d.k, String(d.v).slice(0, 200000)); } catch (x) {} }
});
let busy = false;
async function fresh(now) {
  if (busy || !frame || (!now && Date.now() - fresh.at < 15000)) return; busy = true; fresh.at = Date.now();
  try {
    const a = await fb.readAccess(slug); if (!a.me || a.me.status !== "active") throw Object.assign(new Error(), { code: "not-member" });
    if (!fb.planLive(a.plan)) throw Object.assign(new Error(), { code: "ended" });
    const k = fb.accessKey(a.me, a.plan, a.config); if (k === seen) return;
    const sid = bag("sessionStorage").dialboard_admin_sid; if (!sid) return;
    const r = await askJson(url, { action: "refresh", session: sid, grant: await fb.makeGrant(slug) }); if (!r.ok) return frame.contentWindow.postMessage({ dialboard: "out", msg: r.msg }, "*");
    seen = k; frame.contentWindow.postMessage({ dialboard: "sync", note: "Updated with your workspace's changes." }, "*");
  } catch (e) { if (e.code === "not-member" || e.code === "ended") WHY[e.code](); } finally { busy = false; }
}
fresh.at = 0;
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") fresh(); });
try { new BroadcastChannel("dialboard:" + slug).onmessage = () => fresh(true); } catch (e) {}
(() => {
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1), home = navigator.standalone || matchMedia("(display-mode: standalone)").matches;
  let seen = false; try { seen = localStorage.getItem("dialboard-a2hs") === "1"; } catch (e) {}
  if (!ios || home || seen) return;
  const b = document.createElement("div");
  b.setAttribute("role", "note");
  b.style.cssText = "position:fixed;left:12px;right:12px;bottom:calc(12px + env(safe-area-inset-bottom));z-index:99;display:flex;gap:12px;align-items:center;padding:14px 16px;border-radius:18px;background:#fff;color:#101018;box-shadow:0 10px 40px rgba(0,0,0,.25);font:600 15px/1.35 'Plus Jakarta Sans',system-ui,sans-serif";
  b.innerHTML = '<span style="flex:1">Put Dialboard on your Home Screen: tap <b>Share</b>, then <b>Add to Home Screen</b>.</span><button type="button" aria-label="Close" style="border:0;background:#f3f2f8;border-radius:99px;width:34px;height:34px;font-size:16px">✕</button>';
  b.querySelector("button").onclick = () => { b.remove(); try { localStorage.setItem("dialboard-a2hs", "1"); } catch (e) {} };
  document.body.append(b);
})();
