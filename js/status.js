import * as fb from "./fb.js";
import { ask, toast } from "./ui.js";
import { askJson } from "./floor.js";
import { PARTS, STATES, KINDS, partName, clean, older, tidy, openNow, overall } from "./status-info.js?v=2";

const $ = id => document.getElementById(id), esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const MAIL = ((window.DIALBOARD_CONFIG || {}).contact || {}).email || "hello@getdialboard.com";
const when = t => new Date(t).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }), day = t => new Date(t).toLocaleDateString(undefined, { month: "long", day: "numeric" });
let S = null, M = null;

const SAY = { ok: ["No known problems", ""], info: ["No known problems", "There's one thing to know about below."], work: ["Maintenance under way", "Some parts may be off for a bit. Details are below."], slow: ["Something's not right", "We know about it. Details are below."], down: ["Something's down", "We know about it and we're on it."] };
function notice(n, live) {
  const about = n.parts.map(partName).join(", ");
  return `<article class="ntc ${live ? "now-on" : ""}"><p class="k">${live ? esc(KINDS[n.kind]) : "Finished " + esc(when(n.done))}${about ? " · " + esc(about) : ""}</p><h3>${esc(n.title)}</h3>${n.log.length ? `<ol>${n.log.slice().sort((a, b) => b.t - a.t).map(l => `<li><time>${esc(when(l.t))}</time><span>${esc(l.x)}</span></li>`).join("")}</ol>` : ""}</article>`;
}
async function status() {
  try { S = tidy(await fb.readStatus()); }
  catch (e) { if (S) return; $("now").dataset.s = "wait"; $("nowT").textContent = "We can't check right now"; $("nowP").textContent = "That could be us or your internet. Email " + MAIL + " if something's wrong."; $("parts").closest("section").hidden = true; return paintMine(); }
  const o = overall(S), live = openNow(S), past = S.list.filter(n => n.done && Date.now() - n.done < 60 * 86400000).sort((a, b) => b.done - a.done);
  $("now").dataset.s = o; $("nowT").textContent = SAY[o][0]; $("nowP").textContent = live.length || o === "ok" ? SAY[o][1] || "If something looks broken to you, sign in and tell us." : "See which part below.";
  $("parts").closest("section").hidden = false; $("parts").innerHTML = PARTS.map(([id, name, icon]) => `<li><span aria-hidden="true">${icon}</span><span>${name}</span><span class="s" style="color:${STATES[S.parts[id]][1]}">${STATES[S.parts[id]][0]}</span></li>`).join("");
  $("open").innerHTML = live.sort((a, b) => b.at - a.at).map(n => notice(n, true)).join(""); $("pastBox").hidden = !past.length; $("past").innerHTML = past.map(n => notice(n)).join("");
  paintMine();
}

