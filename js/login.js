// Sign-in page: sign in, create an account, confirm the email, then send people to their company's Dialboard.
import * as fb from "./fb.js";
import { QUESTIONS } from "./flags.js";

const $ = id => document.getElementById(id);
const views = ["signin", "signup", "reset", "verify", "setup", "join", "invite", "pending", "questions", "wait"];
let route = null, busy = false;
const params = new URLSearchParams(location.search), next = params.get("next") || "";
// "Claim this page" on an address nobody has yet: remember it until they get to pick their address
const store = { get: k => { try { return sessionStorage.getItem(k) || ""; } catch (e) { return ""; } }, set: (k, v) => { try { sessionStorage.setItem(k, v); } catch (e) {} } };
if (fb.okSlug(params.get("claim") || "")) store.set("claim", params.get("claim"));
const claim = store.get("claim");
if (claim) document.getElementById("claimLead").textContent = `Create your account to claim ${fb.address(claim)}. We'll send a link to confirm your email.`;
document.querySelectorAll("[data-google],[data-google-or]").forEach(e => { e.hidden = !fb.googleOn; });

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
const ssoNext = /^\/sso\?w=[a-z0-9-]+(&to=(sidebar|app))?$/.test(next) ? next : "";   // came here on the way into Operations
function go(slug) { location.href = ssoNext || (next === "/" + slug || next.startsWith("/" + slug + "#") ? next : "/" + slug); }

// ── after sign-in: decide where this person goes ──
async function land() {
  if (!fb.configured) { show("signin"); err("signin", fb.nice({ code: "not-configured" })); return; }
  const u = fb.currentUser(); if (!u) return show(location.hash === "#signup" ? "signup" : "signin");
  if (!u.emailVerified) { $("vEmail").textContent = u.email; return show("verify"); }
  show("wait");
  try { route = await fb.whereTo(); } catch (e) { show("signin"); return err("signin", fb.nice(e)); }
  if (route.kind === "home") return go(route.slug);
  if (fb.isStaff(u)) { location.href = ssoNext || (/^\/admin\?app=[\w%.~-]+#[a-z0-9-]+$/.test(next) ? next : "/admin"); return; }   // Dialboard staff go to the all-companies list
  if (route.kind === "pending") { $("pName").textContent = route.name; return show("pending"); }
  if (route.kind === "invite") { $("iName").textContent = fb.address(route.slug); return show("invite"); }
  if (route.kind === "join") { $("jName").textContent = route.name; return show("join"); }
  const mine = fb.isPersonal(u.email);
  $("sLead").textContent = mine ? "You'll be its admin, and you can invite your team next." : `You're the first one here from ${fb.domainOf(u.email)}. You'll be its admin.`;
  const f = $("v-setup");
  if (!f.company.value && !mine) { const guess = fb.domainOf(u.email).split(".")[0]; f.company.value = guess.charAt(0).toUpperCase() + guess.slice(1); }
  if (claim && !f.slug.value) { f.slug.value = claim; slugEdited = true; }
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

document.querySelectorAll("[data-google]").forEach(b => b.addEventListener("click", () => {
  const v = b.closest(".view").id.slice(2); run(b, async () => { try { await fb.signInGoogle(); await land(); } catch (x) { err(v, fb.nice(x)); } });
}));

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
  if (f.pass.value.length < 10) return err("signup", "Pick a password of at least 10 characters.");
  if (pwScore(f.pass.value) < 2) return err("signup", "Make your password a little stronger: mix in numbers or capitals.");
  if (!f.agree.checked) return err("signup", "Please agree to the Terms of Service and Privacy Policy.");
  run(b, async () => {
    const bad = await fb.emailProblem(f.email.value); if (bad) return err("signup", bad);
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
      slugOk = !taken; t.textContent = taken ? "Taken. Try another." : "✓ " + fb.address(s) + " is yours"; t.style.color = taken ? "#d1243b" : "#2f7d00";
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
        message: "Requested a Dialboard: " + fb.address(slug) + ". Approve it at getdialboard.com/admin", source: "Workspace request" });
      store.set("claim", ""); ask(slug);
    } catch (x) {
      if (x.code === "permission-denied") { err("setup", "Someone just took that address, or your company already has a Dialboard. Refresh and try again."); }
      else err("setup", fb.nice(x));
    }
  });
});

// ── a few questions ──
const Q = { slug: "", i: 0, a: {} };
function ask(slug) { Q.slug = slug; Q.i = 0; Q.a = {}; history.replaceState(null, "", "/login"); drawQ(); show("questions"); }
function drawQ() {
  const q = QUESTIONS[Q.i], have = [].concat(Q.a[q.id] || []);
  $("qText").textContent = q.q; $("qHint").textContent = q.multi ? "Pick as many as you like." : "";
  $("qBar").style.width = (Q.i + 1) / QUESTIONS.length * 100 + "%"; $("qBar").parentElement.setAttribute("aria-valuenow", Q.i + 1); $("qBar").parentElement.setAttribute("aria-valuemax", QUESTIONS.length);
  $("qOpts").replaceChildren(...q.a.map(([v, label]) => {
    const l = document.createElement("label"), i = document.createElement("input"), s = document.createElement("span");
    i.type = q.multi ? "checkbox" : "radio"; i.name = "q"; i.value = v; i.checked = have.includes(v); s.textContent = label; l.append(i, s); return l;
  }));
  $("qBack").hidden = !Q.i; $("qNext").textContent = Q.i === QUESTIONS.length - 1 ? "Finish" : "Next";
}
$("qBack").addEventListener("click", () => { Q.i--; drawQ(); $("qText").focus(); });
$("v-questions").addEventListener("submit", e => {
  e.preventDefault(); const q = QUESTIONS[Q.i], v = [...$("qOpts").querySelectorAll("input:checked")].map(i => i.value);
  if (!v.length) return err("questions", "Pick an answer to continue.");
  Q.a[q.id] = q.multi ? v : v[0]; err("questions", "");
  if (Q.i < QUESTIONS.length - 1) { Q.i++; drawQ(); $("qText").focus(); return; }
  run($("qNext"), async () => { try { await fb.saveAnswers(Q.slug, Q.a); go(Q.slug); } catch (x) { if (x.code === "permission-denied") return go(Q.slug); err("questions", fb.nice(x)); } });   // the answers are a nice-to-have: never trap someone here
});

// ── join / invite / pending ──
$("askJoin").addEventListener("click", e => run(e.target, async () => {
  try { await fb.requestJoin(route.slug); $("pName").textContent = route.name; show("pending"); } catch (x) { err("join", fb.nice(x)); }
}));
$("accept").addEventListener("click", e => run(e.target, async () => {
  try { await fb.acceptInvite(route.slug, route.perms); go(route.slug); } catch (x) { err("invite", fb.nice(x)); }
}));
$("recheck").addEventListener("click", e => run(e.target, land));
