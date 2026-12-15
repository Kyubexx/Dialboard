// A company's Dialboard account page: getdialboard.com/<address>
import * as fb from "./fb.js";
import { FLAGS, PERMS, PRESETS, effectiveFlags, presetOf, defaultFlags } from "./flags.js";

const $ = id => document.getElementById(id);
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const CFG = window.DIALBOARD_CONFIG || {}, BILL = CFG.billing || {}, DL = CFG.downloads || {}, CONTACT = CFG.contact || {};
const params = new URLSearchParams(location.search);
const slug = String(params.get("w") || "").toLowerCase();
let ws = null, me = null, links = {}, billing = null, isStaff = false, config = { flags: {} }, plan = null;

// keep the address bar tidy: /callcenter15 instead of /app.html?w=callcenter15
if (slug && fb.okSlug(slug)) history.replaceState(null, "", "/" + slug + location.hash);

function toast(t) { const el = $("toast"); el.textContent = t; el.classList.add("on"); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove("on"), 2400); }
function deny(title, text, btn, href) {
  $("loading").hidden = true; $("main").hidden = true; $("denied").hidden = false;
  $("dTitle").textContent = title; $("dText").textContent = text; $("dBtn").textContent = btn; $("dBtn").href = href;
}
const safeUrl = u => /^(https:\/\/[^\s"<>]+|\/[^\s"<>]*)$/.test(String(u || "")) ? u : "";
const httpsOnly = u => /^https:\/\/[^\s"<>]+$/.test(String(u || "")) ? u : "";
function setLink(el, url, label) { const ok = safeUrl(url); el.classList.toggle("off", !ok); if (ok) el.href = ok; else el.removeAttribute("href"); if (label && !ok) el.textContent = label; }
async function copy(text, what) {
  try { await navigator.clipboard.writeText(text); toast(what + " copied"); }
  catch (e) { prompt("Copy this " + what.toLowerCase() + ":", text); }
}

let started = false;
fb.onUser(async u => {
  if (started) return; started = true;
  if (!fb.configured) return deny("Sign-in opens soon", "Company accounts aren't switched on yet.", "Back to Dialboard", "/");
  if (!u) {   // an address nobody has taken yet says so, and offers to claim it
    if (fb.okSlug(slug) && await fb.slugTaken(slug).then(t => !t, () => false)) return location.replace("/unclaimed?w=" + encodeURIComponent(slug));
    return location.replace("/login?next=" + encodeURIComponent("/" + slug));
  }
  if (!u.emailVerified) return location.replace("/login");
  $("me").hidden = false; paintMe(u);
  if (!fb.okSlug(slug)) return deny("Page not found", "That Dialboard address doesn't exist.", "Go to my Dialboard", "/login");
  try {
    const r = await fb.loadWorkspace(slug);
    if (!r.access && !r.pending && await fb.slugTaken(slug).then(t => !t, () => false)) return location.replace("/unclaimed?w=" + encodeURIComponent(slug));
    if (!r.access) return r.pending
      ? deny("Waiting for approval", "An admin from your company still needs to approve you.", "Check again", "/login")
      : deny("No access", "This Dialboard belongs to another company, or you haven't been added yet.", "Go to my Dialboard", "/login");
    ws = r.ws; me = r.me; links = r.links || {}; billing = r.billing; isStaff = !!r.staff; config = r.config; plan = r.plan;
    if (!ws.approved && !isStaff) return deny("Request received", "Thanks! We're reviewing your request for " + fb.address(slug) + ". We'll email you as soon as your Dialboard is approved, usually within one business day.", "Message us", "mailto:" + (CONTACT.email || "hello@getdialboard.com") + "?subject=" + encodeURIComponent("My Dialboard request: " + slug));
    render(u);
  } catch (e) { deny("Couldn't load", fb.nice(e), "Try again", location.pathname); }
});
function paintMe(u) {
  $("meName").textContent = $("mmName").textContent = u.displayName || u.email.split("@")[0]; $("meEmail").textContent = $("mmEmail").textContent = u.email;
  $("meAv").textContent = (u.displayName || u.email)[0].toUpperCase();
}

// ── tabs ──
const TABS = ["overview", "team", "features", "billing", "downloads", "support", "account", "settings"];
const ADMIN_TABS = ["team", "features", "settings"];
const canBill = () => me && (me.role === "admin" || !!(me.perms || {}).billing_view);
function showTab() {
  const admin = me && me.role === "admin";
  let t = location.hash.slice(1);
  if (!TABS.includes(t) || (ADMIN_TABS.includes(t) && !admin) || (t === "billing" && !canBill())) t = "overview";
  TABS.forEach(x => { $("t-" + x).hidden = x !== t; });
  document.querySelectorAll("#tabs a").forEach(a => a.classList.toggle("on", a.dataset.tab === t));
  const on = document.querySelector("#tabs a.on"); if (on) on.scrollIntoView({ block: "nearest", inline: "nearest" });
  if (t === "team") loadTeam();
}
addEventListener("hashchange", () => { if (ws) { showTab(); if (scrollY > 260) scrollTo({ top: 200, behavior: "smooth" }); } });

function render(u) {
  document.title = ws.name + " · Dialboard";
  $("crumb").textContent = "/ " + ws.name;
  const h = new Date().getHours(), first = (u.displayName || "").split(" ")[0];
  $("hello").textContent = (h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening") + (first ? ", " + first : "") + ".";
  $("helloSub").textContent = ws.name + " · " + fb.address(slug) + (me.staff ? " · staff view" : "");
  const admin = me.role === "admin";
  document.querySelectorAll("#tabs [data-admin]").forEach(a => a.hidden = a.dataset.tab === "billing" ? !canBill() : !admin);
  $("staffLink").hidden = !isStaff; $("staffLink").href = "/admin#" + slug;

  // overview
  const ops = httpsOnly(links.ops), tv = httpsOnly(links.display), panel = httpsOnly(links.panel);
  setLink($("tOps"), ops && plan && !me.staff ? "/sso?w=" + slug : ""); setLink($("tTv"), tv);
  $("setupBanner").hidden = !!(ops || tv || panel);
  const rows = [["🎛️", "Operations", ops && plan ? location.origin + "/sso?w=" + slug : ""], ["📺", "TV display", tv], ["🧭", "Rep sidebar", panel]].filter(r => r[2]);
  $("linkPanel").hidden = !rows.length;
  $("linkList").innerHTML = rows.map(([ic, n, url]) => `<div class="lk"><b>${ic} ${esc(n)}</b><code>${esc(url)}</code><button class="chip" type="button" data-copyurl="${esc(url)}" data-what="${esc(n)} link">Copy</button><a class="chip go" href="${esc(url)}" target="_blank" rel="noopener">Open</a></div>`).join("");
  trialBanner();

  // billing, downloads, support, account, settings
  paintBilling(); paintDownloads(); paintContact(); if (admin) paintFlags(); paintNotify();
  const pw = fb.hasPassword(); $("pwForm").hidden = !pw; $("delPass").hidden = !pw; $("pwGoogle").hidden = pw;
  $("nameForm").name.value = u.displayName || ""; $("acctEmail").value = u.email;
  $("leaveBox").hidden = admin || !!me.staff;
  $("delSub").textContent = admin && !me.staff ? "Make someone else an admin first (Team tab), or message us. Admins can't delete their account while they're the company's admin." : "Removes your sign-in for good. Your company's Dialboard keeps running.";
  $("delForm").hidden = admin && !me.staff;
  if (admin) { const f = $("setForm"); f.name.value = ws.name; f.ops.value = links.ops || ""; f.display.value = links.display || ""; f.panel.value = links.panel || ""; }
  $("loading").hidden = true; $("main").hidden = false;
  showTab();
}
document.addEventListener("click", e => {
  const c = e.target.closest("[data-copyurl]"); if (c) return copy(c.dataset.copyurl, c.dataset.what);
  const d = e.target.closest("[data-copy]"); if (d) { const url = httpsOnly(links[d.dataset.copy]); if (!url) return toast("We haven't set that up yet"); copy(d.dataset.copy === "ops" ? location.origin + "/sso?w=" + slug : url, d.dataset.copy === "display" ? "TV link" : "Operations link"); }
});

// ── billing ──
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
  $("trialBanner").hidden = !text; $("trialText").textContent = text; $("trialBtn").hidden = !admin;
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
  $("planRenew").textContent = s === "trial" ? (end > Date.now() ? "Trial ends " + when : "Trial ended " + when) : s === "active" ? "Paid in full. Thank you!" : s === "canceled" ? "No upcoming charges" : "";
  const pay = payUrl(), portal = portalUrl();
  setLink($("payBtn"), pay); $("payBtn").textContent = s === "past_due" ? "Pay now →" : "Buy Dialboard →";
  if (s === "active" && !b.payLink) $("payBtn").hidden = true;
  setLink($("portalBtn"), portal); $("portalBtn").hidden = !portal;
  $("billNote").textContent = b.note || (!pay ? "Online payment is being set up. We'll send your first invoice by email." : "");
}
// ── downloads ──
function paintDownloads() {
  [["dlExt", DL.extension], ["dlApk", DL.android]].forEach(([id, url]) => {
    const a = $(id), ok = safeUrl(url);
    const paid = plan && (plan.addons || []).includes(id === "dlExt" ? "extension" : "android");
    if (ok && paid) { a.href = ok; a.setAttribute("download", ""); }
    else { a.href = "#support"; a.removeAttribute("download"); a.textContent = paid ? "Ask us for it" : "Add it to your plan"; a.classList.replace("b-ink", "b-soft"); }
  });
}

// ── support ──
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

// ── account ──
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
  try { await fb.resetPassword(fb.currentUser().email); toast("Reset link sent to " + fb.currentUser().email); } catch (x) { $("pwErr").textContent = fb.nice(x); }
  finally { e.target.disabled = false; }
});
["out", "dOut", "topOut"].forEach(id => $(id).addEventListener("click", () => fb.signOut().then(() => location.replace("/login"))));
$("leave").addEventListener("click", async e => {
  const b = e.target;
  if (b.dataset.sure !== "1") { b.dataset.sure = "1"; b.textContent = "Tap again to leave"; return; }
  try { await fb.leave(slug); location.replace("/login"); } catch (x) { toast(fb.nice(x)); }
});
$("delForm").addEventListener("submit", async e => {
  e.preventDefault(); const f = e.target, b = f.querySelector("button"); $("delErr").textContent = "";
  if (fb.hasPassword() && !f.current.value) return $("delErr").textContent = "Enter your password to confirm.";
  if (b.dataset.sure !== "1") { b.dataset.sure = "1"; b.textContent = "Tap again: this can't be undone"; return; }
  b.disabled = true;
  try { await fb.deleteMyAccount(f.current.value, me.staff ? "" : slug); location.replace("/"); }
  catch (x) { $("delErr").textContent = x.code === "auth/invalid-credential" || x.code === "auth/wrong-password" ? "That password isn't right." : fb.nice(x); b.disabled = false; }
});

