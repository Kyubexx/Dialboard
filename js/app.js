import * as fb from "./fb.js";
import { stepBox } from "./step.js";
import { ask, toast, film } from "./ui.js";
import { useIcon, iconOf, toIcon } from "./brand.js";
import { zip } from "./zip.js";
import { crmTab } from "./crm.js";
import { tidy, openNow } from "./status-info.js?v=2";
import { FLAGS, PERMS, PRESETS, effectiveFlags, presetOf, defaultFlags } from "./flags.js";

const $ = id => document.getElementById(id);
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const CFG = window.DIALBOARD_CONFIG || {}, BILL = CFG.billing || {}, CONTACT = CFG.contact || {};
const params = new URLSearchParams(location.search);
let slug = String(params.get("w") || "").toLowerCase();
const shownAs = () => (ws && ws.address) || slug;
let waitingRoom = false, ws = null, me = null, links = {}, billing = null, isStaff = false, config = { flags: {} }, plan = null, brand = null;

if (slug && fb.okSlug(slug)) history.replaceState(null, "", "/" + slug + location.hash);

function deny(title, text, btn, href) {
  $("loading").hidden = true; $("main").hidden = true; $("denied").hidden = false;
  $("dTitle").textContent = title; $("dText").textContent = text; $("dBtn").textContent = btn; $("dBtn").href = href;
}
const safeUrl = u => /^(https:\/\/[^\s"<>]+|\/[^\s"<>]*)$/.test(String(u || "")) ? u : "";
const httpsOnly = u => /^https:\/\/[^\s"<>]+$/.test(String(u || "")) ? u : "";
function setLink(el, url, label) { const ok = safeUrl(url); el.classList.toggle("off", !ok); if (ok) el.href = ok; else el.removeAttribute("href"); if (label && !ok) el.textContent = label; }
async function copy(text, what) {
  try { await navigator.clipboard.writeText(text); toast(what + " copied"); }
  catch (e) { ask({ title: "Copy this " + what.toLowerCase(), html: `<input class="inp" readonly value="${esc(text)}" onfocus="this.select()" autofocus>`, ok: "Done", cancel: null }); }
}

let started = false, stepped = false;
fb.onUser(async u => {
  if (started) return; started = true;
  if (!fb.configured) return deny("Sign-in opens soon", "Company accounts aren't switched on yet.", "Back to Dialboard", "/");
  if (!u) {
    if (fb.okSlug(slug) && await fb.slugTaken(slug).then(t => !t, () => false)) return location.replace("/unclaimed?w=" + encodeURIComponent(slug));
    return location.replace("/login?next=" + encodeURIComponent("/" + slug));
  }
  if (!u.emailVerified) return location.replace("/login");
  $("me").hidden = false; paintMe(u);
  if (!fb.okSlug(slug)) return deny("Page not found", "That Dialboard address doesn't exist.", "Go to my Dialboard", "/login");
  try {
    slug = await fb.realSlug(slug);
    const r = await fb.loadWorkspace(slug);
    if (!r.access && !r.pending && await fb.slugTaken(slug).then(t => !t, () => false)) return location.replace("/unclaimed?w=" + encodeURIComponent(slug));
    if (!r.access) return r.pending
      ? deny("Waiting for approval", "An admin from your company still needs to approve you.", "Check again", "/login")
      : deny("No access", "This Dialboard belongs to another company, or you haven't been added yet.", "Go to my Dialboard", "/login");
    ws = r.ws; me = r.me; links = r.links || {}; billing = r.billing; isStaff = !!r.staff; config = r.config; plan = r.plan; brand = r.brand; useIcon(brand); history.replaceState(null, "", "/" + shownAs() + location.hash);
    if (!ws.approved && ws.declined && !isStaff) return deny("We can't set you up right now", (ws.declined.reason ? ws.declined.reason + "\n\n" : "") + "If something has changed, or you think we got it wrong, write to us. A real person reads it.", "Message us", "mailto:hello@getdialboard.com?subject=" + encodeURIComponent("About " + ws.name));
    waitingRoom = !ws.approved && !isStaff;
    render(u);
  } catch (e) { deny("Couldn't load", fb.nice(e), "Try again", location.pathname); }
});
function paintMe(u) {
  $("meName").textContent = $("mmName").textContent = u.displayName || u.email.split("@")[0]; $("meEmail").textContent = $("mmEmail").textContent = u.email;
  $("meAv").textContent = (u.displayName || u.email)[0].toUpperCase();
}

const TABS = ["overview", "floor", "team", "features", "crm", "billing", "downloads", "support", "account"];
const ADMIN_TABS = ["team", "features", "crm"];
const FREE_TABS = ["overview", "billing", "support", "account"];
const ended = () => !!(plan && !me.staff && !fb.planLive(plan));
const canBill = () => me && (me.role === "admin" || !!(me.perms || {}).billing_view);
function showTab() {
  const admin = me && me.role === "admin";
  let t = location.hash.slice(1); if (t === "settings") t = "account"; if (t === "floor" && !(waitingRoom && admin)) t = "overview";
  if (!TABS.includes(t) || (ADMIN_TABS.includes(t) && !admin) || (t === "billing" && !canBill())) t = "overview";
  const shut = ended(), wall = shut && (t === "overview" || !FREE_TABS.includes(t));
  TABS.forEach(x => { $("t-" + x).hidden = wall || x !== t; }); $("wall").hidden = !wall; if (wall) paintWall();
  document.querySelectorAll("#tabs a").forEach(a => a.classList.toggle("shut", shut && !FREE_TABS.includes(a.dataset.tab)));
  document.querySelectorAll("#tabs a").forEach(a => a.classList.toggle("on", a.dataset.tab === t));
  const on = document.querySelector("#tabs a.on"); if (on) on.scrollIntoView({ block: "nearest", inline: "nearest" });
  if (t === "team" && !wall) loadTeam();
  if (waitingRoom && t === "crm") { $("t-crm").innerHTML = `<div class="panel" style="margin-top:0"><h2>🔒 Connect your CRM</h2><p class="sub" style="margin:8px 0 18px">This opens as soon as your workspace is approved. It works with HubSpot, Pipedrive, HighLevel, Close and more, and won deals go on your board by themselves.</p><button type="button" class="ui-watch" id="crmWatch" style="background-image:url(/assets/w/crm.jpg)"><span>▶ Watch how it works</span></button></div>`; return; }
  crmTab(t === "crm" && !wall, { root: $("t-crm"), slug, ops: links.ops, staff: isStaff });
}
addEventListener("hashchange", () => { if (ws) { showTab(); if (scrollY > 260) scrollTo({ top: 200, behavior: "smooth" }); } });

function paintWall() {
  const s = status(), when = trialEnd().toLocaleDateString(undefined, { month: "long", day: "numeric" }), never = plan && ws.createdAt && plan.until.toMillis() < Date.now() && s === "trial" && plan.at && Math.abs(plan.until.toMillis() - plan.at.toMillis()) < 60000, pay = payUrl();
  $("wallT").textContent = never ? "Ready when you are." : s === "canceled" ? "Your plan is canceled." : s === "past_due" ? "Your plan is paused." : "Your free trial has ended.";
  $("wallP").textContent = (never ? "Your workspace is set up. Operations, your TVs and everything else switch on with your plan." : `Everything on your floor is saved exactly how you left it${s === "trial" ? " on " + when : ""}. Pick up where you left off with a Dialboard plan.`) + (canBill() ? "" : " Your company's admin can take care of it.");
  $("wallPay").hidden = !canBill(); $("wallPay").textContent = s === "past_due" ? "Fix your payment" : custom() ? `Get Dialboard · ${billing.price || ""}`.replace(/ · $/, "") : "Pick your plan"; if (pay && custom()) { $("wallPay").href = pay; $("wallPay").target = "_blank"; } else { $("wallPay").href = "#billing"; $("wallPay").removeAttribute("target"); }
}
function render(u) {
  document.title = ws.name + " · Dialboard";
  $("crumb").textContent = "/ " + ws.name;
  const h = new Date().getHours(), first = (u.displayName || "").split(" ")[0];
  $("hello").textContent = (h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening") + (first ? ", " + first : "") + ".";
  $("helloSub").textContent = ws.name + " · " + fb.address(shownAs()) + (me.staff ? " · staff view" : "");
  const admin = me.role === "admin";
  document.querySelectorAll("#tabs [data-admin]").forEach(a => a.hidden = a.dataset.tab === "billing" ? !canBill() : !admin);
  $("staffLink").hidden = !isStaff; $("staffLink").href = "/admin#" + slug;

  const ops = httpsOnly(links.ops), tv = httpsOnly(links.display), panel = httpsOnly(links.panel);
  setLink($("tOps"), ops && plan ? "/operations?w=" + slug : ""); setLink($("tTv"), tv);
  $("setupBanner").hidden = !!(ops || tv || panel);
  const rows = [["🎛️", "Operations", ops && plan ? location.origin + "/operations?w=" + slug : ""], ["📺", "TV display", tv], ["🧭", "Sideboard", panel]].filter(r => r[2]);
  $("linkPanel").hidden = !rows.length;
  $("linkList").innerHTML = rows.map(([ic, n, url]) => `<div class="lk"><b>${ic} ${esc(n)}</b><code>${esc(url)}</code><button class="chip" type="button" data-copyurl="${esc(url)}" data-what="${esc(n)} link">Copy</button><a class="chip go" href="${esc(url)}" target="_blank" rel="noopener">Open</a></div>`).join("");
  trialBanner(); if (waitingRoom) waitRoom(admin);

  paintBilling(); paintDownloads(); paintContact(); if (admin) { paintFlags(); paintIcon(); } paintNotify();
  const pw = fb.hasPassword(); $("pwForm").hidden = !pw; $("pwGoogle").hidden = pw;
  $("nameForm").name.value = u.displayName || ""; $("acctEmail").value = u.email; if (!stepped) { stepped = true; stepBox($("stepBox"), toast); }
  $("mmAcct").href = isStaff ? "/admin#account" : "#account"; $("mmAcct").textContent = isStaff ? "🔐 My account" : "🔐 Account";
  if (me.staff) { $("youBox").hidden = $("youH").hidden = true; document.querySelector('#tabs [data-tab="account"]').textContent = "🏢 Workspace"; $("setForm").address.disabled = true; $("addrT").textContent = "Only their own admins can change the address."; }
  $("leaveBox").hidden = admin || !!me.staff;
  $("coBox").hidden = !admin; if (admin) { const f = $("setForm"); f.name.value = ws.name; f.address.value = shownAs(); $("addrT").textContent = ""; }
  $("loading").hidden = true; $("main").hidden = false;
  finishPick();
  fb.readStatus().then(d => { const n = openNow(tidy(d)).find(x => x.kind !== "info"); $("downBanner").hidden = !n; if (n) $("downText").textContent = n.title; }).catch(() => {});
  showTab();
}
function finishPick() {
  let w = null; try { w = JSON.parse(localStorage.getItem("dialboard-want")); } catch (e) {}
  if (!w || !canBill() || me.staff || waitingRoom) return;
  const drop = () => { try { localStorage.removeItem("dialboard-want"); } catch (e) {} }, paid = status() === "active", addon = w.want === "extension" || w.want === "android" || w.want === "complete", wants = w.want === "complete" ? ["extension", "android"] : addon ? [w.want] : w.want === "both" ? ["extension"] : [];
  if (!(Date.now() - w.t < 14 * 864e5) || (paid && (!addon || wants.every(k => ((plan && plan.addons) || []).includes(k))))) return drop();
  if (paid) { drop(); history.replaceState(null, "", "#downloads"); }
  else if (!w.seen) { if (wants.length) { wants.forEach(k => buy.add.add(k)); paintBuy(); } w.seen = 1; try { localStorage.setItem("dialboard-want", JSON.stringify(w)); } catch (e) {} history.replaceState(null, "", "#billing"); }
}
document.addEventListener("click", e => {
  const c = e.target.closest("[data-copyurl]"); if (c) return copy(c.dataset.copyurl, c.dataset.what);
  const d = e.target.closest("[data-copy]"); if (d) { const url = httpsOnly(links[d.dataset.copy]); if (!url) return toast("We haven't set that up yet"); copy(d.dataset.copy === "ops" ? location.origin + "/operations?w=" + slug : url, d.dataset.copy === "display" ? "TV link" : "Operations link"); }
});

let prep = null, lineTimer = 0;
function drawLine(q) {
  const n = q.place, total = Math.max(q.waiting, n), ahead = n - 1;
  $("lineT").textContent = !n ? "You're in line." : n === 1 ? "You're next!" : `You're #${n} in line.`;
  if (n) $("lineP").textContent = `${n === 1 ? "We're working on yours now." : `${ahead} ${ahead === 1 ? "company is" : "companies are"} ahead of you.`} We set up and test every workspace by hand, so approval usually takes a few hours. We'll email you the moment yours is ready.`;
  const from = Math.max(1, Math.min(n - 2, total - 5)), list = n ? Array.from({ length: Math.min(6, total) }, (_, i) => from + i).filter(i => i <= total) : [];
  $("queue").innerHTML = list.map((i, k) => `<i class="${i === n ? "me" : i < n ? "ahead" : ""}" style="--n:${k}">${i === n ? "You" : i}</i>`).join("");
}
async function checkLine() {
  const q = await fb.myPlace(slug, me.role === "admin"); if (q.approved || q.declined) { clearInterval(lineTimer); location.hash = ""; return location.reload(); } drawLine(q);
}
async function todo(admin) {
  if (!admin) { $("todo").innerHTML = ""; return; }
  const [team, invites] = await Promise.all([fb.listMembers(slug).catch(() => []), fb.listInvites(slug).catch(() => [])]); if (!prep) prep = await fb.readPrep(slug);
  const L = [["#floor", "Tell us about your floor", "Reps, products and your dialer", !!(prep && (prep.reps || prep.products))], ["#features", "Pick your features", "Games, targets, reports and more", !!Object.keys(config.flags || {}).length], ["#team", "Invite your managers", "They can look around too", team.length + invites.length > 1], ["#account", "Add your logo", "It shows on your browser tabs", !!iconOf(brand)]];
  $("todo").innerHTML = `<h3>While you wait</h3>` + L.map(([h, t, d, ok]) => `<a href="${h}" class="${ok ? "ok" : ""}"><i>${ok ? "✓" : ""}</i><span><b>${t}</b><small>${d}</small></span><em>${ok ? "Change" : "Start"} →</em></a>`).join("");
}
function waitRoom(admin) {
  $("line").hidden = false; $("floorTab").hidden = !admin; $("setupBanner").hidden = true;
  [["tOps", "See what it does"], ["tTv", "See what it does"], ["tDl", "See the apps"]].forEach(([id, t]) => { const e = $(id); e.classList.remove("off"); e.classList.add("locked"); e.querySelector(".go").textContent = "🔒 " + t; });
  if (admin && location.hash === "#floor") fb.readPrep(slug).then(p => { prep = p; fillPrep(); });
  checkLine().catch(() => {}); todo(admin); clearInterval(lineTimer); lineTimer = setInterval(() => { if (!document.hidden) checkLine().catch(() => {}); }, 45000);
}
["tOps", "tTv"].forEach(id => $(id).addEventListener("click", e => {
  if (!waitingRoom) return; e.preventDefault(); const o = id === "tOps";
  film({ title: o ? "Operations" : "Your TV board", text: "Yours opens as soon as you're approved. Here's what it does.", src: o ? "/assets/w/ops.mp4" : "/assets/w/tv.mp4", poster: o ? "/assets/w/ops.jpg" : "/assets/w/tv.jpg" });
}));
document.addEventListener("click", e => { if (e.target.closest("#crmWatch")) film({ title: "Connect your CRM", text: "Yours opens as soon as you're approved.", src: "/assets/w/crm.mp4", poster: "/assets/w/crm.jpg" }); });
addEventListener("hashchange", async () => { if (!waitingRoom || me.role !== "admin") return; const h = location.hash; if (h === "#floor") { if (!prep) prep = await fb.readPrep(slug); fillPrep(); } if (!h || h === "#overview") todo(true); });
function fillPrep() { const f = $("prepForm"); if (f.dataset.on) return; f.dataset.on = "1"; ["reps", "products", "dialer", "notes"].forEach(k => { f[k].value = (prep || {})[k] || ""; }); }
$("prepForm").addEventListener("submit", async e => {
  e.preventDefault(); const f = e.target, b = f.querySelector("[type=submit]"), p = {}; $("prepErr").textContent = ""; ["reps", "products", "dialer", "notes"].forEach(k => { p[k] = f[k].value.trim(); }); b.disabled = true;
  try { await fb.savePrep(slug, p); prep = p; toast("Saved. We'll load it in for you"); location.hash = "overview"; } catch (x) { $("prepErr").textContent = fb.nice(x); } finally { b.disabled = false; }
});

function trialEnd() {
  if (plan && plan.until) return plan.until.toDate();
  if (billing && billing.renews) { const [y, m, d] = billing.renews.split("-").map(Number); return new Date(y, m - 1, d, 23, 59); }
  const created = ws.createdAt && ws.createdAt.seconds ? ws.createdAt.seconds * 1000 : Date.now();
  return new Date(created + (BILL.trialDays || 7) * 86400000);
}
const status = () => (plan && plan.status) || (billing && billing.status) || "trial";
function trialBanner() {
  const s = status(), admin = me.role === "admin";
  let text = "";
  if (s === "trial") {
    const days = Math.ceil((trialEnd() - Date.now()) / 86400000);
    text = days > 0 ? `Your free trial has ${days} day${days === 1 ? "" : "s"} left.` : "Your free trial has ended.";
    if (!admin) text += " Your company's admin can sort out billing.";
  } else if (s === "past_due") text = "Your last payment didn't go through. Update your card to keep things running.";
  else if (s === "canceled") text = "Your Dialboard plan is canceled. Pick it back up any time.";
  $("trialBanner").hidden = !text || ended() || waitingRoom; $("trialText").textContent = text; $("trialBtn").hidden = !admin;
}
function payUrl() {
  const base = httpsOnly((billing && billing.payLink) || BILL.paymentLink);
  if (!base) return "";
  const u = new URL(base); u.searchParams.set("client_reference_id", slug); u.searchParams.set("prefilled_email", fb.currentUser().email);
  return u.toString();
}
function portalUrl() {
  const base = httpsOnly(BILL.portalUrl); if (!base) return "";
  const u = new URL(base); u.searchParams.set("prefilled_email", fb.currentUser().email); return u.toString();
}
function paintBilling() {
  const s = status(), b = billing || {};
  const labels = { trial: "Free trial", active: "Paid", past_due: "Payment due", canceled: "Canceled" };
  $("planStatus").textContent = labels[s]; $("planStatus").className = "pill big s-" + s;
  $("planName").textContent = b.plan || "Dialboard";
  $("planPrice").textContent = b.price || BILL.price || "Pricing set up with you on your demo call";
  const end = trialEnd(), when = end.toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" });
  const month = monthly(); if (!b.price && s !== "active") $("planPrice").textContent = "$399 one time, or $49 a month";
  $("planRenew").textContent = month && s === "active" ? (b.renews ? "Renews " + new Date(b.renews + "T12:00").toLocaleDateString(undefined, { month: "long", day: "numeric" }) : "Monthly plan") : month && s === "past_due" ? "Please fix it by " + when : s === "trial" ? (end > Date.now() ? "Trial ends " + when : "Trial ended " + when) : s === "active" ? "Paid in full. Thank you!" : s === "canceled" ? "No upcoming charges" : "";
  const pay = payUrl(), portal = portalUrl();
  setLink($("payBtn"), pay); $("payBtn").textContent = s === "past_due" ? "Pay now →" : "Buy Dialboard →";
  if (!b.payLink || month) $("payBtn").hidden = true; paintBuy(); paintMonthly();
  $("addHint").innerHTML = month || custom() || !$("buyBox").hidden ? "" : `<b>Optional add-ons:</b> Sideboard is $99 and Companion is $49, one time each, plus tax. <a class="link" href="#downloads">See what they do</a>`;
  setLink($("portalBtn"), portal); $("portalBtn").hidden = !portal;
  if (waitingRoom) { $("planStatus").textContent = "Waiting for approval"; $("planRenew").textContent = `Your ${BILL.trialDays || 7}-day free trial starts when you're approved.`; $("payBtn").hidden = $("buyBox").hidden = $("monBox").hidden = true; $("billNote").textContent = "There's nothing to pay yet."; return; }
  $("billNote").textContent = b.note || (!pay ? "Online payment is being set up. We'll send your first invoice by email." : "");
}
const MON = BILL.monthly || { price: 49, extension: 19, android: 9, links: {} }, KINDS = [["extension", "🧭", "Sideboard", "Scripts, callbacks and macros next to each rep's dialer", 99], ["android", "📱", "Companion", "Run the floor from an Android phone", 49]];
const monthly = () => /\/month$/.test((billing && billing.price) || "") && status() !== "canceled", custom = () => !!(billing && billing.payLink);
const money = c => "$" + (c % 100 ? (c / 100).toFixed(2) : c / 100), dayOf = t => new Date(t).toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" });
const buy = { how: "month", add: new Set() }; let canMonth = null, mine = null, waitPay = 0;
async function plans(act, more, ms = 45000) { return fb.server("plan", Object.assign({ ws: slug, do: act, token: await fb.currentUser().getIdToken() }, more), ms); }
const withMe = url => { const u = new URL(url); u.searchParams.set("client_reference_id", slug); u.searchParams.set("prefilled_email", fb.currentUser().email); return u.toString(); };
function paintBuy() {
  const s = status(), box = $("buyBox"); box.hidden = waitingRoom || !!me.staff || !canBill() || custom() || s === "active" || monthly(); if (box.hidden) return;
  if (canMonth === null) { canMonth = undefined; plans("ready").then(r => !!(r && r.ready), () => false).then(v => { canMonth = v; if (!$("buyBox").hidden) paintBuy(); }); }
  const m = buy.how === "month", a = ["extension", "android"].filter(k => buy.add.has(k)), key = a.length === 2 ? "complete" : a[0] || "plan", total = m ? MON.price + a.reduce((t, k) => t + MON[k], 0) : 399, url = httpsOnly(m ? (canMonth ? (MON.links || {})[key] : "") : BILL.paymentLink), name = { plan: "Dialboard", extension: "Dialboard + Sideboard", android: "Dialboard + Companion", complete: "Dialboard Complete" }[m ? key : "plan"];
  const was = box.dataset.total;
  box.innerHTML = `<div class="ph"><div><h2>Pick your plan</h2><p class="sub">Same Dialboard, same setup, and no charge per rep either way.</p></div></div>
    <div class="hows" role="radiogroup" aria-label="How you'd like to pay">${[["month", "Monthly", "$" + MON.price, "a month", "Setup and support included for as long as you pay. Cancel anytime."], ["once", "Own it", "$399", "one time", "Setup and 2 years of support included. It's yours to keep."]].map(([v, t, p, w, d]) => `<label class="how"><input type="radio" name="how" value="${v}" ${buy.how === v ? "checked" : ""}><span><b>${t}</b><strong>${p} <small>${w}</small></strong><em>${d}</em></span></label>`).join("")}</div>
    ${m ? `<div class="adds2">${KINDS.map(([k, ic, n, d]) => `<label class="flag"><span><b>${ic} ${n} · +$${MON[k]} a month</b><small>${d}</small></span><input type="checkbox" role="switch" value="${k}" ${buy.add.has(k) ? "checked" : ""}></label>`).join("")}</div>` : `<p class="hint" style="margin-top:16px">Want Sideboard ($99) or Companion ($49)? Add them from <a class="link" href="#downloads">Downloads</a> right after you pay for Dialboard.</p>`}
    <div class="sum2"><div><b>${name}</b><span><strong id="buyN">$${total}</strong> ${m ? "a month" : "one time"}, plus tax</span></div>${url ? `<a class="btn b-ink" id="buyGo" href="${esc(withMe(url))}" target="_blank" rel="noopener">${m ? "Start monthly" : "Buy Dialboard"} →</a>` : m && canMonth === undefined ? '<button class="btn b-ink" type="button" disabled>One moment…</button>' : '<a class="btn b-ink" href="#support">Message us to start →</a>'}</div>
    <p class="hint">${m && canMonth === false ? "Tell us you'd like monthly and we'll send your link." : m ? `You pay $${total} plus tax today, then every month until you cancel. You can cancel online any time.` : "You pay once, and there's no monthly bill."} By paying, you agree to our <a class="link" href="/terms" target="_blank">Terms</a>.</p>`;
  box.dataset.total = total; if (was && was !== String(total) && !matchMedia("(prefers-reduced-motion:reduce)").matches) $("buyN").animate([{ scale: 1 }, { scale: 1.14, offset: .4 }, { scale: 1 }], { duration: 420, easing: "cubic-bezier(.3,1.4,.4,1)" });
}
$("buyBox").addEventListener("change", e => { const i = e.target; if (i.name === "how") buy.how = i.value; else if (i.checked) buy.add.add(i.value); else buy.add.delete(i.value); const at = i.name === "how" ? `[name=how][value=${i.value}]` : `[value=${i.value}]`; paintBuy(); const f = $("buyBox").querySelector(at); if (f) f.focus({ preventScroll: true }); });
document.addEventListener("click", e => { const a = e.target.closest('a[href^="https://buy.stripe.com/"]'); if (a && ws) waitPay = Date.now(); });
document.addEventListener("visibilitychange", () => { if (document.hidden || !waitPay || waitPay < 0 || !me || me.role !== "admin") return; const from = waitPay; waitPay = -1; lookForPay(from); });
async function lookForPay(from) {
  const key = a => a && [a.status, [...a.addons].sort()].join(), was = key(plan);
  for (let n = 0; n < 8; n++) {
    const r = await plans("state", { fresh: true }).catch(() => null); if (!r) break;
    const now = (await fb.readAccess(slug).catch(() => ({}))).plan; if (now && key(now) !== was) { toast("Payment received. Thank you!"); return setTimeout(() => location.reload(), 900); }
    await new Promise(ok => setTimeout(ok, 5000));
  }
  waitPay = from;
}
const KN = k => KINDS.find(x => x[0] === k)[2];
async function paintMonthly(r) {
  const box = $("monBox"); box.hidden = waitingRoom || !monthly() || me.role !== "admin"; if (box.hidden) return;
  if (me.staff) { box.innerHTML = '<p class="sub">They pay monthly. Only their own admins can change the plan here. You can see the payments in Stripe.</p>'; return; }
  if (!r && !mine) { box.innerHTML = '<p class="sub">Getting your plan…</p>'; r = await plans("state").catch(() => null); if (!r || !r.plan) { box.innerHTML = '<p class="sub">We can\'t load your plan right now. Refresh in a minute, or <a class="link" href="#support">message us</a>.</p>'; return; } }
  if (r && r.plan) { mine = r.plan; $("planName").textContent = ["Dialboard", "Dialboard + Sideboard", "Dialboard + Companion", "Dialboard Complete"][(mine.addons.includes("extension") ? 1 : 0) + (mine.addons.includes("android") ? 2 : 0)]; $("planPrice").textContent = money(mine.total) + "/month"; if (mine.ends) $("planRenew").textContent = "Ends " + dayOf(mine.ends); else if (mine.status === "active") $("planRenew").textContent = "Renews " + dayOf(mine.renews); }
  const p = mine, late = p.status === "past_due", dropped = k => p.drops[k];
  box.innerHTML = `<div class="ph"><div><h2>Your monthly plan</h2><p class="sub">${p.ends ? `Canceled. Everything stays on until <b>${dayOf(p.ends)}</b>.` : late ? "Your last payment didn't go through. Update your card and we'll try it again." : `${money(p.total)} plus tax, next on <b>${dayOf(p.renews)}</b>.`}</p></div></div>
    ${KINDS.map(([k, ic, n, d]) => { const o = p.offers.find(x => x.kind === k), off = dropped(k), hold = p.holds.includes(k); return `<div class="flag"><span><b>${ic} ${n} · $${MON[k]} a month</b><small>${hold ? "Waiting for your bank payment to clear. It switches on by itself." : off ? "Comes off " + dayOf(off * 1000) : d}</small></span>${hold ? '<em class="pill p-pending">On its way</em>' : o ? `<button class="btn b-ink sm" type="button" data-plan="add" data-k="${k}" ${late || p.ends ? "disabled" : ""}>${off ? "Keep it" : "Add"}</button>` : `<button class="btn b-soft sm" type="button" data-plan="drop" data-k="${k}">Take off</button>`}</div>`; }).join("")}
    <div class="mon-f"><button class="btn ${late ? "b-ink" : "b-soft"}" type="button" data-plan="card">${late ? "Update your card" : "Card and invoices"}</button><a class="btn b-soft" href="#support" data-topic="own">Own it instead</a>${p.ends ? '<button class="btn b-ink" type="button" data-plan="keep">Keep my plan</button>' : '<button class="linkb" type="button" data-plan="cancel">Cancel plan</button>'}</div>`;
}
document.addEventListener("click", e => { if (e.target.closest('[data-topic="own"]')) { const f = $("supForm"); f.topic.value = "Billing"; if (!f.message.value) f.message.value = "We'd like to own Dialboard instead of paying monthly. Please send us the details."; } });
$("monBox").addEventListener("click", async e => {
  const b = e.target.closest("[data-plan]"); if (!b || b.disabled) return; const act = b.dataset.plan, k = b.dataset.k, p = mine;
  const go = async (more, say) => { const r = await plans(act, more); if (!r) throw new Error("We can't reach billing right now. Nothing changed. Try again in a minute."); if (!r.ok) throw Object.assign(new Error(r.error), { card: r.card }); if (say) toast(typeof say === "function" ? say(r) : say); await paintMonthly(r); return r; };
  const fail = x => { throw Object.assign(new Error(x.message), { say: x.message }); };
  if (act === "card") { b.disabled = true; b.textContent = "Opening…"; try { const r = await plans("card"); if (!r || !r.url) throw new Error((r && r.error) || "That page didn't open. Try again in a minute."); location.href = r.url; } catch (x) { toast(x.message, true); paintMonthly({ plan: p }); } return; }
  if (act === "add") {
    const r0 = await plans("state").catch(() => null), o = r0 && r0.plan && r0.plan.offers.find(x => x.kind === k); if (!o) return toast("That price didn't load. Try again in a minute.", true); const at = r0.plan.at, back = !!r0.plan.drops[k];
    return ask({ title: back ? `Keep ${KN(k)}?` : `Add ${KN(k)}?`, icon: KINDS.find(x => x[0] === k)[1], ok: back ? "Keep it" : `Pay ${money(o.today)}`, html: back ? `<p>There's nothing to pay today. Your plan stays at ${money(o.total)} a month plus tax.</p>` : `<div class="quote"><div><span>Today, for the rest of this month</span><b>${money(o.today)}</b></div><div><span>Then every month, from ${dayOf(r0.plan.renews)}</span><b>${money(o.total)}</b></div></div><p class="hint" style="margin-top:10px">Plus tax. We'll charge the card you already pay with.</p>`,
      onOk: () => go({ kind: k, at }, r => r.waiting ? "Your bank payment is on its way" : KN(k) + " is on!").then(async () => { const n = (await fb.readAccess(slug).catch(() => ({}))).plan; if (n) { plan = n; paintDownloads(); paintFlags(); } }).catch(fail) });
  }
  if (act === "drop") return ask({ title: `Take ${KN(k)} off?`, icon: "📉", ok: "Take it off", text: `It stays on until ${dayOf(p.renews)}. After that your plan is ${money(p.total - MON[k] * 100)} a month plus tax.`, onOk: () => go({ kind: k }, "Saved").catch(fail) });
  if (act === "cancel") return ask({ title: "Cancel your plan?", icon: "👋", danger: true, ok: "Cancel plan", cancel: "Never mind", text: `Everything stays on until ${dayOf(p.renews)}, and you won't be charged again. We keep your data for at least 30 days after that.`, onOk: () => go({}, "Your plan is canceled").catch(fail) });
  if (act === "keep") { b.disabled = true; try { await go({}, "Welcome back!"); } catch (x) { toast(x.message, true); b.disabled = false; } }
});
function paintDownloads() {
  const bought = status() === "active" || !!me.staff;
  $("codeBox").hidden = !links.code || waitingRoom || me.role !== "admin" || !(me.staff || (bought && (plan.addons || []).includes("extension"))); $("codeT").textContent = links.code || "";
  [["dlExt", "extension", "$99", "Download for Chrome"], ["dlApk", "android", "$49", "Download for Android"]].forEach(([id, addon, price, label]) => {
    const a = $(id), has = me.staff || (plan && (plan.addons || []).includes(addon)), ok = bought && has;
    const month = monthly(); if (bought) $(addon === "extension" ? "alExt" : "alApk").hidden = has;
    a.textContent = ok ? label : !bought ? "Get Dialboard first" : "Add it for " + (month ? "$" + MON[addon] + " a month" : price); a.href = ok ? "#downloads" : !bought || month ? "#billing" : "#support"; a.removeAttribute("target");
    a.classList.toggle("b-ink", ok); a.classList.toggle("b-soft", !ok); a.dataset.get = ok ? addon : "";
    if (waitingRoom) { a.textContent = "🔒 Opens when you're approved"; a.href = "#overview"; return; }
    const pay = safeUrl((BILL.addonLinks || {})[addon]); if (bought && !has && pay && !month) { const u = new URL(pay); u.searchParams.set("client_reference_id", slug); u.searchParams.set("prefilled_email", fb.currentUser().email); a.href = u; a.target = "_blank"; }
  });
}
const ADDON = {
  extension: { id: "dlExt", title: "Sideboard", text: "The call script, callbacks, trivia and floor chat, right next to each rep's dialer.", src: "/assets/w/sidebar.mp4?v=3", poster: "/assets/w/sidebar.jpg?v=3", portrait: true },
  android: { id: "dlApk", title: "Dialboard Companion", text: "Run the floor from anywhere, with an alert for every sale and request.", src: "/assets/w/android.mp4?v=2", poster: "/assets/android.jpg?v=2" }
};
function showAddon(kind) {
  const x = ADDON[kind], a = $(x.id), own = !!a.dataset.get;
  film({ title: x.title, text: x.text, src: x.src, poster: x.poster, portrait: x.portrait, button: a.textContent, onButton: () => { if (own) get(kind); else if (a.target === "_blank") window.open(a.href, "_blank", "noopener"); else location.href = a.getAttribute("href"); } });
}
async function get(kind) {
  const a = $(ADDON[kind].id); if (a.dataset.busy) return; a.dataset.busy = "1"; toast("Getting your download…");
  try {
    const f = await fb.getFile(kind, slug); let blob, name = f.name;
    if (kind === "android") blob = new Blob([f.bytes], { type: "application/vnd.android.package-archive" });
    else {
      const hosts = $("dialer").value.split(/[\s,]+/).map(h => h.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/[/:?#].*$/, "")).filter(h => /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(h)); try { localStorage.setItem("dialer:" + slug, hosts.join(", ")); } catch (e) {}
      const files = f.files.map(([n, b]) => n !== "config.js" ? [n, b] : [n, new TextEncoder().encode(new TextDecoder().decode(b).replace('code: ""', `code: "${links.code || ""}"`).replace('workspace: ""', `workspace: "${slug}"`).replace("hosts: []", "hosts: " + JSON.stringify(hosts)))]);
      blob = zip(files.map(([n, b]) => ["Dialboard Sideboard/" + n, b])); name = `Dialboard-Sideboard-${slug}.zip`;
    }
    const l = document.createElement("a"); l.href = URL.createObjectURL(blob); l.download = name; document.body.append(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(l.href), 60000); toast(name + " is downloading");
  } catch (x) { toast(x.say || "The download didn't start. Try again in a minute.", true); } finally { delete a.dataset.busy; }
}
Object.entries(ADDON).forEach(([kind, x]) => $(x.id).addEventListener("click", e => { e.preventDefault(); if (e.currentTarget.dataset.get) get(kind); else showAddon(kind); }));
document.addEventListener("click", e => { const b = e.target.closest("[data-film]"); if (b) { e.preventDefault(); showAddon(b.dataset.film); } });
try { $("dialer").value = localStorage.getItem("dialer:" + slug) || ""; } catch (e) {}

$("codeCopy").addEventListener("click", () => copy(links.code, "Setup code"));

function paintContact() {
  const email = CONTACT.email || "hello@getdialboard.com";
  $("cEmail").href = "mailto:" + email + "?subject=" + encodeURIComponent("Dialboard: " + ws.name); $("cEmailT").textContent = email;
  if (CONTACT.phone) { $("cPhone").hidden = false; $("cPhone").href = "tel:" + CONTACT.phone.replace(/[^\d+]/g, ""); $("cPhoneT").textContent = CONTACT.phone; }
  if (httpsOnly(CONTACT.bookCallUrl)) { $("cBook").hidden = false; $("cBook").href = CONTACT.bookCallUrl; }
}
$("supForm").addEventListener("submit", async e => {
  e.preventDefault(); const f = e.target, btn = f.querySelector("[type=submit]"); $("supErr").textContent = "";
  const message = f.message.value.trim();
  if (message.length < 5) return $("supErr").textContent = "Write a little about what you need.";
  btn.disabled = true; btn.textContent = "Sending…";
  try {
    await fb.sendSupport({ company: ws.name, topic: f.topic.value, message, phone: f.phone.value.trim() });
    $("supEmail").textContent = fb.currentUser().email; f.hidden = true; $("supSent").hidden = false; f.message.value = "";
  } catch (x) {
    if (x.code === "no-leads") { location.href = "mailto:" + (CONTACT.email || "hello@getdialboard.com") + "?subject=" + encodeURIComponent("[" + f.topic.value + "] " + ws.name) + "&body=" + encodeURIComponent(message); }
    else $("supErr").textContent = x.code === "send-failed" ? x.message : "That didn't send. Email us at " + (CONTACT.email || "hello@getdialboard.com") + ".";
  } finally { btn.disabled = false; btn.textContent = "Send message"; }
});
$("supAgain").addEventListener("click", () => { $("supSent").hidden = true; $("supForm").hidden = false; });

$("nameForm").addEventListener("submit", async e => {
  e.preventDefault(); const f = e.target, name = f.name.value.trim(), btn = f.querySelector("button"); $("nameErr").textContent = "";
  if (name.length < 2) return $("nameErr").textContent = "Add your name.";
  btn.disabled = true;
  try { await fb.updateMyName(slug, name); paintMe(fb.currentUser()); render(fb.currentUser()); toast("Name saved"); }
  catch (x) { $("nameErr").textContent = fb.nice(x); } finally { btn.disabled = false; }
});
$("pwForm").addEventListener("submit", async e => {
  e.preventDefault(); const f = e.target, btn = f.querySelector("[type=submit]"); $("pwErr").textContent = "";
  if (!f.current.value) return $("pwErr").textContent = "Enter your current password.";
  if (f.next.value.length < 10) return $("pwErr").textContent = "Pick a new password of at least 10 characters.";
  if (f.next.value !== f.again.value) return $("pwErr").textContent = "The new passwords don't match.";
  if (f.next.value === f.current.value) return $("pwErr").textContent = "Pick a password you haven't used here.";
  btn.disabled = true;
  try { await fb.changePassword(f.current.value, f.next.value); f.reset(); toast("Password changed. Other devices are signed out."); }
  catch (x) { $("pwErr").textContent = x.code === "auth/invalid-credential" || x.code === "auth/wrong-password" ? "Your current password isn't right." : fb.nice(x); }
  finally { btn.disabled = false; }
});
$("pwReset").addEventListener("click", async e => {
  e.target.disabled = true;
  try { await fb.resetPassword(fb.currentUser().email); toast("Reset link sent. Check your inbox and spam folder."); } catch (x) { $("pwErr").textContent = fb.nice(x); }
  finally { e.target.disabled = false; }
});
["out", "dOut", "topOut"].forEach(id => $(id).addEventListener("click", () => fb.signOut().then(() => location.replace("/login"))));
$("leave").addEventListener("click", async e => {
  const b = e.target;
  if (b.dataset.sure !== "1") { b.dataset.sure = "1"; b.textContent = "Tap again to leave"; return; }
  try { await fb.leave(slug); location.replace("/login"); } catch (x) { toast(fb.nice(x)); }
});
$("delOpen").addEventListener("click", async e => {
  const b = e.currentTarget, admin = me.role === "admin" && !me.staff; b.disabled = true; let team = [];
  try { if (admin) team = (await fb.listMembers(slug)).filter(m => m.uid !== fb.currentUser().uid && m.status === "active"); } catch (x) { b.disabled = false; return toast(fb.nice(x), true); } b.disabled = false;
  const other = team.filter(m => m.role === "admin"), name = esc(ws.name), its = name + (/s$/i.test(name) ? "'" : "'s"), paying = monthly(), label = m => esc(m.name || m.email), gone = !admin || other.length;
  const all = `<ul class="del-l"><li><b>${its} Dialboard</b>: its team, sales, boards, scripts and settings</li><li><b>Everyone's access</b>. Operations and your page stop right away, and the TVs within 30 days</li>${paying ? "<li><b>Your monthly plan</b>. It's canceled, and you won't be charged again</li>" : ""}<li><b>Your account</b> and sign-in</li></ul>`;
  const mine = `<ul class="del-l"><li><b>Your account</b>: your name, email and sign-in</li><li><b>Your access</b> to ${its} Dialboard</li></ul><p class="sub">${its} Dialboard keeps running, and what you added to it stays with the company.</p>`;
  const done = await ask({
    title: "Delete your account?", icon: "🗑️", danger: true, sticky: true, ok: "Delete it all", cancel: "Cancel",
    text: gone ? "This removes:" : team.length ? "You're the only admin, so pick what happens to " + ws.name + "." : "You're the only admin, so your company's Dialboard is deleted too. This removes:",
    html: (gone ? mine : team.length ? `<div class="del-p"><label><input type="radio" name="how" value="to"><span><b>Give it to someone</b><small>They become the admin${paying ? ", and the monthly plan keeps going" : ""}.</small></span></label><div id="delTo" hidden><select class="inp" name="to" aria-label="New admin">${team.map(m => `<option value="${esc(m.uid)}">${label(m)}</option>`).join("")}</select></div><label><input type="radio" name="how" value="close"><span><b>Delete everything</b><small>For the whole company, ${team.length === 1 ? "including your teammate" : "including your " + team.length + " teammates"}.</small></span></label></div><div id="delWhat"></div>` : all)
      + `<label class="check"><input type="checkbox" name="agree"> <span id="delAgree">${gone ? "I agree to delete my account and my data." : "I agree to delete my account and all of this data."} It can't be undone.</span></label>`
      + (fb.hasPassword() ? '<label class="field">Your password<input class="inp" name="current" type="password" autocomplete="current-password"></label>' : '<p class="sub">Google will ask you to sign in once more.</p>')
      + `<p class="hint">Your sign-in is deleted right away.${gone ? "" : " Company data is deleted within 30 days."} We keep payment records where the law asks us to.</p>`,
    setup: d => d.addEventListener("change", x => { if (x.target.name !== "how") return; const to = x.target.value === "to"; d.querySelector("#delTo").hidden = !to; d.querySelector("#delWhat").innerHTML = to ? mine : all; d.querySelector("#delAgree").textContent = (to ? "I agree to delete my account and my data." : "I agree to delete my account and all of this data.") + " It can't be undone."; d.querySelector("[name=agree]").checked = false; }),
    onOk: async d => {
      const how = (d.querySelector("[name=how]:checked") || {}).value, pass = d.querySelector("[name=current]"); if (!gone && team.length && !how) throw new Error("Pick what happens to your company's Dialboard.");
      if (!d.querySelector("[name=agree]").checked) throw new Error("Tick the box to agree first."); if (pass && !pass.value) throw new Error("Type your password.");
      const plan = !admin ? {} : other.length ? { to: other[0].uid } : how === "to" ? { to: d.querySelector("[name=to]").value } : { close: true, monthly: paying };
      try { await fb.deleteMyAccount(pass ? pass.value : "", me.staff ? "" : slug, plan); }
      catch (x) { throw new Error(/invalid-credential|wrong-password/.test(x.code) ? "That password isn't right." : x.code === "permission-denied" ? "That didn't go through, and your account is still here. Try again, or message us." : fb.nice(x)); }
    }
  });
  if (done) location.replace("/");
});

let MEMBERS = [];
async function loadTeam() {
  try {
    const [members, invites] = await Promise.all([fb.listMembers(slug), fb.listInvites(slug).catch(() => [])]);
    const uid = fb.currentUser().uid;
    members.sort((a, b) => (a.status === "pending" ? -1 : 0) - (b.status === "pending" ? -1 : 0) || (a.role === "admin" ? -1 : 1));
    MEMBERS = members;
    const on = members.filter(m => m.status === "active"), admins = on.filter(m => m.role === "admin");
    const only = m => on.length < 2 ? "The only person here" : m.role === "admin" && admins.length < 2 ? "The only admin" : "";
    const rows = members.map(m => {
      const self = m.uid === uid, name = m.name || m.email.split("@")[0];
      const kind = presetOf(m.perms || {}), noPerms = !Object.values(m.perms || {}).some(Boolean);
      const tags = (m.role === "admin" ? '<span class="pill p-admin">Admin</span>' : m.status === "active" ? `<span class="pill p-invite">${noPerms ? "No permissions yet" : kind === "custom" ? "Custom" : PRESETS[kind].name}</span>` : "") + (m.status === "pending" ? '<span class="pill p-pending">Wants to join</span>' : "");
      const acts = self ? '<span class="hint">You</span>' : m.status === "pending"
        ? `<button class="chip go" data-approve="${esc(m.uid)}">Approve</button><button class="chip warn" data-remove="${esc(m.uid)}">Decline</button>`
        : `${m.role === "admin" ? "" : `<button class="chip" data-perms="${esc(m.uid)}">Permissions</button>`}${m.role === "admin" ? "" : `<button class="chip" data-role="${esc(m.uid)}" data-to="admin">Make admin</button>`}<button class="chip warn" data-off="${esc(m.uid)}" ${only(m) ? `disabled title="${only(m)}"` : ""}>Remove</button>`;
      return `<div class="person"><span class="av" style="background:${m.status === "pending" ? "#fff0c2" : "#dde7ff"}">${esc(name[0].toUpperCase())}</span><div><div class="nm">${esc(name)}${tags}</div><small>${esc(m.email)}${!self && m.status === "active" && only(m) ? ` · ${only(m)}` : ""}</small></div><div class="acts">${acts}</div></div>`;
    });
    invites.forEach(i => rows.push(`<div class="person"><span class="av" style="background:#ececf2">✉️</span><div><div class="nm">${esc(i.email)}<span class="pill p-invite">Invited</span></div><small>Hasn't signed up yet</small></div><div class="acts"><button class="chip warn" data-revoke="${esc(i.email)}">Cancel invite</button></div></div>`));
    $("people").innerHTML = rows.join("");
  } catch (e) { $("teamErr").textContent = fb.nice(e); }
}
function takeOff(m) {
  if (!m) return; const name = m.name || m.email, admin = m.role === "admin";
  return ask({ title: `Remove ${name}?`, icon: "👤", danger: true, ok: "Remove", text: admin ? "" : "They lose access right away. You can invite them again later.",
    html: admin ? '<div class="pickone"><label><input type="radio" name="how" value="role" checked><span><b>Just stop being an admin</b><small>They stay on the team with the permissions you give them.</small></span></label><label><input type="radio" name="how" value="all"><span><b>Take them off the team</b><small>They lose access right away. You can invite them again later.</small></span></label></div>' : "",
    onOk: async d => {
      const role = admin && d.querySelector("[name=how]:checked").value === "role";
      try { if (role) await fb.setMember(slug, m.uid, { role: "member" }); else await fb.removeMember(slug, m.uid); } catch (x) { throw new Error(fb.nice(x)); }
      toast(role ? `${name} isn't an admin any more` : `${name} is off the team`); await loadTeam();
    } });
}
$("people").addEventListener("click", async e => {
  const b = e.target.closest("button"); if (!b) return;
  b.disabled = true;
  try {
    if (b.dataset.perms) { b.disabled = false; return openPerms(b.dataset.perms); }
    if (b.dataset.off) { b.disabled = false; return takeOff(MEMBERS.find(m => m.uid === b.dataset.off)); }
    if (b.dataset.approve) { await fb.setMember(slug, b.dataset.approve, { status: "active", perms: PRESETS.viewer.perms }); toast("Approved as a viewer. Set their permissions next."); }
    else if (b.dataset.role) { await fb.setMember(slug, b.dataset.role, { role: b.dataset.to }); toast(b.dataset.to === "admin" ? "Now an admin" : "Admin removed"); }
    else if (b.dataset.remove) {
      if (b.dataset.sure !== "1") { b.dataset.sure = "1"; b.textContent = "Tap again"; b.disabled = false; setTimeout(() => { if (b.isConnected) { b.dataset.sure = ""; b.textContent = "Remove"; } }, 3500); return; }
      await fb.removeMember(slug, b.dataset.remove); toast("Removed");
    }
    else if (b.dataset.revoke) { await fb.revokeInvite(b.dataset.revoke); toast("Invite cancelled"); }
    await loadTeam();
  } catch (x) { $("teamErr").textContent = fb.nice(x); b.disabled = false; }
});
$("invForm").addEventListener("submit", async e => {
  e.preventDefault(); const f = e.target, email = f.email.value.trim().toLowerCase(); $("teamErr").textContent = "";
  const b = f.querySelector("button"); b.disabled = true;
  const bad = await fb.emailProblem(email); if (bad) { b.disabled = false; return $("teamErr").textContent = bad; }
  try { await fb.invite(slug, email, PRESETS[f.preset.value].perms); f.email.value = ""; const sent = await fb.emailInvite(slug, email); toast(sent ? "Invite emailed. Ask them to check spam if it's not in their inbox." : "Invite saved. Tell them to sign up at getdialboard.com/login"); await loadTeam(); }
  catch (x) { $("teamErr").textContent = x.code === "permission-denied" ? "That email already has an invite to a Dialboard." : fb.nice(x); }
  finally { b.disabled = false; }
});

function openPerms(uid) {
  const m = MEMBERS.find(x => x.uid === uid), d = $("permDlg"), f = $("permForm"); if (!m) return;
  $("permWho").textContent = m.name || m.email; $("permErr").textContent = ""; f.dataset.uid = uid;
  $("permPresets").innerHTML = Object.entries(PRESETS).map(([k, p]) => `<label><input type="radio" name="preset" value="${k}"><span>${esc(p.name)}</span></label>`).join("");
  const groups = [...new Set(PERMS.map(p => p.group))];
  $("permList").innerHTML = groups.map(g => `<fieldset><legend>${esc(g)}</legend>${PERMS.filter(p => p.group === g).map(p => `<label class="check"><input type="checkbox" name="p" value="${p.id}" ${(m.perms || {})[p.id] ? "checked" : ""}> ${esc(p.name)}</label>`).join("")}</fieldset>`).join("");
  markPreset(); d.showModal();
}
const pickedPerms = () => Object.fromEntries([...$("permList").querySelectorAll("input")].map(i => [i.value, i.checked]));
function markPreset() { const k = presetOf(pickedPerms()); $("permPresets").querySelectorAll("input").forEach(i => { i.checked = i.value === k; }); $("permHint").textContent = k === "custom" ? "Custom: exactly what's ticked below." : PRESETS[k].hint + "."; }
$("permForm").addEventListener("change", e => { if (e.target.name === "preset") $("permList").querySelectorAll("input").forEach(i => { i.checked = !!PRESETS[e.target.value].perms[i.value]; }); markPreset(); });
$("permForm").addEventListener("submit", async e => {
  e.preventDefault(); const b = $("permSave"); b.disabled = true;
  try { await fb.setMember(slug, e.target.dataset.uid, { perms: pickedPerms() }); $("permDlg").close(); tellOps(); toast("Permissions saved"); loadTeam(); }
  catch (x) { $("permErr").textContent = fb.nice(x); } finally { b.disabled = false; }
});
$("permCancel").addEventListener("click", () => $("permDlg").close());

function paintFlags() {
  const locks = (plan && plan.locks) || {}, addons = (plan && plan.addons) || [], chosen = Object.assign(defaultFlags(), config.flags), eff = effectiveFlags(config.flags, locks, addons);
  const groups = [...new Set(FLAGS.map(f => f.group))];
  $("flagList").innerHTML = groups.map(g => `<fieldset class="flags"><legend>${esc(g)}</legend>${FLAGS.filter(f => f.group === g).map(f => {
    const locked = typeof locks[f.id] === "boolean", unpaid = f.paid && !addons.includes(f.paid), dead = locked || unpaid;
    const why = locked ? "Set by Dialboard" : unpaid ? (f.paid === "android" ? "Needs Companion" : "Needs Sideboard") : "";
    return `<label class="flag ${dead ? "dead" : ""}"><span><b>${esc(f.name)}</b><small>${esc(f.hint)}${f.needs ? ". Needs " + esc(FLAGS.find(x => x.id === f.needs).name.toLowerCase()) : ""}</small></span>${why ? `<em class="pill p-pending">${why}</em>` : ""}<input type="checkbox" role="switch" value="${f.id}" ${(dead ? eff[f.id] : chosen[f.id]) ? "checked" : ""} ${dead ? "disabled" : ""}></label>`; }).join("")}</fieldset>`).join("");
  $("flagSeats").textContent = plan ? `${plan.seats} ${plan.seats === 1 ? "person" : "people"} can run Operations at the same time. Need more? Message us.` : "";
}
$("flagForm").addEventListener("submit", async e => {
  e.preventDefault(); const b = $("flagSave"); b.disabled = true; $("flagErr").textContent = "";
  const flags = Object.assign(defaultFlags(), config.flags); $("flagList").querySelectorAll("input:not(:disabled)").forEach(i => { flags[i.value] = i.checked; });
  try { await fb.saveFlags(slug, flags); config = { flags }; paintFlags(); tellOps(); toast("Saved. Open Operations pages update by themselves."); }
  catch (x) { $("flagErr").textContent = fb.nice(x); } finally { b.disabled = false; }
});

const tellOps = () => { try { new BroadcastChannel("dialboard:" + slug).postMessage("changed"); } catch (e) {} };
$("flagList").addEventListener("click", e => { const l = e.target.closest(".flag.dead"), f = l && FLAGS.find(x => x.id === l.querySelector("input").value); if (f && f.paid && l.querySelector(".pill")?.textContent.includes("add-on")) { e.preventDefault(); showAddon(f.paid); } });

function paintIcon() { const src = iconOf(brand) || "/favicon.svg"; $("icoBig").src = $("icoTab").src = src; $("icoName").textContent = "Operations · " + ws.name; $("icoDrop").hidden = !iconOf(brand); }
async function setIcon(icon, note) { await fb.saveBrand(slug, icon); brand = icon ? { icon } : null; useIcon(brand); paintIcon(); toast(note); }
$("icoFile").addEventListener("change", async e => {
  const f = e.target.files[0]; e.target.value = ""; $("icoErr").textContent = ""; if (!f) return;
  try { await setIcon(await toIcon(f), "New icon saved"); } catch (x) { $("icoErr").textContent = x.code ? fb.nice(x) : x.message; }
});
$("icoDrop").addEventListener("click", () => setIcon("", "Back to the Dialboard icon").catch(x => { $("icoErr").textContent = fb.nice(x); }));

function paintNotify() { const f = $("notForm"); f.email.checked = (me.notify || {}).email !== false; f.hidden = !!me.staff; }
$("notForm").addEventListener("submit", async e => {
  e.preventDefault(); const n = { email: e.target.email.checked }; $("notErr").textContent = "";
  try { await fb.saveNotify(slug, n); me.notify = n; toast("Saved"); } catch (x) { $("notErr").textContent = fb.nice(x); }
});

let addrTimer = 0;
$("setForm").address.addEventListener("input", e => {
  const f = e.target, t = $("addrT"), v = f.value = f.value.toLowerCase().replace(/[^a-z0-9-]/g, "-").slice(0, 30); clearTimeout(addrTimer); t.style.color = "";
  if (v === shownAs()) return t.textContent = ""; if (!fb.okSlug(v)) { t.style.color = "#d1243b"; return t.textContent = v.length < 3 ? "At least 3 characters." : fb.RESERVED.includes(v) ? "That address is reserved. Try another." : "Use letters, numbers and dashes, not at the start or end."; }
  t.textContent = "Checking…"; addrTimer = setTimeout(async () => { const ok = v === slug || await fb.addressFree(v, slug).catch(() => false); if (f.value !== v) return; t.style.color = ok ? "#2f7d00" : "#d1243b"; t.textContent = ok ? "✓ " + fb.address(v) + " is free" : "Taken. Try another."; }, 350);
});
$("setForm").addEventListener("submit", async e => {
  e.preventDefault(); const f = e.target, b = f.querySelector("button"), name = f.name.value.trim(), to = f.address.value, was = { name: ws.name, at: shownAs() }; $("setErr").textContent = "";
  if (name.length < 2) return $("setErr").textContent = "Add your company name."; if (!fb.okSlug(to)) return $("setErr").textContent = "Pick a valid address."; if (name === was.name && to === was.at) return toast("Nothing to change");
  if (to !== was.at && !await ask({ title: "Change your address?", icon: "🔗", ok: "Change it", text: `Your page moves to ${fb.address(to)}. The old address, your TVs and Sideboard keep working.` })) return;
  b.disabled = true;
  try {
    if (name !== was.name) { await fb.renameCompany(slug, was.name, name); ws.name = name; }
    if (to !== was.at) { await fb.moveAddress(slug, to, ws.moves || 0); ws.address = to; ws.moves = (ws.moves || 0) + 1; history.replaceState(null, "", "/" + to + location.hash); }
    fb.sendSupport({ company: name, topic: "Name change", phone: "", message: [name !== was.name ? `Company name: "${was.name}" is now "${name}".` : "", to !== was.at ? `Address: ${fb.address(was.at)} is now ${fb.address(to)}. The old one still works.` : "", "Nothing to do on your side."].filter(Boolean).join(" ") }).catch(() => {});
    render(fb.currentUser()); toast("Saved");
  } catch (x) { $("setErr").textContent = x.code === "permission-denied" ? "That didn't save. The name or address may have just been taken. Try again, or message us." : fb.nice(x); if (ws.name !== was.name) render(fb.currentUser()); }
  finally { b.disabled = false; }
});

const menuOpen = on => { $("meMenu").hidden = !on; $("meAv").setAttribute("aria-expanded", on); };
$("meAv").addEventListener("click", e => { e.stopPropagation(); menuOpen($("meMenu").hidden); });
document.addEventListener("click", e => { if (!e.target.closest("#meMenu")) menuOpen(false); });
document.addEventListener("keydown", e => { if (e.key === "Escape") menuOpen(false); });
$("mmAcct").addEventListener("click", () => menuOpen(false));

