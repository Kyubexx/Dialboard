import * as fb from "./fb.js";
import { stepBox } from "./step.js";
import { ask, toast } from "./ui.js";
import { older } from "./status-info.js?v=2";
import * as stat from "./admin-status.js?v=2";
import * as dl from "./admin-downloads.js";
import { ask as call, askJson } from "./floor.js";
import { iconOf } from "./brand.js";
import { FLAGS, QUESTIONS, effectiveFlags } from "./flags.js";

const $ = id => document.getElementById(id), CFG = window.DIALBOARD_CONFIG || {}, DAY = 86400000;
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const day = t => t ? new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric", year: new Date(t).getFullYear() === new Date().getFullYear() ? undefined : "numeric" }) : "";
const iso = t => { const d = new Date(t); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const hue = s => ["#2f6bff", "#ff3d8b", "#7a5cff", "#10a896", "#ff7a1a", "#5f9300"][[...String(s)].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % 6];
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`, say = x => toast(x.code && String(x.code).startsWith("tracker") ? x.message : fb.nice(x), true);
const bought = x => x.items || (x.what === "other" ? [] : [x.what]), perMonth = w => /\/month$/.test((w.billing && w.billing.price) || "");
let serverOld = false, MAILS = null, PAID = [], WS = [], LEADS = null, STATUSES = [], DEVICES = [], leadErr = "", sheetUrl = "", first = true;

stat.setup(() => WS, () => paint());
let started = false;
fb.onUser(async u => {
  if (started) return; started = true;
  if (!u) return location.replace("/login?next=" + encodeURIComponent("/admin" + location.search + location.hash));
  if (!fb.isStaff(u)) { $("loading").hidden = true; $("denied").hidden = false; return; }
  const name = u.displayName || "Staff", h = new Date().getHours(); $("meName").textContent = name; $("meAv").textContent = name[0].toUpperCase();
  $("hello").textContent = (h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening") + (u.displayName ? ", " + u.displayName.split(" ")[0] : "") + ".";
  try { await pull(); } catch (e) { toast(fb.nice(e), true); }
  $("loading").hidden = true; $("rail").hidden = $("main").hidden = false; paint(); route(); drawBell(); watchNew(); setInterval(watchNew, 120000);
  fb.tracker("mail").then(r => { MAILS = r; paint(); }, e => { serverOld = /Unknown request/.test(e.message || ""); paint(); });
  syncLine(); syncNames(); await loadLeads(); if (!LEADS) return; syncNotices();
  fb.tracker("payments").then(r => { PAID = r.payments || []; paint(); }, () => {}); fb.tracker("devices").then(r => { DEVICES = r.devices || []; paint(); if (cur()) company(cur()); }, () => {});
});
const inLine = () => WS.filter(w => !w.closed && !w.approved && !w.declined).sort((a, b) => ((a.queue || {}).place || 1e6) - ((b.queue || {}).place || 1e6) || ((a.createdAt || {}).seconds || 0) - ((b.createdAt || {}).seconds || 0));
const placeOf = w => inLine().indexOf(w) + 1;
async function setLine(list) { list.forEach((w, i) => { w.queue = { place: i + 1 }; }); line(); await fb.saveLine(list.map(w => w.slug)); }
async function syncNames() {
  let have; try { have = await fb.allNames(); } catch (e) { return; } for (const w of WS) { const k = fb.nameKey(w.name); if (k && !have[k]) { have[k] = w.slug; await fb.claimName(w.slug, w.name).catch(() => {}); } }
}
async function syncLine() { const L = inLine(); try { if (L.some((w, i) => !w.queue || w.queue.place !== i + 1) || await fb.readLine() !== L.length) await setLine(L); } catch (e) {} }
function line() {
  const L = inLine(); $("lineBox").hidden = !L.length;
  $("lineList").innerHTML = L.map((w, i) => `<div class="need"><i class="num">${i + 1}</i><div><b>${esc(w.name)}</b><p>${esc(w.size || "?")} reps · asked ${day(w.createdAt ? w.createdAt.toMillis() : Date.now())}${w.prep ? " · 📝 told us about their floor" : ""}</p></div><span class="mv"><button type="button" data-mv="${esc(w.slug)}" data-by="-1" aria-label="Move ${esc(w.name)} up" ${i ? "" : "disabled"}>↑</button><button type="button" data-mv="${esc(w.slug)}" data-by="1" aria-label="Move ${esc(w.name)} down" ${i < L.length - 1 ? "" : "disabled"}>↓</button>${i > 1 ? `<button type="button" class="w" data-mv="${esc(w.slug)}" data-by="-99">Top</button>` : ""}</span><button class="btn b-ink" type="button" data-open="${esc(w.slug)}">Review</button></div>`).join("");
}
async function pull() { WS = await fb.allWorkspaces(); WS.sort((a, b) => ((b.createdAt || {}).seconds || 0) - ((a.createdAt || {}).seconds || 0)); }
async function refresh() { await pull(); paint(); syncLine(); const w = cur(); if (w) company(w); syncNotices(); }
$("lineList").addEventListener("click", async e => {
  const o = e.target.closest("[data-open]"), b = e.target.closest("[data-mv]"); if (o) return location.hash = o.dataset.open; if (!b) return;
  const L = inLine(), i = L.findIndex(w => w.slug === b.dataset.mv), [w] = L.splice(i, 1); L.splice(Math.max(0, i + +b.dataset.by), 0, w);
  try { await setLine(L); toast(`${w.name} is #${placeOf(w)} in line`); } catch (x) { toast(String(x.code).includes("permission") ? "Publish the newest Firebase rules first." : fb.nice(x), true); await refresh(); }
});
$("topOut").addEventListener("click", () => fb.signOut().then(() => location.replace("/login")));

