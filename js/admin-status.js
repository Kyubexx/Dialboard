import * as fb from "./fb.js";
import { ask, toast } from "./ui.js";
import { askJson, APP_URL } from "./floor.js";
import { PARTS, STATES, KINDS, partName, clean, older, tidy, openNow } from "./status-info.js?v=2";

const $ = id => document.getElementById(id), esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const when = t => new Date(t).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
let S = null, WS = () => [], err = "", V = {}, repaint = () => {};

export const waiting = w => !!(w.request && !w.request.done);
export function setup(getCompanies, onChange) { WS = getCompanies; repaint = onChange; }
async function load() { try { S = tidy(await fb.readStatus()); err = ""; } catch (e) { S = S || tidy(null); err = "The status page isn't switched on yet. Publish the newest rules in Firebase, then reload this page."; } }
async function save(change, said) {
  const next = JSON.parse(JSON.stringify(S)); change(next);
  try { await fb.saveStatus(next); } catch (e) { paint(); throw new Error(String(e.code).includes("permission") ? "Firebase said no. Publish the newest rules, then try again." : fb.nice(e)); }
  S = tidy(next); paint(); if (said) toast(said);
}
const quick = (change, said) => save(change, said).catch(e => toast(e.message, true));

const mark = (s, n) => { if (n.kind !== "info") n.parts.forEach(p => { s.parts[p] = n.kind; }); };
const unmark = (s, n) => n.parts.forEach(p => { s.parts[p] = "ok"; s.list.filter(x => !x.done && x.id !== n.id && x.parts.includes(p)).forEach(x => mark(s, { kind: x.kind, parts: [p] })); });

