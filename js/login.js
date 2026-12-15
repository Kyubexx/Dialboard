// Sign-in page: sign in, create an account, confirm the email, then send people to their company's Dialboard.
import * as fb from "./fb.js";

const $ = id => document.getElementById(id);
const views = ["signin", "signup", "reset", "verify", "setup", "join", "invite", "pending", "personal", "wait"];
let route = null, busy = false;
const next = new URLSearchParams(location.search).get("next") || "";

function show(name) {
  views.forEach(v => $("v-" + v).hidden = v !== name);
  const v = $("v-" + name);
  v.querySelectorAll("[data-err],[data-ok]").forEach(e => e.textContent = "");
  const f = v.querySelector("input:not([type=checkbox])"); if (f && !matchMedia("(hover:none)").matches) setTimeout(() => f.focus(), 50);
}
const err = (v, t) => { $("v-" + v).querySelector("[data-err]").textContent = t; };
const ok = (v, t) => { const o = $("v-" + v).querySelector("[data-ok]"); if (o) o.textContent = t; };
async function run(btn, fn) {
  if (busy) return; busy = true; const label = btn.textContent; btn.disabled = true; btn.textContent = "One moment…";
  try { await fn(); } finally { busy = false; btn.disabled = false; btn.textContent = label; }
}
function go(slug) { location.href = (next && next.startsWith("/" + slug) ? next : "/" + slug); }

// ── after sign-in: decide where this person goes ──
async function land() {
  if (!fb.configured) { show("signin"); err("signin", fb.nice({ code: "not-configured" })); return; }
  const u = fb.currentUser(); if (!u) return show(location.hash === "#signup" ? "signup" : "signin");
  if (!u.emailVerified) { $("vEmail").textContent = u.email; return show("verify"); }
  show("wait");
  try { route = await fb.whereTo(); } catch (e) { show("signin"); return err("signin", fb.nice(e)); }
  if (route.kind === "home") return go(route.slug);
  if (fb.isStaff(u)) { location.href = next || "/admin"; return; }   // Dialboard staff go to the all-companies list
  if (route.kind === "pending") { $("pName").textContent = route.name; return show("pending"); }
  if (route.kind === "invite") { $("iName").textContent = "getdialboard.com/" + route.slug; return show("invite"); }
  if (route.kind === "join") { $("jName").textContent = route.name; return show("join"); }
  if (route.kind === "personal") return show("personal");
  $("sDomain").textContent = fb.domainOf(u.email);
  const f = $("v-setup");
  if (!f.company.value) { const guess = fb.domainOf(u.email).split(".")[0]; f.company.value = guess.charAt(0).toUpperCase() + guess.slice(1); }
  if (!f.slug.value) f.slug.value = fb.toSlug(f.company.value); checkSlug();
  show("setup");
}

let started = false;
fb.onUser(() => { if (!started) { started = true; land(); } });
// an old error disappears as soon as you start fixing it
document.addEventListener("input", e => { const v = e.target.closest(".view"); if (v) v.querySelectorAll("[data-err]").forEach(x => x.textContent = ""); });
// links like /login#signup open the right form
addEventListener("hashchange", () => { const h = location.hash.slice(1); if (!fb.currentUser() && ["signin", "signup", "reset"].includes(h)) show(h); });

// links between views
document.addEventListener("click", e => {
  const g = e.target.closest("[data-go]"); if (g) { e.preventDefault(); show(g.dataset.go); history.replaceState(null, "", "#" + g.dataset.go); return; }
  const o = e.target.closest("[data-signout]"); if (o) { e.preventDefault(); fb.signOut().then(() => show("signin")); return; }
  const p = e.target.closest("[data-peek]"); if (p) { const i = p.parentElement.querySelector("input"); i.type = i.type === "password" ? "text" : "password"; p.textContent = i.type === "password" ? "Show" : "Hide"; }
});

// ── sign in ──
$("v-signin").addEventListener("submit", e => {
  e.preventDefault(); const f = e.target, b = f.querySelector("[type=submit]");
  if (!f.email.value.trim() || !f.pass.value) return err("signin", "Enter your email and password.");
  run(b, async () => {
    try { await fb.signIn(f.email.value, f.pass.value, f.remember.checked); f.pass.value = ""; await land(); }
    catch (x) { err("signin", fb.nice(x)); }
  });
});

// ── create account ──
const pwScore = p => { let s = 0; if (p.length >= 10) s++; if (p.length >= 14) s++; if (/[a-z]/.test(p) && /[A-Z]/.test(p)) s++; if (/\d/.test(p)) s++; if (/[^A-Za-z0-9]/.test(p)) s++; return p.length < 10 ? Math.min(s, 1) : s; };
$("v-signup").pass.addEventListener("input", e => {
  const s = pwScore(e.target.value), m = $("meter");
  m.style.width = (e.target.value ? 12 + s * 22 : 0) + "%";
  m.style.background = ["#e5484d", "#ff7a1a", "#ffd23f", "#8ac400", "#2f9e44", "#2f9e44"][s];
  $("meterT").textContent = e.target.value.length < 10 ? "At least 10 characters." : ["Weak", "Weak", "Okay", "Good", "Strong", "Very strong"][s];
});
$("v-signup").addEventListener("submit", e => {
  e.preventDefault(); const f = e.target, b = f.querySelector("[type=submit]");
  if (f.name.value.trim().length < 2) return err("signup", "Add your name.");
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(f.email.value.trim())) return err("signup", "That email doesn't look right.");
  if (!fb.isWorkEmail(f.email.value)) return err("signup", "Use your company email, not a personal one like Gmail or Outlook.");
  if (f.pass.value.length < 10) return err("signup", "Pick a password of at least 10 characters.");
  if (pwScore(f.pass.value) < 2) return err("signup", "Make your password a little stronger: mix in numbers or capitals.");
  if (!f.agree.checked) return err("signup", "Please agree to the Terms of Service and Privacy Policy.");
  run(b, async () => {
    try { const u = await fb.signUp(f.name.value, f.email.value, f.pass.value); f.pass.value = ""; $("vEmail").textContent = u.email; show("verify"); }
    catch (x) { err("signup", fb.nice(x)); }
  });
});

