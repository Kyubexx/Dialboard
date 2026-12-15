// getdialboard.com/admin: Dialboard staff only. Workspaces come from Firebase; leads live in your Google Sheet.
import * as fb from "./fb.js";
import { FLAGS, QUESTIONS, effectiveFlags } from "./flags.js";

const $ = id => document.getElementById(id), CFG = window.DIALBOARD_CONFIG || {}, DAY = 86400000;
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const day = t => t ? new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric", year: new Date(t).getFullYear() === new Date().getFullYear() ? undefined : "numeric" }) : "";
const iso = t => { const d = new Date(t); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
function toast(t) { const el = $("toast"); el.textContent = t; el.classList.add("on"); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove("on"), 3200); }
let WS = [], LEADS = null, STATUSES = [], leadErr = "";

let started = false;
fb.onUser(async u => {
  if (started) return; started = true;
  if (!u) return location.replace("/login?next=" + encodeURIComponent("/admin" + location.search + location.hash));
  if (!fb.isStaff(u)) { $("loading").hidden = true; $("denied").hidden = false; return; }
  $("me").hidden = false; $("meName").textContent = $("mmName").textContent = u.displayName || "Staff"; $("meEmail").textContent = $("mmEmail").textContent = u.email; $("meAv").textContent = (u.displayName || u.email)[0].toUpperCase();
  try { WS = await fb.allWorkspaces(); } catch (e) { toast(fb.nice(e)); }
  WS.sort((a, b) => ((b.createdAt || {}).seconds || 0) - ((a.createdAt || {}).seconds || 0));
  $("loading").hidden = true; $("main").hidden = false; showTab(); paint();
  await loadLeads(); syncNotices();
});
const menu = on => { $("meMenu").hidden = !on; $("meAv").setAttribute("aria-expanded", on); };
$("meAv").addEventListener("click", e => { e.stopPropagation(); menu($("meMenu").hidden); });
document.addEventListener("click", e => { if (!e.target.closest("#meMenu")) menu(false); });
$("topOut").addEventListener("click", () => fb.signOut().then(() => location.replace("/login")));

// ── tabs: #overview, #workspaces, #leads, #messages, or #<workspace> to open one ──
const TABS = ["overview", "workspaces", "leads", "messages"];
function showTab() {
  const h = location.hash.slice(1), one = WS.find(w => w.slug === h), t = one ? "workspaces" : TABS.includes(h) ? h : "overview";
  TABS.forEach(x => { $("t-" + x).hidden = x !== t; }); document.querySelectorAll("#tabs a").forEach(a => a.classList.toggle("on", a.hash === "#" + t));
  $("wsOne").hidden = !one; if (one) { drawOne(one); $("wsOne").scrollIntoView({ block: "start", behavior: "smooth" }); }
}
addEventListener("hashchange", showTab);

// ── one word for where a workspace stands ──
const until = w => (w.access && w.access.until ? w.access.until.toMillis() : 0);
function state(w) {
  if (!w.approved) return "waiting"; const a = w.access; if (!a) return "setup";
  if (a.status === "active") return "paid"; if (a.status === "canceled") return "canceled";
  if (until(w) < Date.now()) return "ended"; return a.status === "past_due" ? "past_due" : "trial";
}
const LABEL = { waiting: ["Wants approval", "s-past_due"], setup: ["Needs a plan", "s-past_due"], paid: ["Paid", "s-active"], trial: ["Trial", "s-trial"], past_due: ["Payment due", "s-past_due"], ended: ["Trial ended", "s-canceled"], canceled: ["Canceled", "s-canceled"] };
const pill = w => { const [t, c] = LABEL[state(w)]; return `<span class="pill big ${c}">${t}${state(w) === "trial" ? " · " + Math.max(1, Math.ceil((until(w) - Date.now()) / DAY)) + "d left" : ""}</span>`; };
const linksN = w => (w.links.code ? 1 : 0);
const admins = w => w.members.filter(m => m.role === "admin" && m.status === "active");

