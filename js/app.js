// A company's Dialboard account page: getdialboard.com/<address>
import * as fb from "./fb.js";

const $ = id => document.getElementById(id);
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const CFG = window.DIALBOARD_CONFIG || {}, BILL = CFG.billing || {}, DL = CFG.downloads || {}, CONTACT = CFG.contact || {};
const params = new URLSearchParams(location.search);
const staffView = params.has("admin");
const slug = String(params.get("w") || "").toLowerCase();
let ws = null, me = null, links = {}, billing = null, isStaff = false;

// keep the address bar tidy: /callcenter15 instead of /app.html?w=callcenter15
if (slug && fb.okSlug(slug)) history.replaceState(null, "", "/" + slug + location.hash);
else if (staffView) history.replaceState(null, "", "/admin");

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
  if (!u) return location.replace("/login?next=" + encodeURIComponent(staffView ? "/admin" : "/" + slug));
  if (!u.emailVerified) return location.replace("/login");
  $("me").hidden = false; paintMe(u);
  if (staffView) { $("mmAcct").hidden = true; return staffList(u); }
  if (!fb.okSlug(slug)) return deny("Page not found", "That Dialboard address doesn't exist.", "Go to my Dialboard", "/login");
  try {
    const r = await fb.loadWorkspace(slug);
    if (!r.access) return r.pending
      ? deny("Waiting for approval", "An admin from your company still needs to approve you.", "Check again", "/login")
      : deny("No access", "This Dialboard belongs to another company, or you haven't been added yet.", "Go to my Dialboard", "/login");
    ws = r.ws; me = r.me; links = r.links || {}; billing = r.billing; isStaff = !!r.staff;
    if (!ws.approved && !isStaff) return deny("Request received", "Thanks! We're reviewing your request for getdialboard.com/" + slug + ". We'll email you as soon as your Dialboard is approved, usually within one business day.", "Message us", "mailto:" + (CONTACT.email || "hello@getdialboard.com") + "?subject=" + encodeURIComponent("My Dialboard request: " + slug));
    render(u);
  } catch (e) { deny("Couldn't load", fb.nice(e), "Try again", location.pathname); }
});
function paintMe(u) {
  $("meName").textContent = $("mmName").textContent = u.displayName || u.email.split("@")[0]; $("meEmail").textContent = $("mmEmail").textContent = u.email;
  $("meAv").textContent = (u.displayName || u.email)[0].toUpperCase();
}

// ── tabs ──
const TABS = ["overview", "team", "billing", "downloads", "support", "account", "settings"];
const ADMIN_TABS = ["team", "billing", "settings"];
function showTab() {
  const admin = me && me.role === "admin";
  let t = location.hash.slice(1);
  if (!TABS.includes(t) || (ADMIN_TABS.includes(t) && !admin)) t = "overview";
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
  $("helloSub").textContent = ws.name + " · getdialboard.com/" + slug + (me.staff ? " · staff view" : "");
  const admin = me.role === "admin";
  document.querySelectorAll("#tabs [data-admin]").forEach(a => a.hidden = !admin);

  // overview
  const ops = httpsOnly(links.ops), tv = httpsOnly(links.display), panel = httpsOnly(links.panel);
  setLink($("tOps"), ops); setLink($("tTv"), tv);
  $("setupBanner").hidden = !!(ops || tv || panel);
  const rows = [["🎛️", "Operations", ops], ["📺", "TV display", tv], ["🧭", "Rep sidebar", panel]].filter(r => r[2]);
  $("linkPanel").hidden = !rows.length;
  $("linkList").innerHTML = rows.map(([ic, n, url]) => `<div class="lk"><b>${ic} ${esc(n)}</b><code>${esc(url)}</code><button class="chip" type="button" data-copyurl="${esc(url)}" data-what="${esc(n)} link">Copy</button><a class="chip go" href="${esc(url)}" target="_blank" rel="noopener">Open</a></div>`).join("");
  trialBanner();

  // billing, downloads, support, account, settings
  paintBilling(); paintDownloads(); paintContact();
  $("nameForm").name.value = u.displayName || ""; $("acctEmail").value = u.email;
  $("leaveBox").hidden = admin || !!me.staff;
  $("delSub").textContent = admin && !me.staff ? "Make someone else an admin first (Team tab), or message us. Admins can't delete their account while they're the company's admin." : "Removes your sign-in for good. Your company's Dialboard keeps running.";
  $("delForm").hidden = admin && !me.staff;
  if (admin) { const f = $("setForm"); f.name.value = ws.name; f.ops.value = links.ops || ""; f.display.value = links.display || ""; f.panel.value = links.panel || ""; }
  $("staffBill").hidden = !isStaff;
  if (isStaff) { const f = $("billForm"), b = billing || {}; f.status.value = b.status || "trial"; f.plan.value = b.plan || ""; f.price.value = b.price || ""; f.renews.value = b.renews || ""; f.payLink.value = b.payLink || ""; f.note.value = b.note || ""; }

  $("loading").hidden = true; $("main").hidden = false;
  showTab();
}
document.addEventListener("click", e => {
  const c = e.target.closest("[data-copyurl]"); if (c) return copy(c.dataset.copyurl, c.dataset.what);
  const d = e.target.closest("[data-copy]"); if (d) { const url = httpsOnly(links[d.dataset.copy]); if (!url) return toast("We haven't set that up yet"); copy(url, d.dataset.copy === "display" ? "TV link" : "Operations link"); }
});