// ── forgot password ──
$("v-reset").addEventListener("submit", e => {
  e.preventDefault(); const f = e.target, b = f.querySelector("[type=submit]");
  if (!f.email.value.trim()) return err("reset", "Enter your email.");
  run(b, async () => {
    try { await fb.resetPassword(f.email.value); } catch (x) { if (x.code === "auth/too-many-requests" || x.code === "auth/network-request-failed") return err("reset", fb.nice(x)); }
    // same message either way, so nobody can use this to find out who has an account
    ok("reset", "If there's an account for that email, a reset link is on its way.");
  });
});

// ── confirm email ──
$("verified").addEventListener("click", e => run(e.target, async () => {
  try { const u = await fb.refreshUser(); if (!u.emailVerified) return err("verify", "We don't see the confirmation yet. Click the link in the email, then try again."); await land(); }
  catch (x) { err("verify", fb.nice(x)); }
}));
let lastSend = Date.now();
$("resend").addEventListener("click", e => {
  const wait = 60 - Math.floor((Date.now() - lastSend) / 1000);
  if (wait > 0) return err("verify", "You can send another link in " + wait + " seconds.");
  run(e.target, async () => {
    try { await fb.resendVerification(); lastSend = Date.now(); ok("verify", "Sent. Check your inbox."); } catch (x) { err("verify", fb.nice(x)); }
  });
});
$("diffEmail").addEventListener("click", e => { e.preventDefault(); fb.signOut().then(() => show("signup")); });
// coming back to this tab after clicking the email link
document.addEventListener("visibilitychange", async () => {
  if (document.visibilityState !== "visible" || $("v-verify").hidden || !fb.currentUser()) return;
  try { const u = await fb.refreshUser(); if (u.emailVerified) land(); } catch (e) {}
});

// ── set up a workspace ──
let slugTimer = 0, slugOk = false, slugEdited = false;
function checkSlug() {
  const f = $("v-setup"), s = f.slug.value, t = $("slugT");
  slugOk = false; clearTimeout(slugTimer);
  if (!s) { t.textContent = "Lowercase letters, numbers and dashes."; t.style.color = ""; return; }
  if (!fb.okSlug(s)) { t.textContent = s.length < 3 ? "At least 3 characters." : fb.RESERVED.includes(s) ? "That address is reserved. Try another." : "Use lowercase letters, numbers and dashes (not at the start or end)."; t.style.color = "#d1243b"; return; }
  t.textContent = "Checking…"; t.style.color = "";
  slugTimer = setTimeout(async () => {
    try {
      const taken = await fb.slugTaken(s);
      if (f.slug.value !== s) return;
      slugOk = !taken; t.textContent = taken ? "Taken. Try another." : "✓ getdialboard.com/" + s + " is yours"; t.style.color = taken ? "#d1243b" : "#2f7d00";
    } catch (e) { t.textContent = "Couldn't check that address."; }
  }, 350);
}
$("v-setup").company.addEventListener("input", e => { if (!slugEdited) { $("v-setup").slug.value = fb.toSlug(e.target.value); checkSlug(); } });
$("v-setup").slug.addEventListener("input", e => { slugEdited = true; const c = e.target.selectionStart; e.target.value = e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-").slice(0, 30); e.target.setSelectionRange(c, c); checkSlug(); });
$("v-setup").addEventListener("submit", e => {
  e.preventDefault(); const f = e.target, b = f.querySelector("[type=submit]"), u = fb.currentUser();
  const name = f.company.value.trim(), slug = f.slug.value;
  if (name.length < 2) return err("setup", "Add your company name.");
  if (!fb.okSlug(slug)) return err("setup", "Pick a valid address.");
  if (!slugOk) return err("setup", "That address isn't available. Try another.");
  run(b, async () => {
    try {
      await fb.createWorkspace({ name, slug, size: f.size.value });
      await fb.tellLeads({ name: u.displayName || u.email, company: name, email: u.email, phone: f.phone.value, size: f.size.value,
        message: "Requested a Dialboard: getdialboard.com/" + slug + ". Approve it at getdialboard.com/admin", source: "Workspace request" });
      go(slug);
    } catch (x) {
      if (x.code === "permission-denied") { err("setup", "Someone just took that address, or your company already has a Dialboard. Refresh and try again."); }
      else err("setup", fb.nice(x));
    }
  });
});

// ── join / invite / pending ──
$("askJoin").addEventListener("click", e => run(e.target, async () => {
  try { await fb.requestJoin(route.slug); $("pName").textContent = route.name; show("pending"); } catch (x) { err("join", fb.nice(x)); }
}));
$("accept").addEventListener("click", e => run(e.target, async () => {
  try { await fb.acceptInvite(route.slug); go(route.slug); } catch (x) { err("invite", fb.nice(x)); }
}));
$("recheck").addEventListener("click", e => run(e.target, land));