const PAGES = ["home", "companies", "leads", "messages", "status", "downloads"], OLD = { overview: "home", workspaces: "companies" };
function route() {
  const h = location.hash.slice(1), one = WS.find(w => w.slug === h), t = one ? "companies" : h === "account" ? "home" : PAGES.includes(h) ? h : OLD[h] || "home", i = PAGES.indexOf(t), wide = innerWidth > 860;
  PAGES.forEach(x => { $("t-" + x).hidden = x !== t; }); document.querySelectorAll("#tabs a").forEach((a, n) => { a.classList.toggle("on", n === i); if (n === i) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
  $("glide").style.transform = wide ? `translateY(${i * 54}px)` : `translateX(${i * 100}%)`;
  if (one) company(one); else if (h === "account") account(); else closeSheet(true); if (t === "messages") preview(); if (t === "status") stat.open(); if (t === "downloads") dl.open();
}
addEventListener("hashchange", route); addEventListener("resize", () => { if (!$("main").hidden) { const i = PAGES.findIndex(x => !$("t-" + x).hidden); $("glide").style.transform = innerWidth > 860 ? `translateY(${i * 54}px)` : `translateX(${i * 100}%)`; } });

const until = w => (w.access && w.access.until ? w.access.until.toMillis() : 0), repeatOf = w => (DEVICES.find(d => d.ws === w.slug) || {}).repeat || "";
function state(w) {
  if (w.closed) return "closed"; if (!w.approved) return w.declined ? "declined" : "waiting"; const a = w.access; if (!a) return "setup"; if (a.status === "active") return "paid"; if (a.status === "canceled") return "canceled";
  if (until(w) < Date.now()) return "ended"; return a.status === "past_due" ? "past_due" : "trial";
}
const LABEL = { closed: ["Deleted by them", "s-canceled"], waiting: ["Wants approval", "p-admin"], declined: ["Declined", "s-canceled"], setup: ["Needs a plan", "s-past_due"], paid: ["Paid", "s-active"], trial: ["Trial", "s-trial"], past_due: ["Payment due", "s-past_due"], ended: ["Trial ended", "s-canceled"], canceled: ["Canceled", "s-canceled"] };
const left = w => Math.max(1, Math.ceil((until(w) - Date.now()) / DAY)), pill = w => { const [t, c] = LABEL[state(w)]; return `<span class="pill big ${c}">${t}${state(w) === "trial" ? " · " + plural(left(w), "day") : ""}</span>`; };
const admins = w => w.members.filter(m => m.role === "admin" && m.status === "active"), mono = w => { const i = iconOf(w.brand); return `<span class="mono" style="--c:${i ? "#f4f4f8" : hue(w.slug)}">${i ? `<img src="${i}" alt="">` : esc((w.name || "?")[0].toUpperCase())}</span>`; };
const STEPS = ["Sheet and Apps Script made", "Setup run", "Web app deployed", "App address saved here", "Signed in once to switch it on", "TVs approved", "Sideboard installed", "Walked them through it"];
const stepsOf = w => { const s = Object.assign({}, (w.staff || {}).steps); if (w.links.code) [0, 1, 2, 3].forEach(i => { s[i] = true; }); return s; }, done = w => Math.round(Object.values(stepsOf(w)).filter(Boolean).length / STEPS.length * 100);

const count = list => { const c = {}; list.forEach(x => { c[x] = (c[x] || 0) + 1; }); return c; };
const bars = (rows, empty) => { const max = Math.max(1, ...rows.map(r => r[1])); return rows.some(r => r[1]) ? rows.filter(r => r[1]).map(([l, n], i) => `<div class="bar"><span>${esc(l)}</span><i><b style="width:${n / max * 100}%;animation-delay:${i * 60}ms;background:${["#2f6bff", "#ff3d8b", "#7a5cff", "#10c4b0", "#ff7a1a"][i % 5]}"></b></i><em>${n}</em></div>`).join("") : `<p class="hint">${empty}</p>`; };
function countUp(el) { const to = +el.dataset.n, pre = el.dataset.pre || ""; if (!first || matchMedia("(prefers-reduced-motion:reduce)").matches) { el.textContent = pre + to.toLocaleString(); return; } const t0 = performance.now(); (function f(t) { const k = Math.min(1, (t - t0) / 900), e = 1 - Math.pow(1 - k, 4); el.textContent = pre + Math.round(to * e).toLocaleString(); if (k < 1) requestAnimationFrame(f); })(t0); }
function needs() {
  const out = [], add = (cls, icon, title, text, btn, attr) => out.push({ cls, icon, title, text, btn, attr }), today = iso(Date.now());
  if (leadErr) add("warn", "🔌", "Your Dialboard Server isn't answering", leadErr);
  const newS = ((CFG.versions || {}).server) || ""; if ((MAILS && older(MAILS.v || "1", newS)) || (!MAILS && serverOld)) add("warn", "⬆️", "Your Dialboard Server needs " + newS, "Paste the newest Code file into it, then publish a new version.");
  if (MAILS && MAILS.full) add("warn", "📪", "Today's emails are used up", "Sign-in codes still go out. Everything else waits, so check here for new sign-ups and leads.");
  if (MAILS && MAILS.waiting && MAILS.waiting.length) add("hot", "📬", `${plural(MAILS.waiting.length, "sign-up")} waiting for a confirmation email`, MAILS.waiting.slice(0, 5).map(x => [x.company, x.name, x.email].filter(Boolean).join(", ") + (x.size ? ` (${x.size} reps)` : "")).join(" · ") + (MAILS.waiting.length > 5 ? " and more" : "") + ". Their link goes out by itself. You can approve them once they've confirmed.");
  const fresh = (LEADS || []).filter(l => l.status === "New").length; if (fresh) add("hot", "📇", `${plural(fresh, "new lead")}`, "Nobody has contacted them yet.", "See them", 'data-go="leads"');
  PAID.forEach(x => {
    const w = WS.find(y => y.slug === x.slug), a = w && w.access; if (!w || x.done || (a && a.status === "canceled") || (a && bought(x).length && bought(x).every(k => k === "plan" ? a.status === "active" : a.addons.includes(k)))) return;
    const n = bought(x).map(k => ({ plan: "Dialboard", extension: "Sideboard", android: "Companion" })[k]).filter(Boolean).join(" + ") + (x.monthly ? " (monthly)" : ""); add("pay", "💳", `${w.name} paid $${x.amount}`, n ? `For ${n}. It switches on when you approve it.` : "For something this page doesn't know. Check it in Stripe.", n ? "Approve" : "", `data-pay="${esc(x.id)}"`);
  });
  Object.entries(WS.reduce((m, w) => { const k = fb.nameKey(w.name); if (k) (m[k] = m[k] || []).push(w); return m; }, {})).forEach(([, l]) => { if (l.length > 1) add("warn", "👯", `${l.length} companies are called ${l[0].name}`, l.map(w => fb.address(w.address || w.slug)).join(" and "), "Open", `data-open="${esc(l[1].slug)}"`); });
  WS.filter(stat.waiting).forEach(w => add("hot", "✨", `${w.name} asked for an update`, w.request.note || `They were on ${w.request.have || "an older version"}.`, "See it", 'data-go="status"'));
  WS.forEach(w => {
    const s = state(w), go = `data-open="${esc(w.slug)}"`;
    if (s === "closed") add("warn", "🗑️", `${w.name} deleted their Dialboard`, `${w.closed.at ? "On " + day(w.closed.at.toMillis()) + ". " : ""}Delete the company here and its Google Sheet within 30 days.`, "Open", go);
    else if (s === "waiting") add("hot", "👋", `${w.name} wants a Dialboard · #${placeOf(w)} in line`, repeatOf(w) ? `This device already had a trial for ${repeatOf(w)}.` : `${admins(w).map(m => m.email)[0] || w.domain} · ${w.size || "?"} reps`, "Review", go);
    else if (s === "setup") add("warn", "🧾", `${w.name} needs a trial or plan`, "They can't open anything yet.", "Open", go);
    else if (["trial", "paid"].includes(s) && !w.links.code) add("warn", "🛠️", `Set up ${w.name}'s floor`, "They don't have an app address yet.", "Set up", go);
    else if (s === "trial" && until(w) - Date.now() < 3 * DAY) add("", "⏳", `${w.name}'s trial ends ${day(until(w))}`, "A good day to call them.", "Open", go);
    else if (s === "past_due") add("warn", "💳", `${w.name} has a payment due`, `Everything stops ${day(until(w))}.`, "Open", go);
    else if (s === "ended" && Date.now() - until(w) < 14 * DAY) add("", "🔒", `${w.name}'s trial ended`, "They see the paywall until they buy.", "Open", go);
  });
  const due = (LEADS || []).filter(l => !["Won", "Lost"].includes(l.status) && l.follow_up && l.follow_up <= today); if (due.length) add("", "📞", `${plural(due.length, "lead")} to follow up with`, due.slice(0, 3).map(l => l.company || l.name).join(", ") + (due.length > 3 ? " and more" : ""), "See them", 'data-go="leads"');
  return out;
}
function paint() {
  const by = count(WS.map(state)), L = LEADS || [], price = w => Number(String((w.billing && w.billing.price) || (CFG.billing || {}).price || "").replace(/,/g, "").match(/\d+(\.\d+)?/)?.[0]) || 0, paid = WS.filter(w => state(w) === "paid");
  const tile = (n, l, s, pre) => `<div class="kpi"><b data-n="${n}" data-pre="${pre || ""}"></b><span>${l}<small>${s}</small></span></div>`, week = L.filter(l => Date.now() - l.created < 7 * DAY).length;
  const mon = paid.filter(perMonth); $("stats").innerHTML = (mon.length ? tile(mon.reduce((t, w) => t + price(w), 0), "Every month", `from ${mon.length} monthly ${mon.length === 1 ? "customer" : "customers"}`, "$") : "") + tile(paid.filter(w => !perMonth(w)).reduce((t, w) => t + price(w) + (w.access.addons.includes("extension") ? 99 : 0) + (w.access.addons.includes("android") ? 49 : 0), 0), "One-time sales", "plans and add-ons", "$") + tile(by.paid || 0, "Paying", plural(WS.length, "company").replace("companys", "companies") + " in all") + tile(by.trial || 0, "On a trial", `${by.ended || 0} ended`) + tile(week, "New leads", "this week");
  document.querySelectorAll("#stats .kpi").forEach((e, i) => { e.style.animationDelay = first ? i * 70 + "ms" : "0s"; if (!first) e.style.animation = "none"; }); document.querySelectorAll("#stats b").forEach(countUp);
  const n = needs(), hot = n.filter(x => x.btn).length; $("helloSub").textContent = hot ? `${plural(hot, "thing")} could use you.` : "Nothing is waiting on you.";
  $("needs").innerHTML = n.map((x, i) => `<div class="need ${x.cls}" style="animation-delay:${first ? 180 + i * 60 : 0}ms"><i>${x.icon}</i><div><b>${esc(x.title)}</b><p>${esc(x.text)}</p></div>${x.btn ? `<button class="btn ${x.cls === "pay" || x.cls === "hot" ? "b-ink" : "b-soft"}" type="button" ${x.attr}>${x.btn}</button>` : ""}</div>`).join("") || '<div class="calm"><i>🌤️</i>All caught up. New sign-ups, payments and follow-ups show up here.</div>';
  const badge = (id, v) => { $(id).hidden = !v; $(id).textContent = v; }; badge("bHome", hot); badge("bCos", by.waiting || 0); badge("bStatus", WS.filter(stat.waiting).length); badge("bLeads", L.filter(l => l.status === "New").length);
  const order = ["New", "Contacted", "Demo booked", "Trial", "Won"], reached = l => l.status === "Lost" ? Math.max(0, ...l.activity.filter(a => a.k === "status").map(a => order.indexOf(a.x.split("→ ").pop()))) : order.indexOf(l.status), f = order.map((s, i) => L.filter(l => reached(l) >= i).length);
  $("funnel").innerHTML = f[0] ? order.map((s, i) => `<div style="--w:${Math.max(2, f[i] / f[0] * 100)}%;--c:${["#dde7ff", "#e9e3ff", "#ffe0ec", "#fff0c2", "#d9f78f"][i]}"><span>${i ? s : "All leads"}</span><em>${f[i]}${i ? `<small>${Math.round(f[i] / f[0] * 100)}%</small>` : ""}</em></div>`).join("") : `<p class="hint">${LEADS ? "No leads yet." : "Shows up once your Dialboard Server answers."}</p>`; $("funnelSub").textContent = f[0] ? `${Math.round(f[4] / f[0] * 100)}% became customers` : "";
  const ans = WS.map(w => w.onboarding && w.onboarding.answers).filter(Boolean); $("answersSub").textContent = ans.length ? `From ${plural(ans.length, "sign-up")}` : "";
  $("answers").innerHTML = ans.length ? QUESTIONS.map(q => { const c = count(ans.flatMap(a => [].concat(a[q.id] || []))); return `<details class="ans"><summary>${esc(q.q)}</summary><div class="bars">${bars(q.a.map(([v, l]) => [l, c[v] || 0]), "No answers yet.")}</div></details>`; }).join("") : '<p class="hint" style="margin-top:10px">No answers yet.</p>';
  const live = WS.filter(w => ["paid", "trial", "past_due"].includes(state(w))), eff = live.map(w => effectiveFlags((w.config || {}).flags, w.access.locks, w.access.addons));
  $("features").innerHTML = bars(FLAGS.map(x => [x.name, eff.filter(e => e[x.id]).length]).sort((a, b) => b[1] - a[1]).slice(0, 8), "No live companies yet.");
  $("sources").innerHTML = bars(Object.entries(count(L.map(l => l.source.startsWith("Support:") ? "Support message" : l.source || "Unknown"))).sort((a, b) => b[1] - a[1]).slice(0, 7), LEADS ? "No leads yet." : "Shows up once your Dialboard Server answers.");
  $("traffic").innerHTML = CFG.cloudflareAnalytics ? 'Website visits are in <a class="link" href="https://dash.cloudflare.com/?to=/:account/web-analytics" target="_blank" rel="noopener">Cloudflare Web Analytics ↗</a>' : "";
  const opts = [["all", "Every live company"], ["trial", "Everyone on a trial"], ["paid", "Every paying customer"]].concat(WS.map(w => ["w:" + w.slug, w.name])), c = $("msgTo").value; $("msgTo").innerHTML = opts.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join(""); if (c) $("msgTo").value = c; msgCount();
  companies(); line(); drawLeads(); first = false;
}
$("needs").addEventListener("click", async e => {
  const o = e.target.closest("[data-open]"), g = e.target.closest("[data-go]"), b = e.target.closest("[data-pay]"); if (o) return location.hash = o.dataset.open; if (g) { if (g.dataset.go === "leads") leadShow = "Due"; location.hash = g.dataset.go; return drawLeads(); } if (!b) return;
  const x = PAID.find(y => y.id === b.dataset.pay), w = WS.find(y => y.slug === x.slug), row = b.closest(".need"); b.disabled = true; b.innerHTML = '<i class="ui-spin"></i>';
  try {
    if (!w.approved) await fb.approveWorkspace(w);
    const a = w.access || { status: "trial", locks: {}, addons: [], seats: 1 }, plan = bought(x).includes("plan"), status = plan ? "active" : a.status;
    await fb.savePlan(w.slug, { status, until: until(w) || Date.now() + 7 * DAY, locks: a.locks, seats: a.seats, addons: [...new Set(a.addons.concat(bought(x).filter(k => k !== "plan")))] }, Object.assign({}, w.billing, { status }, plan && x.monthly ? { price: `$${x.before ? x.before / 100 : x.amount}/month` } : {}), true);
    row.classList.add("out"); await new Promise(r => setTimeout(r, 260)); await refresh(); toast("Approved and switched on"); notice("paid", WS.find(y => y.slug === w.slug)).catch(() => {});
  } catch (y) { b.disabled = false; b.textContent = "Approve"; say(y); }
});

const bell = $("alertsOn"), title = document.title, drawBell = () => { bell.hidden = !("Notification" in window) || Notification.permission !== "default"; };
bell.addEventListener("click", async () => { const p = await Notification.requestPermission(); drawBell(); toast(p === "granted" ? "You'll hear about new companies while this page is open" : "Your browser is blocking notifications for this site", p !== "granted"); });
async function watchNew() {
  let now; try { now = await fb.waitingWorkspaces(); } catch (e) { return; }
  const fresh = now.filter(w => !WS.some(y => y.slug === w.slug));
  if (fresh.length) {
    await refresh(); toast("New company: " + fresh.map(w => w.name).join(", "));
    try { if (Notification.permission === "granted") fresh.forEach(w => { const n = new Notification("New Dialboard application", { body: w.name + " is waiting for your approval.", icon: "/favicon.ico", tag: w.slug, requireInteraction: true }); n.onclick = () => { window.focus(); location.hash = w.slug; n.close(); }; }); } catch (e) {}
  }
  document.title = (now.length ? "(" + now.length + ") " : "") + title;
}

let coShow = "All";
const COF = { All: () => true, Waiting: w => ["waiting", "setup"].includes(state(w)), Trial: w => state(w) === "trial", Paid: w => state(w) === "paid", Ended: w => ["ended", "canceled", "past_due"].includes(state(w)), Declined: w => state(w) === "declined" };
function companies() {
  $("coF").innerHTML = Object.keys(COF).map(k => `<button type="button" class="${k === coShow ? "on" : ""}" aria-pressed="${k === coShow}" data-f="${k}">${k}<small>${WS.filter(COF[k]).length}</small></button>`).join("");
  const q = $("coQ").value.trim().toLowerCase(), list = WS.filter(w => COF[coShow](w) && (!q || [w.name, w.slug, w.domain, ...w.members.map(m => m.email)].join(" ").toLowerCase().includes(q))); $("coSub").textContent = WS.length ? `${WS.length} in all` : "";
  $("cos").innerHTML = list.map((w, i) => { const s = state(w), t = (CFG.billing || {}).trialDays || 7, d = done(w); return `<button class="co" type="button" data-open="${esc(w.slug)}" style="animation-delay:${first ? Math.min(i, 10) * 45 : 0}ms"><span class="co-h">${mono(w)}<span><b>${esc(w.name)}</b><small>${esc(fb.address(w.address || w.slug)).replace("/", "/<wbr>")}</small></span></span><span>${pill(w)}${repeatOf(w) ? ' <span class="pill big s-past_due">Had a trial</span>' : ""}</span>${s === "trial" ? `<span class="days ${left(w) < 3 ? "low" : ""}"><i style="width:${Math.min(100, left(w) / t * 100)}%"></i></span>` : '<span class="days none"></span>'}<span class="co-f"><span>${plural(w.members.filter(m => m.status === "active").length, "person").replace("persons", "people")} · since ${w.createdAt ? day(w.createdAt.seconds * 1000) : "?"}</span><span class="ring ${d === 100 ? "full" : ""}" style="--p:${d}" title="Setup ${d}% done">${d === 100 ? "✓" : d + "%"}</span></span></button>`; }).join("") || `<div class="calm" style="grid-column:1/-1"><i>🏢</i>${WS.length ? "Nobody matches that." : "Companies show up here when they sign up."}</div>`;
}
$("coQ").addEventListener("input", companies); $("coF").addEventListener("click", e => { const b = e.target.closest("[data-f]"); if (b) { coShow = b.dataset.f; companies(); } }); $("cos").addEventListener("click", e => { const b = e.target.closest("[data-open]"); if (b) location.hash = b.dataset.open; });

const sheet = $("sheet"), veil = $("veil"); let back = null;
function openSheet(html) { const was = sheet.hidden || sheet.classList.contains("bye"), top = sheet.scrollTop; clearTimeout(closeSheet.t); sheet.classList.remove("bye"); veil.classList.remove("bye"); sheet.innerHTML = html; if (was) { back = document.activeElement; sheet.hidden = veil.hidden = false; sheet.scrollTop = 0; document.body.style.overflow = "hidden"; sheet.focus(); } else sheet.scrollTop = top; }
function closeSheet(quiet) { if (sheet.hidden) return; sheet.dataset.slug = sheet.dataset.lead = ""; sheet.classList.add("bye"); veil.classList.add("bye"); document.body.style.overflow = ""; closeSheet.t = setTimeout(() => { sheet.hidden = veil.hidden = true; sheet.innerHTML = ""; }, 240); if (back && back.isConnected) back.focus(); if (!quiet && location.hash === "#account") location.hash = "home"; if (!quiet && WS.some(w => w.slug === location.hash.slice(1))) location.hash = "companies"; }
veil.addEventListener("click", () => closeSheet()); document.addEventListener("keydown", e => { if (sheet.hidden || document.querySelector("dialog[open]")) return; if (e.key === "Escape") closeSheet(); if (e.key === "Tab") { const f = [...sheet.querySelectorAll("button,a[href],input:not(.ui-native),textarea,[tabindex='0']")].filter(x => !x.disabled && x.offsetParent); if (!f.length) return; const a = document.activeElement; if (e.shiftKey && (a === f[0] || a === sheet)) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && a === f[f.length - 1]) { e.preventDefault(); f[0].focus(); } } });
const cur = () => WS.find(w => w.slug === sheet.dataset.slug);

function account() {
  const u = fb.currentUser(), pw = fb.hasPassword(); sheet.dataset.slug = sheet.dataset.lead = "";
  openSheet(`<div class="sh-h"><div class="sh-top"><span class="av">${esc((u.displayName || u.email)[0].toUpperCase())}</span><div><h2 id="shT">My account</h2><p>${esc(u.email)}</p></div><button class="sh-x" type="button" data-x aria-label="Close">✕</button></div></div><div class="sh-b">
    <form id="myName" novalidate><section><h3>Your name</h3><input class="inp" name="name" maxlength="80" aria-label="Your name" autocomplete="name" value="${esc(u.displayName || "")}"><div class="err" role="alert"></div><div><button class="btn b-ink" type="submit">Save name</button></div></section></form>
    ${pw ? `<form id="myPass" novalidate><section><h3>Password</h3><p class="hint">Changing it signs you out on every other device.</p><label class="field">Current password<input class="inp" type="password" name="current" autocomplete="current-password"></label><label class="field">New password<input class="inp" type="password" name="next" autocomplete="new-password"></label><label class="field">New password again<input class="inp" type="password" name="again" autocomplete="new-password"></label><div class="err" role="alert"></div><div class="row-btns"><button class="btn b-ink" type="submit">Change password</button><button class="btn b-soft" type="button" id="myReset">Email me a reset link</button></div></section></form>` : '<section><h3>Password</h3><p class="hint">You sign in with Google, so there\'s no Dialboard password to manage.</p></section>'}
    <section id="myStep" data-hint="hint" hidden><h3>Email code at sign-in</h3><div data-st></div></section>
    <section><h3>Sign out</h3><div><button class="btn b-soft" type="button" id="myOut">Sign out on this device</button></div></section></div>`);
  stepBox($("myStep"), toast);
}
sheet.addEventListener("submit", async e => {
  const f = e.target; if (f.id !== "myName" && f.id !== "myPass") return; e.preventDefault(); const b = f.querySelector("[type=submit]"), bad = t => { f.querySelector(".err").textContent = t; }; bad("");
  if (f.id === "myName" ? !f.elements.name.value.trim() : !f.current.value) return bad(f.id === "myName" ? "Add your name." : "Enter your current password.");
  if (f.id === "myPass") { if (f.next.value.length < 10) return bad("Pick a new password of at least 10 characters."); if (f.next.value !== f.again.value) return bad("The new passwords don't match."); if (f.next.value === f.current.value) return bad("Pick a password you haven't used here."); }
  b.disabled = true;
  try { if (f.id === "myName") { const n = f.elements.name.value.trim(); await fb.renameMe(n); $("meName").textContent = n; $("meAv").textContent = n[0].toUpperCase(); toast("Name saved"); } else { await fb.changePassword(f.current.value, f.next.value); f.reset(); toast("Password changed. Other devices are signed out."); } }
  catch (x) { bad(/invalid-credential|wrong-password/.test(x.code) ? "Your current password isn't right." : fb.nice(x)); } finally { b.disabled = false; }
});
sheet.addEventListener("click", async e => {
  if (e.target.id === "myOut") fb.signOut().then(() => location.replace("/login"));
  if (e.target.id === "myReset") { e.target.disabled = true; try { await fb.resetPassword(fb.currentUser().email); toast("Reset link sent. Check your inbox and spam folder."); } catch (x) { toast(fb.nice(x), true); } finally { if (e.target.isConnected) e.target.disabled = false; } }
});

const SCR = {};
const appOf = w => String(w.links.ops || "").split("?")[0];
function setupBox(w) {
  const x = SCR[appOf(w)]; if (!x) { look(w); return '<p class="hint">Checking their script…</p>'; }
  if (x.ready) return `<div class="callout soft"><div><b>✓ Set up${x.v ? " · " + esc(x.v) : ""}</b><p>The script knows it belongs to ${esc(w.name)}.</p></div><button class="btn b-soft" type="button" data-do="setup">Run again</button></div>`;
  return `<div class="callout"><div><b>${x.down ? "Their script didn't answer" : "Not set up yet"}</b><p>${x.down ? "Check that it's deployed as a web app, with access set to Anyone." : "This tells the script it belongs to " + esc(w.name) + " and makes its sheets."}</p></div><button class="btn" type="button" data-do="setup">Run setup</button></div>`;
}
async function look(w) {
  const u = appOf(w); let x; try { const j = await askJson(u, { action: "version" }, { signal: AbortSignal.timeout(25000) }), v = String(j.v || "").replace("dialboard-", ""); x = { v, ready: "ready" in j ? j.ready === true : /^[2-9]/.test(v) }; } catch (e) { x = { ready: false, down: true }; }
  SCR[u] = x; const c = cur(); if (c && c.slug === w.slug && $("setupBox")) $("setupBox").innerHTML = setupBox(w);
}
async function runSetup(w, b) {
  const u = appOf(w), was = SCR[u] && SCR[u].ready, t = b.textContent; b.disabled = true; b.innerHTML = '<i class="ui-spin"></i>Setting up…'; $("appErr").textContent = "";
  let id = "", r = null, why = "";
  try { id = await fb.setupPass(w.slug); } catch (x) { why = String(x.code).includes("permission") ? "Publish the newest Firebase rules first, then try again." : fb.nice(x); }
  if (id) {
    try { r = JSON.parse(await call(u, "POST", null, JSON.stringify({ setup: id }), { signal: AbortSignal.timeout(90000) })); if (!("ok" in r)) why = "That script is older than 2.6. Paste the newest files, deploy a new version, and try again."; else if (!r.ok) why = r.msg; }
    catch (x) { why = "The script didn't answer. In Apps Script, open Deploy > Manage deployments, make sure access is Anyone, and approve the permissions if it asks."; }
    fb.dropSetupPass(id);
  }
  if (why) { if ($("appErr")) $("appErr").textContent = why; if (b.isConnected) { b.disabled = false; b.textContent = t; } return; }
  SCR[u] = { ready: true, v: String(r.v || "").replace("dialboard-", "") }; if ($("setupBox")) $("setupBox").innerHTML = setupBox(w);
  toast(r.again ? "Checked. It was already set up" : w.approved ? "It's set up" : "It's set up. You can approve them now"); if (was) return;
  if (w.approved && await ask({ title: "Tell them it's ready?", text: `An email to ${admins(w).map(m => m.email).join(", ")} with how to open Operations and the TVs.`, ok: "Send it", cancel: "Not yet", icon: "🚀" })) toast(await notice("ready", w).catch(() => false) ? "Emailed" : "The email didn't go out", false);
}

function removeCompany(w) {
  const n = w.members.length, same = v => v.trim().toLowerCase() === w.name.trim().toLowerCase();
  return ask({ title: `Delete ${w.name}?`, icon: "🗑️", danger: true, ok: "Delete for good", cancel: "Keep them", text: `You can't undo this. ${n === 1 ? "Their 1 person loses" : `Their ${n} people lose`} access, and their page, TVs and Sideboard stop working. Their address and name are free for anyone to take.`,
    html: `${perMonth(w) && state(w) !== "canceled" ? `<div class="callout" style="margin-top:14px"><div><b>They pay ${esc(w.billing.price)}</b><p>Deleting them here doesn't stop the charges. Cancel their subscription in Stripe first.</p></div><a class="btn" href="https://dashboard.stripe.com/subscriptions" target="_blank" rel="noopener">Open Stripe</a></div>` : ""}<p class="hint" style="margin-top:12px">Their Google Sheet stays in your Google Drive, and Stripe isn't changed. No email goes out.</p><label class="field" style="margin-top:14px"><span>Type <b style="color:var(--ink)">${esc(w.name)}</b> to confirm</span><input class="inp" name="sure" autocomplete="off" autocapitalize="none" spellcheck="false" autofocus></label>`,
    setup: d => { const i = d.querySelector("[name=sure]"), b = d.querySelector("[type=submit]"), set = () => { b.disabled = !same(i.value); }; set(); i.addEventListener("input", set); },
    onOk: async d => {
      if (!same(d.querySelector("[name=sure]").value)) throw new Error("That doesn't match their name.");
      try { await fb.deleteCompany(w); } catch (x) { throw new Error(String(x.code).includes("permission") ? "Firebase said no. Publish the newest rules, then try again. Nothing was deleted." : fb.nice(x)); }
      closeSheet(); await refresh(); toast(w.name + " is deleted");
    } });
}

let part = "Setup"; const PARTS = ["Setup", "Plan", "Features", "About"];
function arriving(w) { const a = new URLSearchParams(location.search).get("app") || ""; return location.hash === "#" + w.slug && fb.APP_URL.test(a) ? a : ""; }
const sel = (v, o) => o.map(([k, l]) => `<option value="${k}" ${k === v ? "selected" : ""}>${l}</option>`).join("");
function company(w) {
  const s = state(w), a = w.access || { status: "trial", locks: {}, addons: [], seats: w.onboarding ? ({ 1: 1, 2: 2, "3+": 3 })[w.onboarding.answers.hosts] || 1 : 1 }, b = w.billing || {}, st = stepsOf(w), end = until(w) || Date.now() + ((CFG.billing || {}).trialDays || 7) * DAY, ans = w.onboarding && w.onboarding.answers, rep = repeatOf(w), dev = DEVICES.find(d => d.ws === w.slug);
  if (sheet.dataset.slug !== w.slug) part = "Setup"; if (sheet.contains(document.activeElement) && sheet.dataset.slug === w.slug && /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName)) return;
  const body = {
    Setup: `${w.closed ? `<div class="callout soft"><div><b>They deleted their Dialboard</b><p>You promised to remove their data within 30 days. Use Delete company below, then delete their Google Sheet. A monthly plan was canceled for them.</p></div><button class="btn b-soft" type="button" data-do="reopen">Open it again</button></div>` : ""}${w.approved ? "" : w.declined ? `<div class="callout soft"><div><b>You declined them</b><p>${w.declined.reason ? "You said: " + esc(w.declined.reason) : "You didn't give a reason."}</p></div><span class="two"><button class="btn b-soft" type="button" data-do="undecline">Put back in line</button><button class="btn" type="button" data-do="approve">Approve</button></span></div>` : `<div class="callout ${rep ? "soft" : ""}"><div><b>${rep ? "This device already had a free trial" : "Waiting for your approval"}</b><p>${rep ? `It signed up <b>${esc(rep)}</b> before. You can still approve them without a second trial.` : `Approving starts their ${(CFG.billing || {}).trialDays || 7}-day trial and emails them.`}</p></div><span class="two"><button class="btn b-soft" type="button" data-do="decline">Decline</button><button class="btn" type="button" data-do="approve">Approve</button></span></div>`}
      ${w.links.ops ? `<section><h3>Setup code and TV link</h3>${w.links.code ? `<div class="links"><div class="lk"><b>🔑 Setup code</b><code>${esc(w.links.code)}</code><button class="chip" type="button" data-copy="${esc(w.links.code)}">Copy</button><button class="chip warn" type="button" data-do="recode">Replace</button></div><div class="lk"><b>📺 TV link</b><code>${esc(w.links.display)}</code><button class="chip" type="button" data-copy="${esc(w.links.display)}">Copy</button></div></div><p class="hint">The code goes in Sideboard. The link goes on every TV.</p>` : `<div class="callout"><div><b>No setup code yet</b><p>Sideboard and TVs need one. Making it changes nothing else.</p></div><button class="btn" type="button" data-do="mkcode">Make a setup code</button></div>`}</section>` : ""}
      ${w.prep ? `<section><h3>What they told us</h3>${[["Reps", "reps"], ["Products", "products"], ["Dialer", "dialer"], ["Notes", "notes"]].filter(([, k]) => w.prep[k]).map(([n, k]) => `<div class="prep"><div><b>${n}</b><button class="chip" type="button" data-copy="${esc(w.prep[k])}">Copy</button></div><p>${esc(w.prep[k])}</p></div>`).join("")}</section>` : ""}
      <section><h3>App address</h3><p class="hint">Their Apps Script web app. Change it and everything follows: Operations, TVs, Sideboard and Companion.</p><form id="appForm" class="inv" novalidate><input class="inp" name="url" aria-label="App address" placeholder="https://script.google.com/macros/s/…/exec" value="${esc(arriving(w) || (w.links.ops || "").split("?")[0])}"><button class="btn b-ink" type="submit">Save</button></form><div class="err" id="appErr" role="alert"></div>${w.links.ops ? `<div id="setupBox">${setupBox(w)}</div>` : ""}</section>
      <section><h3>Checklist</h3><div class="steps">${STEPS.map((t, i) => `<label class="check"><input type="checkbox" data-step="${i}" ${st[i] ? "checked" : ""}><span>${t}</span></label>`).join("")}</div></section>
      <section><h3>Private notes</h3><textarea class="inp" id="wsNotes" rows="5" maxlength="4000" aria-label="Private notes" placeholder="Only you see these. They save by themselves.">${esc((w.staff || {}).notes || "")}</textarea></section>
      <section><h3>Delete this company</h3><p class="hint">Removes them from Dialboard for good. If they might come back, set their status to Canceled under Plan instead.</p><div><button class="btn b-soft" type="button" data-do="delete" style="color:var(--red)">Delete ${esc(w.name)}</button></div></section>`,
    Plan: `<form id="planForm" novalidate style="display:grid;gap:18px"><div class="grid2"><label class="field">Status<select class="inp" name="status">${sel(a.status, [["trial", "Free trial"], ["active", "Paid"], ["past_due", "Payment due"], ["canceled", "Canceled"]])}</select></label><label class="field">Trial or grace ends<input class="inp" type="date" name="until" required value="${iso(end)}"></label></div>
      <div class="field">Paid add-ons<div class="chips"><label><input type="checkbox" name="addon" value="extension" ${a.addons.includes("extension") ? "checked" : ""}><span>🧭 Sideboard</span></label><label><input type="checkbox" name="addon" value="android" ${a.addons.includes("android") ? "checked" : ""}><span>📱 Companion</span></label></div></div>
      <div class="grid2"><label class="field">Host seats<input class="inp" type="number" name="seats" min="1" max="50" value="${a.seats}"></label><label class="field">Price they see<input class="inp" name="price" maxlength="40" value="${esc(b.price || "")}" placeholder="${esc((CFG.billing || {}).price || "")}"></label></div>
      <label class="field">Plan name<input class="inp" name="plan" maxlength="60" value="${esc(b.plan || "")}" placeholder="Dialboard"></label><label class="field">Their own payment link (optional)<input class="inp" name="payLink" value="${esc(b.payLink || "")}" placeholder="https://buy.stripe.com/…"></label><label class="field">Note on their Billing page (optional)<input class="inp" name="note" maxlength="300" value="${esc(b.note || "")}"></label>
      <div class="err" id="planErr" role="alert"></div><button class="btn b-ink" type="submit">Save plan</button></form>`,
    Features: `<form id="lockForm" novalidate style="display:grid;gap:14px"><p class="hint">Their admins choose features themselves. Anything you set here wins over their choice.</p><div class="ovr">${FLAGS.map(f => `<label><span>${esc(f.name)}</span><select name="lock" data-f="${f.id}">${sel(String(a.locks[f.id]), [["undefined", "Their choice"], ["true", "Always on"], ["false", "Always off"]])}</select></label>`).join("")}</div><button class="btn b-ink" type="submit" ${w.access ? "" : "disabled"}>Save features</button></form>`,
    About: `<section><h3>Team</h3><div class="people">${w.members.map(m => `<div class="person"><span class="av" style="background:#dde7ff">${esc((m.name || m.email)[0].toUpperCase())}</span><div><div class="nm">${esc(m.name || m.email.split("@")[0])}</div><small>${esc(m.email)}</small></div><span class="pill ${m.role === "admin" ? "p-admin" : "p-invite"}">${m.status === "pending" ? "Wants in" : m.role === "admin" ? "Admin" : "Member"}</span></div>`).join("")}</div></section>
      <section><h3>What they told us</h3>${ans ? `<dl class="facts">${QUESTIONS.map(q => `<div><dt>${esc(q.q)}</dt><dd>${[].concat(ans[q.id] || []).map(v => esc((q.a.find(x => x[0] === v) || [])[1] || v)).join(", ") || "–"}</dd></div>`).join("")}</dl>` : '<p class="hint">They skipped the questions.</p>'}</section>
      <section><h3>Signed up from</h3><p class="hint">${dev ? esc(dev.info) + (rep ? `<br><b style="color:var(--red)">The same device signed up ${esc(rep)}.</b>` : "") : "No device details for this one."}</p></section>`
  }[part];
  openSheet(`<div class="sh-h"><div class="sh-top">${mono(w)}<div><h2 id="shT">${esc(w.name)}</h2><p>${esc(fb.address(w.address || w.slug))} · ${esc(w.size || "?")} reps</p></div><button class="sh-x" type="button" data-x aria-label="Close">✕</button></div><div class="row-btns">${pill(w)}<a class="chip" style="text-decoration:none" href="/${esc(w.slug)}" target="_blank" rel="noopener">Their page ↗</a><button class="chip" type="button" data-do="mail">Email them</button></div><div class="seg" role="group" aria-label="Part">${PARTS.map(p => `<button type="button" class="${p === part ? "on" : ""}" aria-pressed="${p === part}" data-part="${p}">${p}</button>`).join("")}</div></div><div class="sh-b">${body}</div>`); sheet.dataset.slug = w.slug; sheet.dataset.lead = "";
}
sheet.addEventListener("click", async e => {
  if (e.target.closest("[data-x]")) return closeSheet(); const p = e.target.closest("[data-part]"), w = cur(); if (p && w) { if ($("wsNotes")) await keepNotes(); part = p.dataset.part; company(w); sheet.scrollTop = 0; return; }
  const cp = e.target.closest("[data-copy]"); if (cp) { try { await navigator.clipboard.writeText(cp.dataset.copy); toast("Copied"); } catch (x) { toast("Couldn't copy. Select it and copy by hand.", true); } return; }
  const b = e.target.closest("[data-do]"); if (!b || !w) return;
  if (b.dataset.do === "recode") return ask({ title: "Make a new setup code?", text: "Every TV and Sideboard using the old code stops working until it gets the new one. Use this if the code got out.", ok: "Make a new code", danger: true, icon: "🔑", onOk: async () => { await fb.saveApp(w.slug, w.links.ops.split("?")[0], w.links.code, true); await refresh(); toast("New code ready"); } });
  if (b.dataset.do === "mail") { closeSheet(true); $("msgTo").value = "w:" + w.slug; location.hash = "messages"; return msgCount(); }
  if (b.dataset.do === "approve") approve(w); if (b.dataset.do === "setup") runSetup(w, b); if (b.dataset.do === "delete") return removeCompany(w); if (b.dataset.do === "reopen") { b.disabled = true; try { await fb.reopen(w.slug); await refresh(); toast("Open again. Invite someone, then make them an admin."); } catch (x) { b.disabled = false; toast(fb.nice(x), true); } return; } if (b.dataset.do === "mkcode") { b.disabled = true; try { await fb.saveApp(w.slug, w.links.ops.split("?")[0], ""); await refresh(); toast("The setup code is ready"); } catch (x) { b.disabled = false; toast(fb.nice(x), true); } return; } if (b.dataset.do === "decline") return decline(w); if (b.dataset.do === "undecline") { b.disabled = true; try { await fb.undecline(w.slug); await refresh(); toast("They're back in line"); } catch (x) { b.disabled = false; toast(fb.nice(x), true); } return; }
});
function approve(w) {
  const rep = repeatOf(w), days = (CFG.billing || {}).trialDays || 7, box = (v, t, on) => `<label><input type="radio" name="how" value="${v}" ${on ? "checked" : ""}><span>${t}</span></label>`;
  ask({ title: `Approve ${w.name}?`, text: rep ? `Their device already had a trial for ${rep}.` : "They get an email as soon as you approve.", icon: rep ? "🕵️" : "🎉", ok: "Approve", html: `<div class="chips">${box("trial", `${days}-day free trial`, !rep)}${box("none", "No trial, plan first", !!rep)}</div>`, onOk: async d => {
    const none = d.querySelector("[name=how]:checked").value === "none"; await fb.approveWorkspace(w, none).catch(x => { throw new Error(fb.nice(x)); }); await refresh(); const sent = await notice(none ? "approved_paid" : "approved", WS.find(x => x.slug === w.slug)).catch(() => false); toast(sent ? "Approved. They've been emailed." : "Approved, but the email didn't go out. Let them know yourself.", !sent);
  } });
}
function decline(w) {
  ask({ title: `Decline ${w.name}?`, icon: "✋", danger: true, ok: "Decline", cancel: "Not now", text: "They leave the line. You can change your mind later.",
    html: '<label class="field" style="margin-top:14px"><span>Why? They see this on their page and in an email.</span><textarea class="inp" name="why" rows="4" maxlength="600" placeholder="We only set up teams in the US right now." autofocus></textarea></label>',
    onOk: async d => {
      const why = d.querySelector("[name=why]").value.trim(); if (!why && !d.dataset.sure) { d.dataset.sure = "1"; throw new Error("No reason? Press Decline again to send it without one."); }
      try { await fb.declineCompany(w.slug, why); } catch (x) { throw new Error(String(x.code).includes("permission") ? "Firebase said no. Publish the newest rules, then try again." : fb.nice(x)); }
      const to = people(w, "notice"), sent = to.length && await fb.tracker("send", { template: "custom", update: false, to, button: null, subject: `About your Dialboard request for ${w.name}`,
        text: `Thank you for asking about Dialboard for ${w.name}. We read every request, and we're sorry to say we can't set this one up right now.${why ? "\n\n" + why : ""}\n\nIf something has changed, or you think we got it wrong, write to us at hello@getdialboard.com. A real person reads it.` }).then(r => r.sent > 0, () => false);
      await refresh(); toast(sent ? "Declined. They've been emailed." : "Declined, but the email didn't go out. They'll still see it on their page.", !sent);
    } });
}
const staffSave = (w, patch) => { w.staff = Object.assign({ notes: "", steps: {} }, w.staff, patch); return fb.saveStaffNotes(w.slug, w.staff); };
async function keepNotes() { const w = cur(), t = $("wsNotes"); if (!w || !t || t.value === ((w.staff || {}).notes || "")) return; try { await staffSave(w, { notes: t.value.slice(0, 4000) }); toast("Notes saved"); } catch (x) { say(x); } }
sheet.addEventListener("focusout", e => { if (e.target.id === "wsNotes") keepNotes(); });
sheet.addEventListener("change", e => { const w = cur(); if (w && e.target.dataset.step) { const steps = {}; sheet.querySelectorAll("[data-step]").forEach(i => { if (i.checked) steps[i.dataset.step] = true; }); staffSave(w, { steps }).then(companies, say); } });
sheet.addEventListener("submit", async e => {
  e.preventDefault(); const f = e.target, w = cur(), b = f.querySelector("[type=submit]"); if (!w) return; const label = b.textContent, busy = on => { b.disabled = on; b.innerHTML = on ? '<i class="ui-spin"></i>' : esc(label); };
  if (f.id === "appForm") {
    const url = f.url.value.trim().split("?")[0]; $("appErr").textContent = ""; if (!fb.APP_URL.test(url)) return $("appErr").textContent = "Paste the web app address from Deploy > Manage deployments. It ends in /exec.";
    if (url === CFG.leadsUrl) return $("appErr").textContent = "That's your own Dialboard Server. Use the address from this company's script.";
    document.activeElement.blur(); busy(true);
    try {
      await fb.saveApp(w.slug, url, w.links.code); if (location.search) history.replaceState(null, "", "/admin#" + w.slug); delete SCR[url]; await refresh(); toast("Saved. Now press Run setup");
    } catch (x) { if ($("appErr")) $("appErr").textContent = fb.nice(x); } finally { if (b.isConnected) busy(false); } return;
  }
  const a = w.access || { status: "trial", locks: {}, addons: [], seats: 1 }, bill = w.billing || {};
  if (f.id === "lockForm") {
    const locks = {}; f.querySelectorAll("[data-f]").forEach(s => { if (s.value !== "undefined") locks[s.dataset.f] = s.value === "true"; }); busy(true);
    try { await fb.savePlan(w.slug, { status: a.status, until: until(w), locks, addons: a.addons, seats: a.seats }, Object.assign({ status: a.status }, bill), !!w.config); await refresh(); toast("Features saved"); } catch (x) { say(x); } finally { if (b.isConnected) busy(false); } return;
  }
  $("planErr").textContent = ""; const payLink = f.payLink.value.trim(), [y, m, d] = f.until.value.split("-").map(Number), was = state(w); if (payLink && !/^https:\/\/[^\s"<>]+$/.test(payLink)) return $("planErr").textContent = "The payment link must start with https://"; if (!y) return $("planErr").textContent = "Pick a date.";
  const access = { status: f.status.value, until: new Date(y, m - 1, d, 23, 59).getTime(), locks: a.locks, addons: [...f.querySelectorAll("[name=addon]:checked")].map(i => i.value), seats: Math.max(1, Math.min(50, Math.round(Number(f.seats.value) || 1))) }; document.activeElement.blur(); busy(true);
  try {
    await fb.savePlan(w.slug, access, { status: access.status, plan: f.plan.value.trim(), price: f.price.value.trim(), renews: f.until.value, payLink, note: f.note.value.trim() }, !!w.config); await refresh(); const now = WS.find(x => x.slug === w.slug); toast("Plan saved");
    for (const [s, t, q] of [["paid", "paid", "Tell them the payment went through?"], ["past_due", "past_due", "Tell them a payment is due?"]]) if (was !== s && state(now) === s && await ask({ title: q, text: `Goes to ${admins(now).map(x => x.email).join(", ") || "their admins"}.`, ok: "Send email", cancel: "Don't send", icon: "✉️" })) { const ok = await notice(t, now).catch(() => false); toast(ok ? "Emailed" : "The email didn't go out", !ok); }
  } catch (x) { if ($("planErr")) $("planErr").textContent = fb.nice(x); } finally { if (b.isConnected) busy(false); }
});

const people = (w, kind) => admins(w).filter(m => kind !== "update" || (m.notify || {}).email !== false).map(m => ({ email: m.email, name: m.name || "" }));
async function notice(template, w) { const to = people(w, "notice"); if (!to.length) return false; const r = await fb.tracker("send", { template, to, company: w.name, page: "https://" + fb.address(w.address || w.slug), until: until(w) }); return r.sent > 0; }
function syncNotices() { if (!LEADS) return; fb.tracker("workspaces", { list: WS.filter(w => w.access).map(w => ({ slug: w.slug, name: w.name, status: w.access.status, until: until(w), page: "https://" + fb.address(w.address || w.slug), to: people(w, "notice") })) }).catch(() => {}); }

const TPL = { custom: "✍️ Blank", approved: "🎉 Approved", ready: "🚀 Floor ready", trial_ending: "⏳ Trial ending", trial_ended: "🔒 Trial ended", past_due: "💳 Payment due" };
$("msgTpl").innerHTML = Object.entries(TPL).map(([k, l], i) => `<label><input type="radio" name="tpl" value="${k}" ${i ? "" : "checked"}><span>${l}</span></label>`).join("");
const mf = $("msgForm"), tpl = () => mf.tpl.value || "custom";
function targets() { const v = $("msgTo").value; return v.startsWith("w:") ? WS.filter(w => "w:" + w.slug === v) : WS.filter(w => v === "all" ? ["paid", "trial", "past_due"].includes(state(w)) : state(w) === v); }
const kindOf = () => tpl() === "custom" ? mf.kind.value : "notice";
function msgCount() { const p = targets().flatMap(w => people(w, kindOf())); $("msgWho").textContent = p.length ? `${plural(p.length, "person").replace("persons", "people")} will get this` : "Nobody matches yet"; return p; }
const own = () => ({ template: "custom", update: mf.kind.value === "update", subject: mf.subject.value.trim(), text: mf.text.value.trim(), button: mf.blabel.value.trim() && /^https:\/\/\S+$/.test(mf.burl.value.trim()) ? [mf.blabel.value.trim(), mf.burl.value.trim()] : null });
let pv = 0;
function preview() {
  clearTimeout(pv); $("msgOwn").hidden = tpl() !== "custom"; pv = setTimeout(async () => {
    if (!LEADS) { $("prev").srcdoc = '<p style="font:600 16px system-ui;padding:60px 30px;text-align:center;color:#5d6072">The preview shows up once your Dialboard Server answers.</p>'; return; }
    const w = targets()[0], d = tpl() === "custom" ? Object.assign(own(), {}) : { template: tpl(), company: w ? w.name : "Acme Solar", page: "https://" + fb.address(w ? w.slug : "acme"), until: (w && until(w)) || Date.now() + 2 * DAY };
    if (d.template === "custom") { d.subject = d.subject || "Your subject"; d.text = d.text || "Your message shows up here as you type."; } $("prevS").textContent = d.subject || TPL[tpl()].slice(3);
    try { const r = await fb.tracker("preview", d); $("prev").srcdoc = r.html; } catch (x) {}
  }, 450);
}
mf.addEventListener("change", () => { msgCount(); preview(); }); mf.addEventListener("input", preview);
mf.addEventListener("submit", async e => {
  e.preventDefault(); const to = msgCount(), t = tpl(); $("msgErr").textContent = ""; if (!to.length) return $("msgErr").textContent = "Nobody to send to."; if (t === "custom" && (!mf.subject.value.trim() || !mf.text.value.trim())) return $("msgErr").textContent = "Add a subject and a message."; if (mf.burl.value.trim() && t === "custom" && !own().button) return $("msgErr").textContent = "A button needs both its words and a link that starts with https://";
  ask({ title: `Send to ${plural(to.length, "person").replace("persons", "people")}?`, text: to.slice(0, 6).map(p => p.email).join(", ") + (to.length > 6 ? ` and ${to.length - 6} more` : ""), icon: "✉️", ok: "Send it", onOk: async () => {
    let sent = 0, failed = 0; if (t === "custom") { const r = await fb.tracker("send", Object.assign(own(), { to })); sent = r.sent; failed = r.failed; } else for (const w of targets()) { if (await notice(t, w)) sent += people(w, "notice").length; }
    toast(`Sent to ${sent}${failed ? `, ${failed} didn't go out` : ""}`); if (t === "custom") { mf.subject.value = mf.text.value = mf.blabel.value = mf.burl.value = ""; preview(); }
  } });
});

const LC = { New: "#2f6bff", Contacted: "#ffb300", "Demo booked": "#7a5cff", Trial: "#10c4b0", Won: "#7fb800", Lost: "#a3a6b6" };
let leadShow = "All", leadStage = "New";
let leadPg = 0;
const small = matchMedia("(max-width:760px)"), perPage = () => { const w = $("board").clientWidth || 1000, cols = small.matches ? 1 : Math.max(1, Math.floor((w + 10) / 290)); return cols * Math.max(small.matches ? 8 : 4, Math.min(12, Math.floor((innerHeight - (small.matches ? 430 : 330)) / (small.matches ? 76 : 88)))); };
async function loadLeads() { try { const r = await fb.tracker("leads"); LEADS = r.leads; STATUSES = r.statuses; sheetUrl = r.sheetUrl; leadErr = ""; } catch (e) { LEADS = null; leadErr = e.message || "Can't reach it right now."; } paint(); if (location.hash === "#messages") preview(); }
const LF = { All: () => true, Due: l => l.follow_up && l.follow_up <= iso(Date.now()) && !["Won", "Lost"].includes(l.status), "No contact yet": l => l.status === "New", "Has email": l => l.email };
function leadRows() { const q = $("leadQ").value.trim().toLowerCase(); return (LEADS || []).filter(l => LF[leadShow](l) && (!q || [l.name, l.company, l.email, l.phone, l.message, ...l.activity.map(a => a.x)].join(" ").toLowerCase().includes(q))).sort((a, b) => (a.follow_up || "9").localeCompare(b.follow_up || "9") || b.updated - a.updated); }
function drawLeads() {
  if (!LEADS) { $("leadSub").textContent = ""; $("leadF").innerHTML = ""; $("board").innerHTML = `<div class="calm"><i>${leadErr ? "🔌" : "⏳"}</i>${esc(leadErr || "Loading your leads…")}</div>`; return; }
  const rows = leadRows(), t = iso(Date.now()); $("leadSub").textContent = `${LEADS.length} in all${rows.length !== LEADS.length ? `, ${rows.length} shown` : ". Drag a card onto a stage to move it."}`;
  $("leadF").innerHTML = Object.keys(LF).map(k => `<button type="button" class="${k === leadShow ? "on" : ""}" aria-pressed="${k === leadShow}" data-f="${k}">${k}<small>${LEADS.filter(LF[k]).length}</small></button>`).join("");
  if (!STATUSES.includes(leadStage)) leadStage = STATUSES[0];
  $("stages").innerHTML = STATUSES.map(s => `<button type="button" class="${s === leadStage ? "on" : ""}" aria-pressed="${s === leadStage}" data-st="${esc(s)}" style="--c:${LC[s] || "#2f6bff"}"><i></i>${esc(s)}<small>${rows.filter(l => l.status === s).length}</small></button>`).join("");
  const c = rows.filter(l => l.status === leadStage), n = perPage(), pages = Math.max(1, Math.ceil(c.length / n)); leadPg = Math.max(0, Math.min(leadPg, pages - 1));
  $("board").innerHTML = c.slice(leadPg * n, leadPg * n + n).map(l => `<button type="button" class="card-l" data-id="${esc(l.id)}" ${drawLeads.done ? 'style="animation:none"' : ""}><span><b>${esc(l.company || l.name)}</b><p>${esc([l.name !== l.company ? l.name : "", l.message].filter(Boolean).join(" · ") || l.source)}</p></span><div>${l.follow_up ? `<em class="pill ${l.follow_up <= t ? "s-past_due" : "p-invite"}">📅 ${day(l.follow_up + "T12:00")}</em>` : ""}${l.phone ? '<i title="Has a phone number">📞</i>' : ""}${l.email ? '<i title="Has an email">✉️</i>' : ""}</div></button>`).join("") || `<div class="empty">${leadRows.q ? "Nothing matches in" : "Nobody in"} ${esc(leadStage)} right now.</div>`;
  $("pager").hidden = pages < 2; $("pager").innerHTML = `<button type="button" data-pg="-1" ${leadPg ? "" : "disabled"}>‹ Back</button><span>${leadPg * n + 1}–${Math.min(c.length, leadPg * n + n)} of ${c.length}</span><button type="button" data-pg="1" ${leadPg < pages - 1 ? "" : "disabled"}>Next ›</button>`; drawLeads.done = true;
}
const refit = () => { if (LEADS && !D) drawLeads(); }, findStage = () => { leadPg = 0; const r = leadRows(); if (r.length && !r.some(l => l.status === leadStage)) leadStage = STATUSES.find(s => r.some(l => l.status === s)); drawLeads(); };
$("stages").addEventListener("click", e => { const b = e.target.closest("[data-st]"); if (b) { leadStage = b.dataset.st; leadPg = 0; drawLeads(); } });
$("pager").addEventListener("click", e => { const b = e.target.closest("[data-pg]"); if (b) { leadPg += Number(b.dataset.pg); drawLeads(); $("pager").querySelector(`[data-pg="${b.dataset.pg}"]`).focus(); } });
addEventListener("resize", () => { clearTimeout(refit.t); refit.t = setTimeout(refit, 150); });
$("leadQ").addEventListener("input", () => { leadRows.q = $("leadQ").value.trim(); findStage(); }); $("leadF").addEventListener("click", e => { const b = e.target.closest("[data-f]"); if (b) { leadShow = b.dataset.f; findStage(); } });
async function saveLead(id, patch, note) {
  const i = LEADS.findIndex(l => l.id === id), was = LEADS[i]; if (patch.status) { LEADS[i] = Object.assign({}, was, { status: patch.status }); paint(); }
  try { const r = await fb.tracker("save", { id, patch }); LEADS[LEADS.findIndex(l => l.id === id)] = r.lead; paint(); if (sheet.dataset.lead === id) lead(r.lead); if (note) toast(note); } catch (x) { if (patch.status) { LEADS[i] = was; paint(); } toast(x.message, true); }
}
let D = null;
$("board").addEventListener("pointerdown", e => {
  const c = e.target.closest(".card-l"); if (!c || e.button) return; const touch = e.pointerType === "touch"; D = { c, x: e.clientX, y: e.clientY, id: e.pointerId, on: false, ready: !touch }; if (touch) D.t = setTimeout(() => { if (D) { D.ready = true; navigator.vibrate?.(12); lift(); } }, 260);
});
function lift() { const r = D.c.getBoundingClientRect(); D.on = true; D.dx = D.x - r.left; D.dy = D.y - r.top; D.g = D.c.cloneNode(true); D.g.classList.add("drag"); D.g.style.width = r.width + "px"; D.g.style.left = r.left + "px"; D.g.style.top = r.top + "px"; document.body.append(D.g); D.c.classList.add("gone"); document.body.style.userSelect = "none"; }
addEventListener("pointermove", e => {
  if (!D || e.pointerId !== D.id) return; const far = Math.hypot(e.clientX - D.x, e.clientY - D.y); if (!D.on) { if (!D.ready) { if (far > 8) { clearTimeout(D.t); D = null; } return; } if (far < 6) return; lift(); }
  D.g.style.left = e.clientX - D.dx + "px"; D.g.style.top = e.clientY - D.dy + "px";
  const o = document.elementFromPoint(e.clientX, e.clientY)?.closest("#stages [data-st]"); document.querySelectorAll("#stages .over").forEach(x => x !== o && x.classList.remove("over")); D.over = o; if (o) o.classList.add("over");
});
document.addEventListener("touchmove", e => { if (D && D.on) e.preventDefault(); }, { passive: false });
const drop = e => { if (!D || e.pointerId !== D.id) return; const d = D; D = null; clearTimeout(d.t); if (!d.on) return; d.g.remove(); d.c.classList.remove("gone"); document.body.style.userSelect = ""; document.querySelectorAll("#stages .over").forEach(x => x.classList.remove("over")); drop.at = Date.now(); const l = LEADS.find(x => x.id === d.c.dataset.id); if (e.type === "pointerup" && d.over && l && d.over.dataset.st !== l.status) saveLead(l.id, { status: d.over.dataset.st }, `${l.company || l.name} → ${d.over.dataset.st}`); };
addEventListener("pointerup", drop); addEventListener("pointercancel", drop);
$("board").addEventListener("click", e => { const c = e.target.closest(".card-l"); if (c && Date.now() - (drop.at || 0) > 250) lead(LEADS.find(l => l.id === c.dataset.id)); });
$("board").addEventListener("keydown", e => { const c = e.target.closest(".card-l"), n = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!c || !n || !e.altKey) return; e.preventDefault(); const l = LEADS.find(x => x.id === c.dataset.id), s = STATUSES[STATUSES.indexOf(l.status) + n]; if (s) saveLead(l.id, { status: s }, `${l.company || l.name} → ${s}`).then(() => $("board").querySelector(`[data-id="${l.id}"]`)?.focus()); });

function lead(l) {
  openSheet(`<div class="sh-h"><div class="sh-top"><span class="mono" style="--c:${hue(l.company || l.name)}">${esc((l.company || l.name || "?")[0].toUpperCase())}</span><div><h2 id="shT">${esc(l.company || l.name)}</h2><p>${esc([l.name !== l.company ? l.name : "", l.size && l.size + " reps"].filter(Boolean).join(" · "))}</p></div><button class="sh-x" type="button" data-x aria-label="Close">✕</button></div></div>
    <div class="sh-b"><section><div class="row-btns" style="margin:0">${l.phone ? `<a class="btn b-ink" href="tel:${esc(l.phone.replace(/[^\d+]/g, ""))}">📞 ${esc(l.phone)}</a>` : ""}${l.email ? `<a class="btn b-soft" href="mailto:${esc(l.email)}">✉️ ${esc(l.email)}</a>` : ""}</div><div class="grid2"><label class="field">Stage<select class="inp" data-k="status">${STATUSES.map(s => `<option ${s === l.status ? "selected" : ""}>${esc(s)}</option>`).join("")}</select></label><label class="field">Follow up on<input class="inp" type="date" data-k="follow_up" value="${esc(l.follow_up)}"></label></div></section>
    ${l.message ? `<p class="quote" style="margin:0">${esc(l.message)}</p>` : ""}<section><h3>Just did something?</h3><div class="chips">${["Called, no answer", "Left voicemail", "Spoke with them", "Emailed", "Texted"].map(x => `<button class="chip" type="button" data-log="${x}">${x}</button>`).join("")}</div><form class="inv" id="noteForm"><input class="inp" name="note" maxlength="1000" placeholder="Add a note" aria-label="Add a note" autocomplete="off"><button class="btn b-soft" type="submit">Add</button></form></section>
    <section><h3>History</h3><ul class="tl">${l.activity.slice().reverse().slice(0, 40).map(a => `<li><span>${esc(a.x)}</span><small>${day(a.t)}</small></li>`).join("") || "<li><span>Nothing yet</span></li>"}</ul><p class="hint">${esc([l.source && "From: " + l.source, l.contact_pref && "prefers " + l.contact_pref.toLowerCase(), l.best_time && l.best_time !== "Anytime" && l.best_time.toLowerCase()].filter(Boolean).join(" · "))}</p></section>
    <div class="row-btns" style="margin:0"><button class="chip" type="button" data-edit>Edit details</button><button class="chip warn" type="button" data-del>Delete lead</button></div></div>`); sheet.dataset.lead = l.id; sheet.dataset.slug = "";
}
const curLead = () => (LEADS || []).find(l => l.id === sheet.dataset.lead);
sheet.addEventListener("change", e => { const l = curLead(); if (l && e.target.dataset.k) saveLead(l.id, { [e.target.dataset.k]: e.target.value }, "Saved"); });
sheet.addEventListener("submit", e => { if (e.target.id !== "noteForm") return; e.preventDefault(); const v = e.target.note.value.trim(), l = curLead(); if (v && l) saveLead(l.id, { note: v }, "Note added"); });
sheet.addEventListener("click", e => {
  const l = curLead(); if (!l) return; const g = e.target.closest("[data-log]"); if (g) return saveLead(l.id, { log: g.dataset.log }, "Logged"); if (e.target.closest("[data-edit]")) return leadForm(l);
  if (e.target.closest("[data-del]")) ask({ title: `Delete ${l.company || l.name}?`, text: "The lead and its history are removed from your Sheet for good.", ok: "Delete", danger: true, icon: "🗑️", onOk: async () => { await fb.tracker("delete", { id: l.id }); LEADS = LEADS.filter(x => x.id !== l.id); closeSheet(); paint(); toast("Deleted"); } });
});
function leadForm(l) {
  const v = l || {}, f = (k, n, t, w) => `<label class="field" ${w ? 'style="grid-column:1/-1"' : ""}>${n}<input class="inp" name="${k}" ${t ? `type="${t}"` : ""} maxlength="160" value="${esc(v[k] || "")}" autocomplete="off" ${k === "company" ? "autofocus" : ""}></label>`;
  ask({ title: l ? "Edit details" : "Add a lead", ok: l ? "Save" : "Add lead", html: `<div class="grid2">${f("company", "Company", "", true)}${f("name", "Name")}${f("size", "Reps")}${f("phone", "Phone", "tel")}${f("email", "Email", "email")}${l ? "" : `<label class="field" style="grid-column:1/-1">Note<textarea class="inp" name="message" rows="3" style="height:auto;padding:12px 15px;font:inherit"></textarea></label>`}</div>`, onOk: async d => {
    const x = Object.fromEntries([...d.querySelectorAll("[name]")].map(i => [i.name, i.value.trim()])); if (!x.company && !x.name) throw new Error("Add a company or a name."); if (l) return saveLead(l.id, { edit: x }, "Saved"); const r = await fb.tracker("add", { list: [x] }); LEADS = r.leads; paint(); toast("Added");
  } });
}
$("leadAdd").addEventListener("click", () => LEADS ? leadForm(null) : toast(leadErr || "Your leads are still loading.", true));
function parseCsv(t) { const rows = [[]]; let v = "", q = false; t = t.replace(/^﻿/, "").replace(/\r/g, ""); for (let i = 0; i < t.length; i++) { const c = t[i]; if (q) { if (c === '"') { if (t[i + 1] === '"') { v += '"'; i++; } else q = false; } else v += c; } else if (c === '"') q = true; else if (c === ",") { rows[rows.length - 1].push(v); v = ""; } else if (c === "\n") { rows[rows.length - 1].push(v); v = ""; rows.push([]); } else v += c; } rows[rows.length - 1].push(v); return rows.filter(r => r.some(x => x.trim())); }
function importLeads() {
  ask({ title: "Import leads", text: "A CSV with a header row: company, name, phone, email, size, source, message. Companies you already have are skipped.", icon: "📥", ok: "Import", html: `<label class="btn b-soft b-wide" style="cursor:pointer"><span id="csvName">Pick a .csv file</span><input class="ui-native" type="file" name="file" accept=".csv,text/csv"></label><label class="field">Or paste the rows<textarea class="inp" name="csv" rows="4" style="height:auto;padding:12px 15px;font:inherit"></textarea></label>`,
    setup: d => d.querySelector("[name=file]").addEventListener("change", e => { d.querySelector("#csvName").textContent = e.target.files[0] ? e.target.files[0].name : "Pick a .csv file"; }), onOk: async d => {
      const file = d.querySelector("[name=file]").files[0], text = file ? await file.text() : d.querySelector("[name=csv]").value; if (!text.trim()) throw new Error("Pick a file or paste the rows."); const rows = parseCsv(text), head = rows.shift().map(h => h.trim().toLowerCase()); if (!head.includes("company") && !head.includes("name")) throw new Error("The first row needs a company or name column.");
      const list = rows.map(r => Object.fromEntries(head.map((h, i) => [h === "notes" ? "message" : h, (r[i] || "").trim()]))); let added = 0, skipped = 0; for (let i = 0; i < list.length; i += 100) { const r = await fb.tracker("add", { list: list.slice(i, i + 100) }); LEADS = r.leads; added += r.added; skipped += r.skipped; } drawLeads.done = false; paint(); toast(`Added ${added}${skipped ? `, skipped ${skipped} you already had` : ""}`);
    } });
}
function exportLeads() { const k = ["company", "name", "phone", "email", "size", "status", "follow_up", "source", "message"], c = v => { v = String(v == null ? "" : v); if (/^[=+\-@]/.test(v)) v = "'" + v; return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }, a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([[k, ...leadRows().map(l => k.map(x => l[x]))].map(r => r.map(c).join(",")).join("\n")], { type: "text/csv" })); a.download = "dialboard-leads.csv"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
$("leadMore").addEventListener("click", () => LEADS ? ask({ title: "Your lead list", ok: "Done", cancel: null, html: '<div class="menu2"><button type="button" data-m="in">📥 Import a CSV</button><button type="button" data-m="out">📤 Export what\'s shown</button><button type="button" data-m="sheet">📗 Open the Google Sheet</button></div>', setup: (d, close) => d.addEventListener("click", e => { const b = e.target.closest("[data-m]"); if (!b) return; close(false); if (b.dataset.m === "in") setTimeout(importLeads, 190); else if (b.dataset.m === "out") exportLeads(); else window.open(sheetUrl, "_blank", "noopener"); }) }) : toast(leadErr || "Your leads are still loading.", true));