// ── billing ──
function trialEnd() {
  if (billing && billing.renews) { const [y, m, d] = billing.renews.split("-").map(Number); return new Date(y, m - 1, d, 23, 59); }
  const created = ws.createdAt && ws.createdAt.seconds ? ws.createdAt.seconds * 1000 : Date.now();
  return new Date(created + (BILL.trialDays || 7) * 86400000);
}
const status = () => (billing && billing.status) || "trial";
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
$("billForm").addEventListener("submit", async e => {
  e.preventDefault(); const f = e.target, btn = f.querySelector("button"); $("billErr").textContent = "";
  const data = { status: f.status.value, plan: f.plan.value.trim(), price: f.price.value.trim(), renews: f.renews.value, payLink: f.payLink.value.trim(), note: f.note.value.trim() };
  if (data.payLink && !httpsOnly(data.payLink)) return $("billErr").textContent = "The payment link must start with https://";
  btn.disabled = true;
  try { await fb.saveBilling(slug, data); billing = data; paintBilling(); trialBanner(); toast("Plan saved"); }
  catch (x) { $("billErr").textContent = fb.nice(x); } finally { btn.disabled = false; }
});

// ── downloads ──
function paintDownloads() {
  [["dlExt", DL.extension], ["dlApk", DL.android]].forEach(([id, url]) => {
    const a = $(id), ok = safeUrl(url);
    if (ok) { a.href = ok; a.setAttribute("download", ""); }
    else { a.href = "#support"; a.removeAttribute("download"); a.textContent = "Ask us for it"; a.classList.replace("b-ink", "b-soft"); }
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
  if (!f.current.value) return $("delErr").textContent = "Enter your password to confirm.";
  if (b.dataset.sure !== "1") { b.dataset.sure = "1"; b.textContent = "Tap again: this can't be undone"; return; }
  b.disabled = true;
  try { await fb.deleteMyAccount(f.current.value, me.staff ? "" : slug); location.replace("/"); }
  catch (x) { $("delErr").textContent = x.code === "auth/invalid-credential" || x.code === "auth/wrong-password" ? "That password isn't right." : fb.nice(x); b.disabled = false; }
});

// ── team ──
async function loadTeam() {
  try {
    const [members, invites] = await Promise.all([fb.listMembers(slug), fb.listInvites(slug).catch(() => [])]);
    const uid = fb.currentUser().uid;
    members.sort((a, b) => (a.status === "pending" ? -1 : 0) - (b.status === "pending" ? -1 : 0) || (a.role === "admin" ? -1 : 1));
    const rows = members.map(m => {
      const self = m.uid === uid, name = m.name || m.email.split("@")[0];
      const tags = (m.role === "admin" ? '<span class="pill p-admin">Admin</span>' : "") + (m.status === "pending" ? '<span class="pill p-pending">Wants to join</span>' : "");
      const acts = self ? '<span class="hint">You</span>' : m.status === "pending"
        ? `<button class="chip go" data-approve="${esc(m.uid)}">Approve</button><button class="chip warn" data-remove="${esc(m.uid)}">Decline</button>`
        : `<button class="chip" data-role="${esc(m.uid)}" data-to="${m.role === "admin" ? "member" : "admin"}">${m.role === "admin" ? "Remove admin" : "Make admin"}</button><button class="chip warn" data-remove="${esc(m.uid)}">Remove</button>`;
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
    if (b.dataset.approve) { await fb.setMember(slug, b.dataset.approve, { status: "active" }); toast("Approved"); }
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
  if (!fb.isWorkEmail(email)) return $("teamErr").textContent = "Enter a work email (not Gmail, Outlook and so on).";
  const b = f.querySelector("button"); b.disabled = true;
  try { await fb.invite(slug, email); f.email.value = ""; toast("Invite saved. Tell them to sign up at getdialboard.com/login"); await loadTeam(); }
  catch (x) { $("teamErr").textContent = x.code === "permission-denied" ? "That email already has an invite to a Dialboard." : fb.nice(x); }
  finally { b.disabled = false; }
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

// ── staff: every workspace ──
async function staffList(u) {
  if (!fb.isStaff(u)) return deny("Page not found", "That Dialboard address doesn't exist.", "Go to my Dialboard", "/login");
  try {
    const list = await fb.allWorkspaces();
    list.sort((a, b) => ((b.createdAt && b.createdAt.seconds) || 0) - ((a.createdAt && a.createdAt.seconds) || 0));
    $("wsRows").innerHTML = list.map(w => {
      const n = ["ops", "display", "panel"].filter(k => w.links && w.links[k]).length;
      const st = !w.approved ? `⏳ Awaiting approval <button class="chip go" type="button" data-approvews="${esc(w.slug)}">Approve</button>` : n === 3 ? "✅ Ready" : n ? "Links: " + n + " of 3" : "⚠️ Needs links";
      return `<tr><td><b>${esc(w.name)}</b></td><td><a class="link" href="/${esc(w.slug)}">/${esc(w.slug)}</a></td><td>${esc(w.domain)}</td><td>${w.createdAt ? new Date(w.createdAt.seconds * 1000).toLocaleDateString() : ""}</td><td>${st}</td></tr>`;
    }).join("") || '<tr><td colspan="5" class="hint">No workspaces yet.</td></tr>';
    $("loading").hidden = true; $("staff").hidden = false; document.title = "All workspaces · Dialboard";
  } catch (e) { deny("Couldn't load", fb.nice(e), "Try again", "/admin"); }
}

// avatar menu
const menuOpen = on => { $("meMenu").hidden = !on; $("meAv").setAttribute("aria-expanded", on); };
$("meAv").addEventListener("click", e => { e.stopPropagation(); menuOpen($("meMenu").hidden); });
document.addEventListener("click", e => { if (!e.target.closest("#meMenu")) menuOpen(false); });
document.addEventListener("keydown", e => { if (e.key === "Escape") menuOpen(false); });
$("mmAcct").addEventListener("click", () => menuOpen(false));

// staff: approve a company's request
$("wsRows").addEventListener("click", async e => {
  const b = e.target.closest("[data-approvews]"); if (!b) return;
  b.disabled = true;
  try { await fb.approveWorkspace(b.dataset.approvews); toast("Approved. Email them that it's ready."); await staffList(fb.currentUser()); }
  catch (x) { toast(fb.nice(x)); b.disabled = false; }
});
