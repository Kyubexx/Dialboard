import * as fb from "./fb.js";
import { toast } from "./ui.js";
import { zip } from "./zip.js";
import { NAMES, layout } from "./release.js";

const $ = id => document.getElementById(id), enc = s => new TextEncoder().encode(s);
const INFO = {
  server: ["The code behind sign-up, billing and downloads.", false],
  rules: ["The Firebase rules to publish.", false],
  app: ["The 8 files every company runs on.", true],
  sideboard: ["The Chrome sidebar for reps.", true],
  companion: ["The Android app.", true]
};
let R = null, busy = false, err = "";

const own = async p => {
  const r = await fetch("/" + p + "?t=" + Date.now(), { cache: "no-store" });
  if (!r.ok) throw Object.assign(new Error(p), { code: "say", say: "Couldn't load " + p + ". Try again." });
  return [p.split("/")[1], new Uint8Array(await r.arrayBuffer())];
};
async function release() { if (!R) R = await fb.getRelease(); return R; }
async function part(k) {
  if (k === "server") return Promise.all(["apps-script/Code.gs", "apps-script/appsscript.json"].map(own));
  if (k === "rules") return Promise.all(["firebase/firestore.rules", "firebase/firebase.json"].map(own));
  const r = await release();
  if (k === "app") return r.app;
  if (k === "sideboard") return r.sideboard ? [["Dialboard-Sideboard.zip", new Uint8Array(await zip(r.sideboard.map(([n, b]) => ["Dialboard Sideboard/" + n, b])).arrayBuffer())]] : null;
  return r.apk ? [[r.apk.name, r.apk.bytes]] : null;
}
function save(blob, name) {
  const l = document.createElement("a"); l.href = URL.createObjectURL(blob); l.download = name; document.body.append(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(l.href), 60000);
}
async function run(task) {
  if (busy) return; busy = true; paint();
  try { await task(); } catch (e) { toast(e.say || "The download didn't start. Try again in a minute.", true); } finally { busy = false; paint(); }
}
const everything = () => run(async () => {
  toast("Putting it together…"); const p = {};
  for (const k of Object.keys(NAMES)) p[k] = await part(k).catch(e => { if (!INFO[k][1]) throw e; return null; });
  const v = (await release().catch(() => null) || {}).version || "";
  save(zip(layout(v || "latest", p)), "Dialboard v" + (v || "latest") + ".zip"); toast("Dialboard v" + (v || "latest") + ".zip is downloading");
});
const one = k => run(async () => {
  const f = await part(k);
  if (!f || !f.length) throw Object.assign(new Error(k), { code: "say", say: NAMES[k].slice(2) + " isn't loaded into the Dialboard Server yet." });
  if (f.length === 1) save(new Blob([f[0][1]]), f[0][0]); else save(zip(f), NAMES[k].slice(2) + ".zip");
  toast(NAMES[k].slice(2) + " is downloading");
});
function status(k) {
  if (!INFO[k][1]) return ["Ready", true];
  if (err) return ["Can't check", false];
  if (!R) return ["Checking…", false];
  const ok = k === "app" ? R.app : k === "sideboard" ? R.sideboard : R.apk;
  return ok ? ["Ready", true] : ["Not added yet", false];
}
function paint() {
  const b = $("dlBody"); if (!b) return;
  b.innerHTML = `<div class="box dlbig"><div><h3>Everything in one file</h3><p>${R ? "Dialboard v" + R.version + (R.sideboardVersion ? " · Sideboard " + R.sideboardVersion : "") : "All five parts and a READ ME FIRST."}</p></div><button class="btn b-ink" type="button" data-all="1"${busy ? " disabled" : ""}>${busy ? "Working…" : "Download everything"}</button></div>
    <div class="dls">${Object.keys(NAMES).map(k => { const [t, ok] = status(k); return `<div class="box dl"><h3>${NAMES[k]}</h3><span class="tag${ok ? " ok" : ""}">${t}</span><p>${INFO[k][0]}</p><button class="btn b-soft" type="button" data-one="${k}"${busy ? " disabled" : ""}>Download</button></div>`; }).join("")}</div>
    ${err ? `<p class="dlnote">${err}</p>` : ""}`;
}
export async function open() {
  paint();
  if (!R && !err) { try { await release(); } catch (e) { err = e.say || "The Dialboard Server didn't answer."; R = null; } paint(); }
}
document.addEventListener("click", e => {
  const a = e.target.closest("[data-all]"), o = e.target.closest("[data-one]");
  if (a) everything(); else if (o) one(o.dataset.one);
});