export async function open() { if (!S) { paint(); await load(); } paint(); check(); }
function check(again) {
  WS().forEach(async w => {
    const url = String((w.links || {}).ops || "").split("?")[0]; if (!APP_URL.test(url) || (V[w.slug] && !again)) return;
    V[w.slug] = { busy: true }; try { V[w.slug] = { v: clean((await askJson(url, { action: "ops_rev" }, { signal: AbortSignal.timeout(25000) })).v) }; } catch (e) { V[w.slug] = { v: "" }; } versions();
  }); versions();
}
export function versions() {
  const box = $("stCos"); if (!box || !S) return; const list = WS().filter(w => (w.links || {}).ops).sort((a, b) => waiting(b) - waiting(a) || String(a.name).localeCompare(b.name));
  box.innerHTML = list.map(w => {
    const x = V[w.slug] || {}, r = w.request, old = x.v && older(x.v, S.latest.app), p = x.busy ? ["Checking…", "s-canceled"] : !x.v ? ["No answer", "s-past_due"] : old ? [x.v + " · behind", "s-trial"] : [x.v, "s-active"];
    return `<div class="need ${waiting(w) ? "hot" : ""}"><i>${waiting(w) ? "✨" : x.busy ? "⏳" : !x.v ? "🔌" : old ? "⬆️" : "✅"}</i><div><b>${esc(w.name)} <span class="pill big ${p[1]}">${esc(p[0])}</span></b><p>${waiting(w) ? esc(`${r.by} asked for an update${r.note ? ": " + r.note : "."}`) : `<a class="link" href="#${esc(w.slug)}">Open</a>`}</p></div>${waiting(w) ? `<button class="btn b-ink" type="button" data-answer="${esc(w.slug)}">Answer</button>` : ""}</div>`;
  }).join("") || '<p class="hint">No company has an app address yet.</p>';
}
function card(n) {
  const about = n.parts.map(partName).join(", ");
  return `<article class="box st-n ${n.done ? "" : "on"}"><p class="sub">${n.done ? "Finished " + esc(when(n.done)) : esc(KINDS[n.kind])}${about ? " · " + esc(about) : ""}</p><h3>${esc(n.title)}</h3><ul class="tl">${n.log.slice().reverse().map(l => `<li><span>${esc(l.x)}</span><small>${esc(when(l.t))}</small></li>`).join("")}</ul>
    <div class="row-btns">${n.done ? "" : `<button class="btn b-ink" type="button" data-fixed="${esc(n.id)}">${n.kind === "info" ? "Take it down" : n.kind === "work" ? "It's finished" : "It's fixed"}</button><button class="btn b-soft" type="button" data-more="${esc(n.id)}">Add an update</button>`}<button class="chip warn" type="button" data-drop="${esc(n.id)}">Delete</button></div></article>`;
}
function paint() {
  const b = $("stBody"); if (!b) return; if (!S) { b.innerHTML = '<div class="spin" style="margin:60px auto"></div>'; return; }
  const live = openNow(S), past = S.list.filter(n => n.done).sort((a, c) => c.done - a.done);
  b.innerHTML = `${err ? `<div class="callout" style="margin-bottom:16px"><div><b>Not switched on yet</b><p>${esc(err)}</p></div></div>` : ""}
    ${live.map(card).join("")}
    <div class="cols" style="margin-top:0"><div class="box"><h3>Every part</h3><p class="sub">Changes show on the page right away.</p><div class="st-parts">${PARTS.map(([id, name, icon]) => `<label><span>${icon} ${name}</span><select data-part="${id}" aria-label="${name}">${Object.entries(STATES).map(([k, v]) => `<option value="${k}" ${S.parts[id] === k ? "selected" : ""}>${v[0]}</option>`).join("")}</select></label>`).join("")}</div></div>
    <form class="box" id="stVer" novalidate><h3>Newest versions</h3><p class="sub">Companies on an older one can ask for the update.</p><div class="grid2" style="margin-top:14px"><label class="field">Dialboard<input class="inp" name="app" maxlength="12" value="${esc(S.latest.app)}"></label><label class="field">Sideboard<input class="inp" name="sidebar" maxlength="12" value="${esc(S.latest.sidebar)}"></label><label class="field">Companion<input class="inp" name="android" maxlength="12" value="${esc(S.latest.android)}"></label></div><label class="field" style="margin-top:12px">What's new (optional)<textarea class="inp" name="news" rows="3" maxlength="600" placeholder="Pasting sales is smarter, and reps can undo.">${esc(S.news)}</textarea></label><button class="btn b-ink" type="submit" style="margin-top:14px">Save</button></form></div>
    <div class="hd" style="margin:36px 0 14px"><h2 class="sec" style="margin:0">Who's on what</h2><button class="btn b-soft" type="button" id="stCheck">Check again</button></div><div class="needs" id="stCos"></div>
    ${past.length ? `<h2 class="sec">Past notices</h2>${past.map(card).join("")}` : ""}`;
  versions();
}
function post() {
  ask({ title: "Post a notice", icon: "📣", ok: "Post it", html: `<div class="chips" role="radiogroup" aria-label="Kind">${Object.entries(KINDS).map(([k, t], i) => `<label><input type="radio" name="kind" value="${k}" ${i ? "" : "checked"}><span>${t}</span></label>`).join("")}</div>
    <label class="field" style="margin-top:14px">Headline<input class="inp" name="title" maxlength="120" placeholder="TV boards aren't updating" autofocus></label><label class="field" style="margin-top:12px">Details<textarea class="inp" name="text" rows="3" maxlength="900" placeholder="We found the problem and we're fixing it now."></textarea></label>
    <div class="field" style="margin-top:12px">What does it affect?<div class="chips">${PARTS.map(([id, n, i]) => `<label><input type="checkbox" name="part" value="${id}"><span>${i} ${n}</span></label>`).join("")}</div></div><p class="hint" style="margin-top:12px">Anyone can read this page, so don't name a company.</p>`,
    onOk: async d => {
      const title = d.querySelector("[name=title]").value.trim(), text = d.querySelector("[name=text]").value.trim(); if (title.length < 3) throw new Error("Write a headline.");
      const n = { id: Date.now().toString(36), title, kind: d.querySelector("[name=kind]:checked").value, parts: [...d.querySelectorAll("[name=part]:checked")].map(x => x.value), at: Date.now(), done: 0, log: text ? [{ t: Date.now(), x: text }] : [] };
      await save(s => { s.list.unshift(n); s.list = s.list.filter((x, i) => i < 20 || !x.done).slice(0, 20); mark(s, n); }, "Posted");
    } });
}
document.addEventListener("click", e => {
  const q = k => { const b = e.target.closest(`[data-${k}]`); return b && b.dataset[k]; }, by = (s, id) => s.list.find(n => n.id === id); let id;
  if (e.target.closest("#stPost")) return post(); if (e.target.closest("#stCheck")) return check(true);
  if ((id = q("more"))) return ask({ title: "Add an update", ok: "Post it", html: '<label class="field">What changed?<textarea class="inp" name="t" rows="3" maxlength="900" autofocus></textarea></label>', onOk: d => { const t = d.querySelector("[name=t]").value.trim(); if (!t) throw new Error("Write something first."); return save(s => { by(s, id).log.push({ t: Date.now(), x: t }); }, "Posted"); } });
  if ((id = q("fixed"))) return ask({ title: by(S, id).kind === "info" ? "Take this down?" : "All sorted?", text: "It moves to past notices, and the parts it named go back to Working.", ok: "Yes", html: '<label class="field">Last word (optional)<textarea class="inp" name="t" rows="2" maxlength="900" placeholder="Fixed. Reload your TV if it still looks stuck."></textarea></label>', onOk: d => { const t = d.querySelector("[name=t]").value.trim(); return save(s => { const n = by(s, id); n.done = Date.now(); if (t) n.log.push({ t: Date.now(), x: t }); unmark(s, n); }, "Done"); } });
  if ((id = q("drop"))) return ask({ title: "Delete this notice?", text: "It disappears from the status page for good.", ok: "Delete", danger: true, icon: "🗑️", onOk: () => save(s => { const n = by(s, id); s.list = s.list.filter(x => x !== n); if (!n.done) unmark(s, n); }, "Deleted") });
  if ((id = q("answer"))) {
    const w = WS().find(x => x.slug === id), v = (V[id] || {}).v; return ask({ title: `Answer ${w.name}`, text: `${w.request.by} asked while on ${w.request.have || "an unknown version"}.${v ? ` They're on ${v} now.` : ""}`, ok: "Mark it done", html: '<label class="field">Say something back (optional)<textarea class="inp" name="t" rows="2" maxlength="500" placeholder="You\'re on the newest version. Reload Operations to see it."></textarea></label>',
      onOk: async d => { const t = d.querySelector("[name=t]").value.trim(); try { await fb.answerRequest(id, true, t); } catch (x) { throw new Error(fb.nice(x)); } w.request = Object.assign({}, w.request, { done: true, reply: t }); versions(); repaint(); toast("They'll see that on the status page"); } });
  }
});
document.addEventListener("change", e => { const p = e.target.dataset && e.target.dataset.part; if (p) quick(s => { s.parts[p] = e.target.value; }, partName(p) + ": " + STATES[e.target.value][0]); });
document.addEventListener("submit", e => { if (e.target.id !== "stVer") return; e.preventDefault(); const f = e.target; if (![f.app, f.sidebar, f.android].every(i => /^\d+(\.\d+){0,3}$/.test(i.value.trim()))) return toast("Versions look like 2.5.0", true); quick(s => { s.latest = { app: f.app.value.trim(), sidebar: f.sidebar.value.trim(), android: f.android.value.trim() }; s.news = f.news.value.trim(); }, "Saved"); });