// ── team ──
let MEMBERS = [];
async function loadTeam() {
  try {
    const [members, invites] = await Promise.all([fb.listMembers(slug), fb.listInvites(slug).catch(() => [])]);
    const uid = fb.currentUser().uid;
    members.sort((a, b) => (a.status === "pending" ? -1 : 0) - (b.status === "pending" ? -1 : 0) || (a.role === "admin" ? -1 : 1));
    MEMBERS = members;
    const rows = members.map(m => {
      const self = m.uid === uid, name = m.name || m.email.split("@")[0];
      const kind = presetOf(m.perms || {}), noPerms = !Object.values(m.perms || {}).some(Boolean);
      const tags = (m.role === "admin" ? '<span class="pill p-admin">Admin</span>' : m.status === "active" ? `<span class="pill p-invite">${noPerms ? "No permissions yet" : kind === "custom" ? "Custom" : PRESETS[kind].name}</span>` : "") + (m.status === "pending" ? '<span class="pill p-pending">Wants to join</span>' : "");
      const acts = self ? '<span class="hint">You</span>' : m.status === "pending"
        ? `<button class="chip go" data-approve="${esc(m.uid)}">Approve</button><button class="chip warn" data-remove="${esc(m.uid)}">Decline</button>`
        : `${m.role === "admin" ? "" : `<button class="chip" data-perms="${esc(m.uid)}">Permissions</button>`}<button class="chip" data-role="${esc(m.uid)}" data-to="${m.role === "admin" ? "member" : "admin"}">${m.role === "admin" ? "Remove admin" : "Make admin"}</button><button class="chip warn" data-remove="${esc(m.uid)}">Remove</button>`;
      return `<div class="person"><span class="av" style="background:${m.status === "pending" ? "#fff0c2" : "#dde7ff"}">${esc(name[0].toUpperCase())}</span><div><div class="nm">${esc(name)}${tags}</div><small>${esc(m.email)}</small></div><div class="acts">${acts}</div></div>`;
    });
    invites.forEach(i => rows.push(`<div class="person"><span class="av" style="background:#ececf2">✉️</span><div><div class="nm">${esc(i.email)}<span class="pill p-invite">Invited</span></div><small>Hasn't signed up yet</small></div><div class="acts"><button class="chip warn" data-revoke="${esc(i.email)}">Cancel invite</button></div></div>`));
    $("people").innerHTML = rows.join("");
  } catch (e) { $("teamErr").textContent = fb.nice(e); }
}
$("people").addEventListener("click", async e => {
  const b = e.target.closest("button"); if (!b) return;
  b.disabled = true;
  try {
    if (b.dataset.perms) { b.disabled = false; return openPerms(b.dataset.perms); }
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
  try { await fb.invite(slug, email, PRESETS[f.preset.value].perms); f.email.value = ""; toast("Invite saved. Tell them to sign up at getdialboard.com/login"); await loadTeam(); }
  catch (x) { $("teamErr").textContent = x.code === "permission-denied" ? "That email already has an invite to a Dialboard." : fb.nice(x); }
  finally { b.disabled = false; }
});

// ── what one person can do, here and in Operations ──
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
  try { await fb.setMember(slug, e.target.dataset.uid, { perms: pickedPerms() }); $("permDlg").close(); toast("Permissions saved"); loadTeam(); }
  catch (x) { $("permErr").textContent = fb.nice(x); } finally { b.disabled = false; }
});
$("permCancel").addEventListener("click", () => $("permDlg").close());

