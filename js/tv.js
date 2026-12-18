import { APP_URL, askJson, page, bridge, oldApp } from "./floor.js";
const $ = id => document.getElementById(id), CFG = window.DIALBOARD_CONFIG, CODE = /^[a-z0-9]{24}$/;
const mem = { get(k) { try { return localStorage.getItem(k) || ""; } catch (e) { return ""; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} } };
let code = (new URLSearchParams(location.search).get("k") || mem.get("tvCode")).trim().toLowerCase(), now = "", rev = "", frame = null, loading = false, waiting = 0;
function say(t, p, form) { if (form && frame) { frame.remove(); frame = null; now = ""; } $("msg").classList.remove("gone"); $("t").textContent = t; $("p").textContent = p || ""; $("f").hidden = !form; if (form) $("code").focus(); }
const busy = () => { try { return Boolean(frame && frame.contentWindow.dialboardBusy && frame.contentWindow.dialboardBusy()); } catch (e) { return false; } };

async function load(url) {
  if (loading) return; loading = true; if (!frame) say("Starting your TV");
  try {
    const p = await page(url, "display"); bridge(window, url); now = url; rev = p.rev; waiting = 0;
    const f = document.createElement("iframe"); f.className = "floor"; f.title = "Dialboard TV"; f.allow = "autoplay; fullscreen; encrypted-media; screen-wake-lock";
    if (frame) frame.remove(); frame = f; f.srcdoc = p.html; f.onload = () => setTimeout(() => $("msg").classList.add("gone"), 300); document.body.prepend(f);
  } catch (e) {
    if (e.code === "old-app") {
      if (now !== url || !frame) { const f = document.createElement("iframe"); f.className = "floor"; f.title = "Dialboard TV"; f.allow = "autoplay; fullscreen; screen-wake-lock"; f.src = url + "?page=display"; if (frame) frame.remove(); frame = f; now = url; rev = "old"; waiting = 0; document.body.prepend(f); f.onload = () => $("msg").classList.add("gone"); }
      return;
    }
    console.error(e); if (!frame) say("Can't reach your floor", "Check this TV's internet. It keeps trying by itself.");
    setTimeout(() => load(url), 8000);
  } finally { loading = false; }
}
window.dialboardShellReload = () => { if (now) load(now); };
async function look() {
  if (!CODE.test(code)) return say("Set up this TV", "Type the setup code for your floor. Your Dialboard admin has it on their Overview page, in the TV link.", true);
  let r; try { r = await fetch(`https://firestore.googleapis.com/v1/projects/${CFG.firebase.projectId}/databases/(default)/documents/routes/${code}`, { cache: "no-store" }); } catch (e) {}
  let url = r && r.ok ? (((await r.json().catch(() => ({}))).fields || {}).url || {}).stringValue || "" : "";
  if (APP_URL.test(url)) { mem.set("tvCode", code); mem.set("tvUrl:" + code, url); }
  else if (r && r.status === 404) { mem.set("tvUrl:" + code, ""); return say("That setup code isn't in use", "Ask your Dialboard admin for the current TV link.", true); }
  else { url = mem.get("tvUrl:" + code); if (!APP_URL.test(url)) { say("Can't reach Dialboard", "Check this TV's internet. It will try again by itself."); return setTimeout(look, 15000); } }
  if (url !== now) load(url);
}
async function newer() {
  if (!frame || loading) return;
  if (!waiting) { const j = await askJson(now, { action: "display_rev" }).catch(() => null); if (!j || !j.rev || j.rev === rev || oldApp(j)) return; waiting = Date.now(); }
  if (!busy() || Date.now() - waiting > 600000) load(now);
}
$("f").addEventListener("submit", e => { e.preventDefault(); const v = $("code").value.trim(); code = (v.split("k=")[1] || v).toLowerCase(); look(); });
setInterval(() => { if (CODE.test(code)) look(); }, 300000); setInterval(newer, 60000); setInterval(() => { if (waiting) newer(); }, 5000);
try { navigator.wakeLock && document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && navigator.wakeLock.request("screen").catch(() => {})); navigator.wakeLock.request("screen").catch(() => {}); } catch (e) {}
look();