// ── overview ──
const bars = (rows, empty) => { const max = Math.max(1, ...rows.map(r => r[1])); return rows.length && rows.some(r => r[1]) ? rows.map(([l, n, note]) => `<div class="bar"><span>${esc(l)}</span><i><b style="width:${n / max * 100}%"></b></i><em>${n}${note ? ` <small>${esc(note)}</small>` : ""}</em></div>`).join("") : `<p class="hint">${empty}</p>`; };
const count = list => { const c = {}; list.forEach(x => { c[x] = (c[x] || 0) + 1; }); return c; };
function paint() {
  const by = count(WS.map(state)), L = LEADS || [], today = iso(Date.now()), open = L.filter(l => !["Won", "Lost"].includes(l.status));
  const price = w => Number(String((w.billing && w.billing.price) || (CFG.billing || {}).price || "").replace(/,/g, "").match(/\d+(\.\d+)?/)?.[0]) || 0;
  const money = WS.filter(w => state(w) === "paid").reduce((t, w) => t + price(w), 0), soon = WS.filter(w => state(w) === "trial" && until(w) - Date.now() < 3 * DAY), due = open.filter(l => l.follow_up && l.follow_up <= today);
  const tile = (n, l) => `<div class="stat"><b>${n}</b><span>${l}</span></div>`, na = LEADS ? null : "–";
  $("stats").innerHTML = tile(by.paid || 0, "Paying customers") + tile("$" + money.toLocaleString(), "From paid plans") + tile(by.trial || 0, "On a trial") + tile(na || L.filter(l => Date.now() - l.created < 7 * DAY).length, "New leads this week") + tile(na || due.length, "Follow-ups due");
  const need = [];
  WS.forEach(w => {
    const s = state(w), go = `<a class="chip" style="text-decoration:none" href="#${esc(w.slug)}">Open</a>`;
    if (s === "waiting") need.push(`<div><span><b>${esc(w.name)}</b> is waiting for approval</span>${go}</div>`);
    else if (s === "setup") need.push(`<div><span><b>${esc(w.name)}</b> needs a trial or plan</span>${go}</div>`);
    else if (["trial", "paid"].includes(s) && !w.links.ops) need.push(`<div><span><b>${esc(w.name)}</b> has no app address yet</span>${go}</div>`);
    else if (soon.includes(w)) need.push(`<div><span><b>${esc(w.name)}</b>'s trial ends ${day(until(w))}</span>${go}</div>`);
    else if (s === "past_due" || s === "ended") need.push(`<div><span><b>${esc(w.name)}</b>: ${LABEL[s][0].toLowerCase()}</span>${go}</div>`);
  });
  if (due.length) need.push(`<div><span><b>${due.length}</b> lead follow-up${due.length === 1 ? "" : "s"} due</span><a class="chip" style="text-decoration:none" href="#leads">Open</a></div>`);
  if (leadErr) need.unshift(`<div><span>${esc(leadErr)}</span></div>`);
  $("needs").innerHTML = need.join("") || '<p class="hint">All caught up.</p>';
  const order = ["New", "Contacted", "Demo booked", "Trial", "Won"], reached = l => l.status === "Lost" ? Math.max(0, ...l.activity.filter(a => a.k === "status").map(a => order.indexOf(a.x.split("→ ").pop()))) : order.indexOf(l.status);
  const f = order.map((s, i) => L.filter(l => reached(l) >= i).length);
  $("funnel").innerHTML = bars(order.map((s, i) => [s === "New" ? "All leads" : s, f[i], i && f[0] ? Math.round(f[i] / f[0] * 100) + "%" : ""]), LEADS ? "No leads yet." : "Connect your lead list to see this.");
  $("funnelSub").textContent = f[0] ? `${Math.round(f[4] / f[0] * 100)}% of leads became customers.` : "";
  const ans = WS.map(w => w.onboarding && w.onboarding.answers).filter(Boolean);
  $("answers").innerHTML = ans.length ? QUESTIONS.map(q => { const c = count(ans.flatMap(a => [].concat(a[q.id] || []))); return `<details class="ans"><summary>${esc(q.q)}</summary><div class="bars">${bars(q.a.map(([v, l]) => [l, c[v] || 0]), "No answers yet.")}</div></details>`; }).join("") + `<p class="hint" style="margin-top:8px">${WS.length - ans.length} skipped the questions.</p>` : '<p class="hint">No answers yet.</p>';
  const live = WS.filter(w => ["paid", "trial", "past_due"].includes(state(w))), eff = live.map(w => effectiveFlags((w.config || {}).flags, w.access.locks, w.access.addons));
  $("features").innerHTML = bars(FLAGS.map(x => [x.name, eff.filter(e => e[x.id]).length]).sort((a, b) => b[1] - a[1]).slice(0, 8), "No live workspaces yet.");
  $("sources").innerHTML = bars(Object.entries(count(L.map(l => l.source.startsWith("Support:") ? "Support message" : l.source || "Unknown"))).sort((a, b) => b[1] - a[1]).slice(0, 8), LEADS ? "No leads yet." : "Connect your lead list to see this.");
  $("traffic").innerHTML = CFG.cloudflareAnalytics ? 'Visits, pages and countries are in <a class="link" href="https://dash.cloudflare.com/?to=/:account/web-analytics" target="_blank" rel="noopener">Cloudflare Web Analytics ↗</a>' : "Add a Cloudflare Web Analytics token to js/config.js to start counting visits. It's free and uses no cookies.";
  $("wsRows").innerHTML = WS.map(w => `<tr><td><a class="link" href="#${esc(w.slug)}">${esc(w.name)}</a></td><td>${esc(fb.address(w.slug))}</td><td>${pill(w)}</td><td>${w.members.filter(m => m.status === "active").length}</td><td>${linksN(w) ? "App linked" : "No app yet"}</td><td>${w.createdAt ? day(w.createdAt.seconds * 1000) : ""}</td></tr>`).join("") || '<tr><td colspan="6" class="hint">No workspaces yet.</td></tr>';
  const opts = [["all", "Every live workspace"], ["trial", "Everyone on a trial"], ["paid", "Every paying customer"]].concat(WS.map(w => ["w:" + w.slug, w.name])); const cur = $("msgTo").value;
  $("msgTo").innerHTML = opts.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join(""); if (cur) $("msgTo").value = cur; msgCount();
}