const addon = k => !!(M.plan && (M.plan.addons || []).includes(k));
function paintMine() {
  const box = $("mine"); if (!M) return; box.classList.toggle("first", !!M.slug); if (S && overall(S) === "ok") $("nowP").textContent = M.out ? "If something looks broken to you, sign in and tell us." : M.slug ? "If something looks broken to you, tell us below." : "";
  if (M.out) { box.innerHTML = `<h2>Your workspace</h2><p class="sub">Sign in to see which version you're on, check that your own Dialboard is answering, and ask for an update.</p><a class="btn b-ink" href="/login?next=%2Fstatus">Sign in</a>`; return; }
  if (M.staff) { box.innerHTML = `<h2>You run this page</h2><p class="sub">Change what it says, post a notice and see every company's version from your admin page.</p><a class="btn b-ink" href="/admin#status">Open in admin</a>`; return; }
  if (M.none) { box.innerHTML = `<h2>Your workspace</h2><p class="sub">${esc(M.none)}</p><a class="btn b-ink" href="/login">Go to my Dialboard</a>`; return; }
  const top = S ? S.latest : tidy(null).latest, behind = M.v && older(M.v, top.app), r = M.req, waiting = r && !r.done && !(r.at && M.v && !behind);
  const app = !M.url ? `<div class="say">We're still setting up your Dialboard. Your version shows here once it's ready.</div>`
    : M.busy ? `<div class="say">Asking your Dialboard…</div>`
    : M.v ? `<div class="ver"><b>${esc(M.v)}</b><span>${behind ? "Newest is " + esc(top.app) : "The newest version"}</span></div>` + (behind ? "" : `<div class="say good">Your Dialboard is up to date and answering.</div>`)
    : `<div class="say bad">Your Dialboard didn't answer. Check your internet, then try again. If it still doesn't, tell us.</div>`;
  box.innerHTML = `<h2>${esc(M.name)}</h2>${app}
    ${behind && S && S.news ? `<p class="sub"><b>What's new:</b> ${esc(S.news)}</p>` : ""}
    ${waiting ? `<div class="say new">${r.by === M.email ? "You" : esc(r.by)} asked for an update${r.at ? " on " + esc(day(r.at.toMillis())) : ""}. We'll take care of it.</div>` : r && r.done && r.reply ? `<div class="say">Dialboard says: ${esc(r.reply)}</div>` : ""}
    <div class="st-acts">${behind && !waiting ? `<button class="btn b-ink" type="button" data-do="update">Ask for the update</button>` : ""}<button class="btn b-soft" type="button" data-do="broken">Something's broken</button>${M.url ? `<button class="btn b-soft" type="button" data-do="again" ${M.busy ? "disabled" : ""}>Check again</button>` : ""}</div>
    ${addon("extension") || addon("android") ? `<div class="also">${addon("extension") ? `<span><b>Sideboard:</b> newest is ${esc(top.sidebar)}. Yours is listed at chrome://extensions.</span>` : ""}${addon("android") ? `<span><b>Dialboard Companion:</b> newest is ${esc(top.android)}. Yours is under App info on the phone.</span>` : ""}<a class="link" href="/${esc(M.slug)}#downloads">Get the newest downloads</a></div>` : ""}`;
}
async function version() {
  if (!M.url) return; M.busy = true; paintMine();
  try { const j = await askJson(M.url, { action: "ops_rev" }, { signal: AbortSignal.timeout(25000) }); M.v = clean(j.v); } catch (e) { M.v = ""; }
  M.busy = false; paintMine();
}
fb.onUser(async u => {
  const a = $("topLink"); a.hidden = false;
  if (!u || !u.emailVerified) { M = { out: true }; return paintMine(); }
  a.textContent = "My Dialboard"; a.href = "/login";
  if (fb.isStaff(u)) { a.textContent = "Admin"; a.href = "/admin#status"; M = { staff: true }; return paintMine(); }
  try {
    const to = await fb.whereTo(); if (to.kind !== "home") { M = { none: to.kind === "pending" ? "An admin from your company still needs to approve you." : "This account isn't in a workspace yet." }; return paintMine(); }
    a.href = "/" + to.slug; const [w, req] = await Promise.all([fb.loadWorkspace(to.slug), fb.readRequest(to.slug)]);
    M = { slug: to.slug, name: (w.ws && w.ws.name) || to.name, plan: w.plan, email: u.email.toLowerCase(), req, url: String((w.links || {}).ops || "").split("?")[0] }; paintMine(); version();
  } catch (e) { M = { none: fb.nice(e) }; paintMine(); }
});

const send = (topic, message) => fb.sendSupport({ company: M.name, topic, message, phone: "" });
$("mine").addEventListener("click", e => {
  const b = e.target.closest("[data-do]"), what = b && b.dataset.do; if (!b) return; if (what === "again") { status(); return version(); }
  if (what === "update") return ask({ title: `Update to ${S ? S.latest.app : "the newest version"}?`, text: "We install it for you. Nothing on your floor is lost.", icon: "✨", ok: "Ask for it", html: `<label class="field">Anything we should know? (optional)<textarea class="inp" name="note" rows="3" maxlength="500" placeholder="A good time is after 6 pm"></textarea></label>`,
    onOk: async d => {
      const note = d.querySelector("[name=note]").value.trim(); await send("Update", `Please update us from ${M.v} to ${S ? S.latest.app : "the newest"}.${note ? " " + note : ""}`);
      await fb.askUpdate(M.slug, M.v, note).catch(() => {}); M.req = (await fb.readRequest(M.slug)) || { by: M.email, done: false }; paintMine(); toast("Sent. We'll take care of it");
    } });
  ask({ title: "What's broken?", text: "A real person reads this.", icon: "🛠️", ok: "Send", html: `<label class="field">Where is it?<select class="inp" name="part">${PARTS.map(([id, n]) => `<option>${n}</option>`).join("")}<option>Not sure</option></select></label><label class="field" style="margin-top:12px">What do you see?<textarea class="inp" name="msg" rows="4" maxlength="1500" placeholder="The TV is stuck on yesterday's board…"></textarea></label>`,
    onOk: async d => { const t = d.querySelector("[name=msg]").value.trim(); if (t.length < 5) throw new Error("Write a little about what you see."); await send("Technical", `${d.querySelector("[name=part]").value}: ${t} (version ${M.v || "didn't answer"})`); toast("Sent. We'll get back to you by email"); } });
});
status(); setInterval(() => { if (!document.hidden) status(); }, 90000); document.addEventListener("visibilitychange", () => { if (!document.hidden) status(); });