// ── features: what this workspace has switched on ──
function paintFlags() {
  const locks = (plan && plan.locks) || {}, addons = (plan && plan.addons) || [], chosen = Object.assign(defaultFlags(), config.flags), eff = effectiveFlags(config.flags, locks, addons);
  const groups = [...new Set(FLAGS.map(f => f.group))];
  $("flagList").innerHTML = groups.map(g => `<fieldset class="flags"><legend>${esc(g)}</legend>${FLAGS.filter(f => f.group === g).map(f => {
    const locked = typeof locks[f.id] === "boolean", unpaid = f.paid && !addons.includes(f.paid), dead = locked || unpaid;
    const why = locked ? "Set by Dialboard" : unpaid ? "Paid add-on" : "";
    return `<label class="flag ${dead ? "dead" : ""}"><span><b>${esc(f.name)}</b><small>${esc(f.hint)}${f.needs ? ". Needs " + esc(FLAGS.find(x => x.id === f.needs).name.toLowerCase()) : ""}</small></span>${why ? `<em class="pill p-pending">${why}</em>` : ""}<input type="checkbox" role="switch" value="${f.id}" ${(dead ? eff[f.id] : chosen[f.id]) ? "checked" : ""} ${dead ? "disabled" : ""}></label>`; }).join("")}</fieldset>`).join("");
  $("flagSeats").textContent = plan ? `${plan.seats} ${plan.seats === 1 ? "person" : "people"} can run Operations at the same time. Need more? Message us.` : "";
}
$("flagForm").addEventListener("submit", async e => {
  e.preventDefault(); const b = $("flagSave"); b.disabled = true; $("flagErr").textContent = "";
  const flags = Object.assign(defaultFlags(), config.flags); $("flagList").querySelectorAll("input:not(:disabled)").forEach(i => { flags[i.value] = i.checked; });
  try { await fb.saveFlags(slug, flags); config = { flags }; paintFlags(); toast("Saved. Anyone in Operations picks it up within 5 minutes."); }
  catch (x) { $("flagErr").textContent = fb.nice(x); } finally { b.disabled = false; }
});