// ── one workspace ──
const STEPS = ["Sheet and Apps Script made", "Script properties set, setup run", "Web app deployed", "App address saved here", "Signed in once to switch it on", "TVs approved", "Sidebar sent", "Walked them through it"];
function drawOne(w) {
  const a = w.access || { status: "trial", locks: {}, addons: [], seats: w.onboarding ? ({ 1: 1, 2: 2, "3+": 3 })[w.onboarding.answers.hosts] || 1 : 1 }, b = w.billing || {}, st = w.staff || {}, end = until(w) || Date.now() + ((CFG.billing || {}).trialDays || 7) * DAY;
  const ans = w.onboarding && w.onboarding.answers, sel = (v, o) => o.map(([k, l]) => `<option value="${k}" ${k === v ? "selected" : ""}>${l}</option>`).join("");
  $("wsOne").innerHTML = `<div class="ph"><div><h2>${esc(w.name)} ${pill(w)}</h2><p class="sub">${esc(fb.address(w.slug))} · ${esc(w.domain)} · ${esc(w.size || "?")} reps · ${admins(w).map(m => esc(m.email)).join(", ")}</p></div>
      <div class="row-btns" style="margin:0">${w.approved ? "" : '<button class="chip go" type="button" data-do="approve">Approve and start trial</button>'}<a class="chip" style="text-decoration:none" href="/${esc(w.slug)}#settings">Their settings</a><button class="chip" type="button" data-do="mail">Email their admins</button></div></div>
    <form id="appForm" novalidate><h3 class="h3">App address</h3>
      <p class="hint" style="margin-bottom:10px">Their Apps Script web app. Change it here and everything follows: Operations at the next sign-in, TVs and sidebars within 15 minutes.</p>
      <div class="inv"><input class="inp" name="url" aria-label="App address" placeholder="https://script.google.com/macros/s/…/exec" value="${esc(arriving(w) || (w.links.ops || "").split("?")[0])}"><button class="btn b-ink" type="submit">Save address</button></div>
      <div class="err" id="appErr" style="margin-top:8px"></div>
      ${w.links.code ? `<div class="lk"><b>📺 TV link</b><code>${esc(w.links.display)}</code><button class="chip" type="button" data-copy="${esc(w.links.display)}">Copy</button></div><div class="lk"><b>🔑 Setup code</b><code>${esc(w.links.code)}</code><button class="chip" type="button" data-copy="${esc(w.links.code)}">Copy</button><button class="chip warn" type="button" data-do="recode">New code</button></div>` : ""}</form>
    <form id="planForm" novalidate style="margin-top:26px"><h3 class="h3">Plan & access</h3><div class="grid2">
      <label class="field">Status<select class="inp" name="status">${sel(a.status, [["trial", "Free trial"], ["active", "Paid"], ["past_due", "Payment due (works until the date)"], ["canceled", "Canceled (off now)"]])}</select></label>
      <label class="field">Trial or grace period ends<input class="inp" type="date" name="until" value="${iso(end)}"></label>
      <label class="field">Host seats: people in Operations at once<input class="inp" type="number" name="seats" min="1" max="50" value="${a.seats}"></label>
      <div class="field">Paid add-ons<div class="chips"><label><input type="checkbox" name="addon" value="extension" ${a.addons.includes("extension") ? "checked" : ""}><span>Chrome sidebar</span></label><label><input type="checkbox" name="addon" value="android" ${a.addons.includes("android") ? "checked" : ""}><span>Android app</span></label></div></div>
      <label class="field">Plan name<input class="inp" name="plan" maxlength="60" value="${esc(b.plan || "")}" placeholder="Dialboard"></label>
      <label class="field">Price they see<input class="inp" name="price" maxlength="40" value="${esc(b.price || "")}" placeholder="${esc((CFG.billing || {}).price || "")}"></label>
      <label class="field" style="grid-column:1/-1">Their own payment link (optional)<input class="inp" name="payLink" value="${esc(b.payLink || "")}" placeholder="https://buy.stripe.com/…"></label>
      <label class="field" style="grid-column:1/-1">Note shown on their Billing page (optional)<input class="inp" name="note" maxlength="300" value="${esc(b.note || "")}"></label></div>
      <details class="ans" style="margin-top:16px"><summary>Feature overrides${Object.keys(a.locks).length ? ` (${Object.keys(a.locks).length})` : ""}</summary><p class="hint">Their admins choose features themselves. An override wins over their choice.</p>
        <div class="ovr">${FLAGS.map(f => `<label><span>${esc(f.name)}</span><select name="lock" data-f="${f.id}">${sel(String(a.locks[f.id]), [["undefined", "Their choice"], ["true", "Always on"], ["false", "Always off"]])}</select></label>`).join("")}</div></details>
      <div class="err" id="planErr" style="margin-top:10px"></div><button class="btn b-ink" type="submit" style="margin-top:14px">Save plan & access</button></form>
    <div class="two-col" style="margin-top:26px"><div><h3 class="h3">Setup checklist</h3>${STEPS.map((s, i) => `<label class="check" style="margin-top:9px"><input type="checkbox" data-step="${i}" ${(st.steps || {})[i] ? "checked" : ""}> ${s}</label>`).join("")}</div>
      <div><h3 class="h3">Private notes</h3><textarea class="inp" id="wsNotes" rows="7" maxlength="4000" style="height:auto;padding:13px 15px" aria-label="Private notes">${esc(st.notes || "")}</textarea><button class="chip" type="button" data-do="notes" style="margin-top:8px">Save notes</button></div></div>
    ${ans ? `<h3 class="h3" style="margin-top:26px">What they told us</h3><dl class="facts">${QUESTIONS.map(q => `<div><dt>${esc(q.q)}</dt><dd>${[].concat(ans[q.id] || []).map(v => esc((q.a.find(x => x[0] === v) || [])[1] || v)).join(", ") || "–"}</dd></div>`).join("")}</dl>` : ""}`;
  $("wsOne").dataset.slug = w.slug;
}
// "Connect it to Dialboard" on a fresh deployment brings its address here. It's only filled in: nothing changes until you save.
function arriving(w) { const a = new URLSearchParams(location.search).get("app") || ""; return location.hash === "#" + w.slug && fb.APP_URL.test(a) ? a : ""; }
const cur = () => WS.find(w => w.slug === $("wsOne").dataset.slug);
async function refresh(slug) { WS = await fb.allWorkspaces(); WS.sort((a, b) => ((b.createdAt || {}).seconds || 0) - ((a.createdAt || {}).seconds || 0)); paint(); const w = WS.find(x => x.slug === slug); if (w) drawOne(w); syncNotices(); }
$("wsOne").addEventListener("click", async e => {
  const cp = e.target.closest("[data-copy]"); if (cp) { try { await navigator.clipboard.writeText(cp.dataset.copy); toast("Copied"); } catch (x) { toast("Couldn't copy. Select it and copy by hand."); } return; }
  const b = e.target.closest("[data-do]"), w = cur(); if (!b || !w) return;
  if (b.dataset.do === "recode") return dialog("<h2>Make a new setup code?</h2><p class=\"sub\">Every TV and sidebar using the old code stops working until you give it the new one. Use this if the code got out.</p>", "Make a new code", async () => { await fb.saveApp(w.slug, w.links.ops.split("?")[0], w.links.code, true); await refresh(w.slug); toast("New code ready"); });
  if (b.dataset.do === "mail") { $("msgTo").value = "w:" + w.slug; $("msgForm").kind.value = "notice"; location.hash = "messages"; return msgCount(); }
  b.disabled = true;
  try {
    if (b.dataset.do === "approve") {
      await fb.approveWorkspace(w); await refresh(w.slug);
      const sent = await notice("approved", WS.find(x => x.slug === w.slug)).catch(() => false);
      toast(sent ? "Approved. They've been emailed." : "Approved, but the email didn't go out. Let them know yourself.");
    }
    if (b.dataset.do === "notes") { await saveStaff(w); toast("Notes saved"); }
  } catch (x) { toast(x.code && x.code.startsWith("tracker") ? x.message : fb.nice(x)); } finally { b.disabled = false; }
});
const saveStaff = w => { const steps = {}; $("wsOne").querySelectorAll("[data-step]").forEach(i => { if (i.checked) steps[i.dataset.step] = true; }); w.staff = { notes: $("wsNotes").value.slice(0, 4000), steps }; return fb.saveStaffNotes(w.slug, w.staff); };
$("wsOne").addEventListener("change", e => { if (e.target.dataset.step) saveStaff(cur()).catch(x => toast(fb.nice(x))); });
$("wsOne").addEventListener("submit", async e => {
  e.preventDefault(); const f = e.target, w = cur(), b = f.querySelector("[type=submit]");
  if (f.id === "appForm") {
    const url = f.url.value.trim().split("?")[0]; $("appErr").textContent = "";
    if (!fb.APP_URL.test(url)) return $("appErr").textContent = "Paste the web app address from Deploy > Manage deployments. It ends in /exec.";
    b.disabled = true; try { await fb.saveApp(w.slug, url, w.links.code); await refresh(w.slug); if (location.search) history.replaceState(null, "", "/admin#" + w.slug); toast("Saved. Everything will move over."); } catch (x) { $("appErr").textContent = fb.nice(x); } finally { b.disabled = false; } return;
  }
  $("planErr").textContent = "";
  const locks = {}; f.querySelectorAll("[data-f]").forEach(s => { if (s.value !== "undefined") locks[s.dataset.f] = s.value === "true"; });
  const payLink = f.payLink.value.trim(), [y, m, d] = f.until.value.split("-").map(Number), was = state(w);
  if (payLink && !/^https:\/\/[^\s"<>]+$/.test(payLink)) return $("planErr").textContent = "The payment link must start with https://";
  if (!y) return $("planErr").textContent = "Pick a date.";
  const access = { status: f.status.value, until: new Date(y, m - 1, d, 23, 59).getTime(), locks, addons: [...f.querySelectorAll("[name=addon]:checked")].map(i => i.value), seats: Math.max(1, Math.min(50, Math.round(Number(f.seats.value) || 1))) };
  b.disabled = true;
  try {
    await fb.savePlan(w.slug, access, { status: access.status, plan: f.plan.value.trim(), price: f.price.value.trim(), renews: f.until.value, payLink, note: f.note.value.trim() }, !!w.config);
    await refresh(w.slug); const now = WS.find(x => x.slug === w.slug); toast("Saved");
    if (was !== "paid" && state(now) === "paid" && confirm("Email their admins that payment went through?")) toast(await notice("paid", now).catch(() => false) ? "Emailed" : "The email didn't go out");
    if (was !== "past_due" && state(now) === "past_due" && confirm("Email their admins that a payment is due?")) toast(await notice("past_due", now).catch(() => false) ? "Emailed" : "The email didn't go out");
  } catch (x) { $("planErr").textContent = fb.nice(x); } finally { b.disabled = false; }
});

// ── emails: the wording lives in the tracker script ──
const people = (w, kind) => admins(w).filter(m => kind !== "update" || (m.notify || {}).email !== false).map(m => ({ email: m.email, name: m.name || "" }));
async function notice(template, w) { const to = people(w, "notice"); if (!to.length) return false; const r = await fb.tracker("send", { template, to, company: w.name, page: "https://" + fb.address(w.slug), until: until(w) }); return r.sent > 0; }
// The script reminds trials by itself, two days before they end, from this list.
function syncNotices() { if (!LEADS) return; fb.tracker("workspaces", { list: WS.filter(w => w.access).map(w => ({ slug: w.slug, name: w.name, status: w.access.status, until: until(w), page: "https://" + fb.address(w.slug), to: people(w, "notice") })) }).catch(() => {}); }

// ── messages ──
function targets() { const v = $("msgTo").value; return v.startsWith("w:") ? WS.filter(w => "w:" + w.slug === v) : WS.filter(w => v === "all" ? ["paid", "trial", "past_due"].includes(state(w)) : state(w) === v); }
function msgCount() { const f = $("msgForm"), p = targets().flatMap(w => people(w, f.kind.value)); $("msgWho").textContent = p.length ? `${p.length} ${p.length === 1 ? "person" : "people"} will get this.` : "Nobody matches yet."; return p; }
$("msgForm").addEventListener("change", msgCount);
$("msgForm").addEventListener("submit", e => {
  e.preventDefault(); const f = e.target, to = msgCount(); $("msgErr").textContent = "";
  if (!to.length) return $("msgErr").textContent = "Nobody to send to."; if (!f.subject.value.trim() || !f.text.value.trim()) return $("msgErr").textContent = "Add a subject and a message.";
  dialog(`<h2>Send to ${to.length}?</h2><p class="sub">${to.slice(0, 6).map(p => esc(p.email)).join(", ")}${to.length > 6 ? ` and ${to.length - 6} more` : ""}</p><div class="preview"><b>${esc(f.subject.value)}</b><p>${esc(f.text.value).replace(/\n/g, "<br>")}</p></div>`, "Send it", async () => {
    const r = await fb.tracker("send", { template: "custom", update: f.kind.value === "update", to, subject: f.subject.value.trim(), text: f.text.value.trim() });
    toast(`Sent to ${r.sent}${r.failed ? `, ${r.failed} didn't go out` : ""}`); f.subject.value = f.text.value = "";
  });
});

// ── leads ──
async function loadLeads() {
  try { const r = await fb.tracker("leads"); LEADS = r.leads; STATUSES = r.statuses; leadErr = ""; $("leadSheet").href = r.sheetUrl; $("leadF").innerHTML = ["Open", "Due today", "All"].concat(STATUSES).map(s => `<option>${esc(s)}</option>`).join(""); }
  catch (e) { LEADS = null; leadErr = e.message || "Can't reach your lead list."; }
  paint(); drawLeads();
}
function leadRows() {
  const q = $("leadQ").value.trim().toLowerCase(), f = $("leadF").value || "Open", t = iso(Date.now());
  return (LEADS || []).filter(l => (f === "All" || (f === "Open" ? !["Won", "Lost"].includes(l.status) : f === "Due today" ? l.follow_up && l.follow_up <= t && !["Won", "Lost"].includes(l.status) : l.status === f)) && (!q || [l.name, l.company, l.email, l.phone, l.message, ...l.activity.map(a => a.x)].join(" ").toLowerCase().includes(q)))
    .sort((a, b) => (a.follow_up || "9") .localeCompare(b.follow_up || "9") || b.created - a.created);
}
let openLead = "";
function drawLeads() {
  if (!LEADS) { $("leadSub").textContent = ""; $("leadList").innerHTML = `<p class="hint">${esc(leadErr || "Loading…")}</p>`; return; }
  const rows = leadRows(), t = iso(Date.now()); $("leadSub").textContent = `${LEADS.length} in total, ${rows.length} shown`;
  $("leadList").innerHTML = rows.slice(0, 300).map(l => `<details class="lead" data-id="${esc(l.id)}" ${l.id === openLead ? "open" : ""}><summary><span><b>${esc(l.company || l.name)}</b><small>${esc([l.name !== l.company ? l.name : "", l.phone, l.email].filter(Boolean).join(" · "))}</small></span>${l.follow_up ? `<em class="pill ${l.follow_up <= t ? "s-past_due" : "p-invite"}">${day(l.follow_up + "T12:00")}</em>` : ""}<em class="pill st-${esc(l.status.split(" ")[0])}">${esc(l.status)}</em></summary>
    <div class="lead-in"><div class="grid2"><label class="field">Status<select class="inp" data-k="status">${STATUSES.map(s => `<option ${s === l.status ? "selected" : ""}>${esc(s)}</option>`).join("")}</select></label><label class="field">Follow up on<input class="inp" type="date" data-k="follow_up" value="${esc(l.follow_up)}"></label></div>
      <div class="chips" style="margin-top:12px">${l.phone ? `<a class="chip" style="text-decoration:none" href="tel:${esc(l.phone.replace(/[^\d+]/g, ""))}">📞 Call</a>` : ""}${l.email ? `<a class="chip" style="text-decoration:none" href="mailto:${esc(l.email)}">✉️ Email</a>` : ""}${["Called, no answer", "Left voicemail", "Spoke with them", "Emailed", "Texted"].map(x => `<button class="chip" type="button" data-log="${x}">${x}</button>`).join("")}</div>
      ${l.message ? `<p class="quote">${esc(l.message)}</p>` : ""}<p class="hint">${esc([l.size && l.size + " reps", l.contact_pref && "prefers " + l.contact_pref.toLowerCase(), l.best_time && l.best_time !== "Anytime" && l.best_time.toLowerCase(), l.source].filter(Boolean).join(" · "))}</p>
      <form class="inv" data-note><input class="inp" name="note" maxlength="1000" placeholder="Add a note" aria-label="Add a note"><button class="btn b-soft" type="submit">Add</button></form>
      <ul class="acts">${l.activity.slice().reverse().slice(0, 30).map(a => `<li><span>${esc(a.x)}</span><small>${day(a.t)}</small></li>`).join("")}</ul>
      <div class="row-btns"><button class="chip" type="button" data-edit>Edit details</button><button class="chip warn" type="button" data-del>Delete</button></div></div></details>`).join("") || '<p class="hint">Nothing here.</p>';
}
$("leadQ").addEventListener("input", drawLeads); $("leadF").addEventListener("change", drawLeads);
const leadOf = e => LEADS.find(l => l.id === e.target.closest(".lead").dataset.id);
async function saveLead(l, patch, note) { try { const r = await fb.tracker("save", { id: l.id, patch }); LEADS[LEADS.indexOf(l)] = r.lead; openLead = l.id; paint(); drawLeads(); if (note) toast(note); } catch (x) { toast(x.message); } }
$("leadList").addEventListener("change", e => { if (e.target.dataset.k) saveLead(leadOf(e), { [e.target.dataset.k]: e.target.value }, "Saved"); });
$("leadList").addEventListener("submit", e => { e.preventDefault(); const v = e.target.note.value.trim(); if (v) saveLead(leadOf(e), { note: v }, "Note added"); });
$("leadList").addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b || !e.target.closest(".lead")) return; const l = leadOf(e);
  if (b.dataset.log) saveLead(l, { log: b.dataset.log }, "Logged");
  if ("edit" in b.dataset) leadForm(l);
  if ("del" in b.dataset) dialog(`<h2>Delete ${esc(l.company || l.name)}?</h2><p class="sub">This removes the lead and its history from your Sheet. It can't be undone.</p>`, "Delete lead", async () => { await fb.tracker("delete", { id: l.id }); LEADS = LEADS.filter(x => x !== l); paint(); drawLeads(); toast("Deleted"); });
});
const FIELDS = [["company", "Company"], ["name", "Contact name"], ["phone", "Phone"], ["email", "Email"], ["size", "Reps"], ["source", "Source"]];
function leadForm(l) {
  dialog(`<h2>${l ? "Edit lead" : "Add a lead"}</h2><div class="grid2" style="margin-top:14px">${FIELDS.filter(f => !l || f[0] !== "source").map(([k, n]) => `<label class="field">${n}<input class="inp" name="${k}" maxlength="160" value="${esc((l || {})[k] || "")}"></label>`).join("")}</div>${l ? "" : '<label class="field" style="margin-top:12px">Notes<input class="inp" name="message" maxlength="1000"></label>'}`, l ? "Save" : "Add lead", async f => {
    const d = Object.fromEntries(new FormData(f)); if (!d.name && !d.company) throw new Error("Add a name or company.");
    if (l) return saveLead(l, { edit: d }, "Saved"); const r = await fb.tracker("add", { list: [d] }); LEADS = r.leads; paint(); drawLeads(); toast("Added");
  });
}
$("leadAdd").addEventListener("click", () => leadForm(null));
function parseCsv(t) { const rows = [[]]; let v = "", q = false; t = t.replace(/^﻿/, "").replace(/\r/g, ""); for (let i = 0; i < t.length; i++) { const c = t[i]; if (q) { if (c === '"') { if (t[i + 1] === '"') { v += '"'; i++; } else q = false; } else v += c; } else if (c === '"') q = true; else if (c === ",") { rows[rows.length - 1].push(v); v = ""; } else if (c === "\n") { rows[rows.length - 1].push(v); v = ""; rows.push([]); } else v += c; } rows[rows.length - 1].push(v); return rows.filter(r => r.some(x => x.trim())); }
$("leadImport").addEventListener("click", () => dialog(`<h2>Import leads</h2><p class="sub">A CSV with a header row: company, name, phone, email, size, source, message. Companies you already have are skipped.</p><input class="inp" type="file" name="file" accept=".csv,text/csv" aria-label="CSV file" style="padding-top:11px">`, "Import", async f => {
  const file = f.file.files[0]; if (!file) throw new Error("Pick a file."); const rows = parseCsv(await file.text()), head = rows.shift().map(h => h.trim().toLowerCase());
  if (!head.includes("company") && !head.includes("name")) throw new Error("The first row needs a company or name column.");
  const list = rows.map(r => Object.fromEntries(head.map((h, i) => [h === "notes" ? "message" : h, (r[i] || "").trim()]))); let added = 0, skipped = 0;
  for (let i = 0; i < list.length; i += 100) { const r = await fb.tracker("add", { list: list.slice(i, i + 100) }); LEADS = r.leads; added += r.added; skipped += r.skipped; }
  paint(); drawLeads(); toast(`Added ${added}${skipped ? `, skipped ${skipped} you already had` : ""}`);
}));
$("leadExport").addEventListener("click", () => {
  if (!LEADS) return; const k = ["company", "name", "phone", "email", "size", "status", "follow_up", "source", "message"], c = v => { v = String(v == null ? "" : v); if (/^[=+\-@]/.test(v)) v = "'" + v; return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([[k, ...leadRows().map(l => k.map(x => l[x]))].map(r => r.map(c).join(",")).join("\n")], { type: "text/csv" })); a.download = "dialboard-leads.csv"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
});

// ── dialogs ──
function dialog(html, ok, fn) {
  const d = $("dlg"); d.innerHTML = `<form>${html}<div class="err" role="alert" style="margin-top:12px"></div><div class="row-btns"><button class="btn b-ink" type="submit">${esc(ok)}</button><button class="btn b-soft" type="button">Cancel</button></div></form>`;
  const f = d.querySelector("form"), b = f.querySelector("[type=submit]"); d.querySelector(".b-soft").onclick = () => d.close();
  f.onsubmit = async e => { e.preventDefault(); b.disabled = true; try { await fn(f); d.close(); } catch (x) { f.querySelector(".err").textContent = x.message || "That didn't work."; } finally { b.disabled = false; } };
  d.showModal();
}