// ── how you hear from us ──
function paintNotify() { const n = me.notify || {}, f = $("notForm"); f.email.checked = n.email !== false; f.sms.checked = n.sms === true; f.phone.value = n.phone || ""; $("notForm").hidden = !!me.staff; }
$("notForm").addEventListener("submit", async e => {
  e.preventDefault(); const f = e.target, phone = f.phone.value.trim(); $("notErr").textContent = "";
  if (f.sms.checked && phone.replace(/\D/g, "").length < 10) return $("notErr").textContent = "Add a mobile number for texts.";
  const n = { email: f.email.checked, sms: f.sms.checked, phone: f.sms.checked ? phone : "" };
  try { await fb.saveNotify(slug, n); me.notify = n; toast("Saved"); } catch (x) { $("notErr").textContent = fb.nice(x); }
});

// ── settings ──
$("setForm").addEventListener("submit", async e => {
  e.preventDefault(); const f = e.target, b = f.querySelector("button"); $("setErr").textContent = "";
  const name = f.name.value.trim(), next = { ops: f.ops.value.trim(), display: f.display.value.trim(), panel: f.panel.value.trim() };
  if (name.length < 2) return $("setErr").textContent = "Add your company name.";
  for (const k in next) if (next[k] && !httpsOnly(next[k])) return $("setErr").textContent = "Links must start with https://";
  b.disabled = true;
  try {
    if (name !== ws.name) { await fb.saveName(slug, name); ws.name = name; }
    if (next.ops !== (links.ops || "") || next.display !== (links.display || "") || next.panel !== (links.panel || "")) { await fb.saveLinks(slug, next); links = next; }
    render(fb.currentUser()); toast("Saved");
  } catch (x) { $("setErr").textContent = fb.nice(x); }
  finally { b.disabled = false; }
});

// avatar menu
const menuOpen = on => { $("meMenu").hidden = !on; $("meAv").setAttribute("aria-expanded", on); };
$("meAv").addEventListener("click", e => { e.stopPropagation(); menuOpen($("meMenu").hidden); });
document.addEventListener("click", e => { if (!e.target.closest("#meMenu")) menuOpen(false); });
document.addEventListener("keydown", e => { if (e.key === "Escape") menuOpen(false); });
$("mmAcct").addEventListener("click", () => menuOpen(false));

