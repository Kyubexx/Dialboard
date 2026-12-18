import * as fb from "./fb.js";
import { QUESTIONS, FLAGS, flagsFromAnswers } from "./flags.js";
import { ask as popup } from "./ui.js";

const $ = id => document.getElementById(id);
const views = ["signin", "signup", "reset", "verify", "setup", "join", "invite", "pending", "questions", "review", "wait", "code", "later", "closed"];
let route = null, busy = false;
const params = new URLSearchParams(location.search), next = params.get("next") || "";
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
const ssoNext = /^\/(sso|operations)\?w=[a-z0-9-]*(&to=(sidebar|app))?$/.test(next) || next === "/status" ? next : "";
function go(slug) { location.href = ssoNext || (next === "/" + slug || next.startsWith("/" + slug + "#") ? next : "/" + slug); }

async function land() {
  if (!fb.configured) { show("signin"); err("signin", fb.nice({ code: "not-configured" })); return; }
  const u = fb.currentUser(); if (!u) return show(location.hash === "#signup" ? "signup" : "signin");
  if (!u.emailVerified) {
    show("wait"); $("vEmail").textContent = u.email; const w = await Promise.race([fb.later().catch(() => ({})), new Promise(r => setTimeout(r, 6000, {}))]);
    return w.waiting ? showLater(u, w) : show("verify");
  }
  show("wait");
  try { if (await fb.needsCode()) return askCode(u); } catch (e) { show("signin"); return err("signin", fb.nice(e)); }
  try { route = await fb.whereTo(); } catch (e) { show("signin"); return err("signin", fb.nice(e)); }
  if (route.kind === "home") return go(route.slug);
  if (fb.isStaff(u)) { location.href = ssoNext || (/^\/admin\?app=[\w%.~-]+#[a-z0-9-]+$/.test(next) ? next : "/admin"); return; }
  if (route.kind === "closed") { $("xName").textContent = route.name; return show("closed"); }
  if (route.kind === "pending") { $("pName").textContent = route.name; return show("pending"); }
  if (route.kind === "invite") { $("iName").textContent = fb.address(route.slug); return show("invite"); }
  if (route.kind === "join") { $("jName").textContent = route.name; return show("join"); }
  const mine = fb.isPersonal(u.email);
  $("sLead").textContent = mine ? "You'll be its admin, and you can invite your team next." : `You're the first one here from ${fb.domainOf(u.email)}. You'll be its admin.`;
  const f = $("v-setup");
  if (!f.company.value) try { f.company.value = localStorage.getItem("laterCompany") || ""; } catch (e) {}
  if (!f.company.value && !mine) { const guess = fb.domainOf(u.email).split(".")[0]; f.company.value = guess.charAt(0).toUpperCase() + guess.slice(1); }
  if (claim && !f.slug.value) { f.slug.value = claim; slugEdited = true; }
  if (!f.slug.value) f.slug.value = fb.toSlug(f.company.value); checkSlug();
  show("setup");
}

function showLater(u, w) { const f = $("v-later"); $("lEmail").textContent = u.email; if (w && w.company && !f.company.value) f.company.value = w.company; if (w && w.size) f.size.value = w.size; show("later"); }
$("v-later").addEventListener("submit", e => {
  e.preventDefault(); const f = e.target, c = f.company.value.trim(); if (c.length < 2) return err("later", "Add your company name.");
  run(f.querySelector("[type=submit]"), async () => { try { const r = await fb.later({ company: c, size: f.size.value }); keepCompany(c); if (!r.waiting) return land(); ok("later", "Saved. We'll have it ready when you confirm."); } catch (x) { err("later", fb.nice(x)); } });
});
$("laterCheck").addEventListener("click", async e => { e.preventDefault(); try { const u = await fb.refreshUser(); if (u.emailVerified) return land(); const w = await fb.later(); if (!w.waiting) return land(); err("later", "Your link hasn't gone out yet. It's on its way."); } catch (x) { err("later", fb.nice(x)); } });
const keepCompany = c => { try { localStorage.setItem("laterCompany", c); } catch (e) {} };

let codeAt = 0;
async function askCode(u) {
  $("cEmail").textContent = u.email; $("v-code").code.value = ""; show("code");
  try { const r = await fb.sendCode("in"); if (r.done) return land(); codeAt = Date.now(); $("cEmail").textContent = r.to; ok("code", "Code sent."); } catch (x) { err("code", fb.nice(x)); }
}
$("v-code").addEventListener("submit", e => {
  e.preventDefault(); const f = e.target, c = f.code.value.replace(/\D/g, ""); if (c.length !== 6) return err("code", "Type the 6 numbers from the email."); ok("code", "");
  run(f.querySelector("[type=submit]"), async () => { try { await fb.checkCode("in", c); await land(); } catch (x) { err("code", fb.nice(x)); f.code.select(); } });
});
$("codeAgain").addEventListener("click", e => {
  const wait = 60 - Math.floor((Date.now() - codeAt) / 1000); if (wait > 0) return err("code", "You can send another code in " + wait + " seconds."); err("code", "");
  run(e.target, async () => { try { await fb.sendCode("in"); codeAt = Date.now(); ok("code", "Sent. Use the newest one."); } catch (x) { err("code", fb.nice(x)); } });
});

let started = false;
fb.onUser(() => { if (!started) { started = true; land(); } });
document.addEventListener("input", e => { const v = e.target.closest(".view"); if (v) v.querySelectorAll("[data-err]").forEach(x => x.textContent = ""); });
addEventListener("hashchange", () => { const h = location.hash.slice(1); if (!fb.currentUser() && ["signin", "signup", "reset"].includes(h)) show(h); });

document.addEventListener("click", e => {
  const g = e.target.closest("[data-go]"); if (g) { e.preventDefault(); show(g.dataset.go); history.replaceState(null, "", "#" + g.dataset.go); return; }
  const o = e.target.closest("[data-signout]"); if (o) { e.preventDefault(); fb.signOut().then(() => show("signin")); return; }
  const p = e.target.closest("[data-peek]"); if (p) { const i = p.parentElement.querySelector("input"); i.type = i.type === "password" ? "text" : "password"; p.textContent = i.type === "password" ? "Show" : "Hide"; }
});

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
    try { const u = await fb.signUp(f.name.value, f.email.value, f.pass.value); f.pass.value = ""; $("vEmail").textContent = u.email; if (u.later) showLater(u); else show("verify"); }
    catch (x) { err("signup", fb.nice(x)); }
  });
});

$("v-reset").addEventListener("submit", e => {
  e.preventDefault(); const f = e.target, b = f.querySelector("[type=submit]");
  if (!f.email.value.trim()) return err("reset", "Enter your email.");
  run(b, async () => {
    try { await fb.resetPassword(f.email.value); } catch (x) { if (x.code === "auth/too-many-requests" || x.code === "auth/network-request-failed") return err("reset", fb.nice(x)); }
    ok("reset", "If there's an account for that email, a reset link is on its way."); $("resetSpam").hidden = false;
  });
});

$("verified").addEventListener("click", e => run(e.target, async () => {
  try { const u = await fb.refreshUser(); if (!u.emailVerified) return err("verify", "We don't see the confirmation yet. Click the link in the email, then try again."); await land(); }
  catch (x) { err("verify", fb.nice(x)); }
}));
let lastSend = Date.now();
$("resend").addEventListener("click", e => {
  const wait = 60 - Math.floor((Date.now() - lastSend) / 1000);
  if (wait > 0) return err("verify", "You can send another link in " + wait + " seconds.");
  run(e.target, async () => {
    try { await fb.resendVerification(); lastSend = Date.now(); ok("verify", "Sent. Check your inbox, and your spam folder."); } catch (x) { if (x.code === "mail-later") return showLater(fb.currentUser()); err("verify", fb.nice(x)); }
  });
});
$("diffEmail").addEventListener("click", e => { e.preventDefault(); fb.signOut().then(() => show("signup")); });
document.addEventListener("visibilitychange", async () => {
  if (document.visibilityState !== "visible" || ($("v-verify").hidden && $("v-later").hidden) || !fb.currentUser()) return;
  try { const u = await fb.refreshUser(); if (u.emailVerified) land(); } catch (e) {}
});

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
      if (!f.dataset.seen && await fb.trialCheck(slug)) { f.dataset.seen = "1"; $("repeat").hidden = false; setTimeout(() => { b.textContent = "Continue without a trial"; }, 0); return; }
      await fb.checkName(name, slug); await fb.createWorkspace({ name, slug, size: f.size.value }); fb.trialCheck(slug, true);
      await fb.tellLeads({ name: u.displayName || u.email, company: name, email: u.email, size: f.size.value,
        message: "Requested a Dialboard: " + fb.address(slug) + ". Approve it at getdialboard.com/admin", source: "Workspace request" });
      store.set("claim", ""); ask(slug);
    } catch (x) {
      if (x.code === "permission-denied") { err("setup", "Someone just took that address, or your company already has a Dialboard. Refresh and try again."); }
      else { console.error("Dialboard sign-up", x); err("setup", fb.nice(x) + (x.code === "unavailable" ? "" : " (" + (x.code || x.message || "") + ")")); }
    }
  });
});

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
  Q.a[q.id] = q.multi ? v : v[0]; err("questions", ""); fb.keepAnswers(Q.slug, Q.a).catch(() => {});
  if (Q.i < QUESTIONS.length - 1) { Q.i++; drawQ(); $("qText").focus(); return; }
  review();
});

function review() {
  const f = flagsFromAnswers(Q.a), groups = [...new Set(FLAGS.filter(x => x.group !== "Apps").map(x => x.group))], row = x => `<label class="flag"><span><b>${x.name}</b><small>${x.hint}${x.paid ? ' <em class="pill p-invite">Needs Sideboard</em>' : ""}</small></span><input type="checkbox" role="switch" value="${x.id}" ${f[x.id] ? "checked" : ""}></label>`;
  $("rList").innerHTML = groups.map((g, i) => `<fieldset class="flags" style="animation-delay:${i * 70}ms"><legend>${g}</legend>${FLAGS.filter(x => x.group === g).map(row).join("")}</fieldset>`).join("");
  const count = () => { const n = $("rList").querySelectorAll("input:checked").length; $("rCount").textContent = n + " feature" + (n === 1 ? "" : "s") + " on"; }; $("rList").onchange = count; count();
  show("review"); $("rTitle").focus(); document.querySelector(".auth-main").scrollTo?.({ top: 0 }); scrollTo({ top: 0 });
}
$("rBack").addEventListener("click", () => { show("questions"); drawQ(); });
$("v-review").addEventListener("submit", e => {
  e.preventDefault(); const flags = flagsFromAnswers(Q.a); $("rList").querySelectorAll("input").forEach(i => { flags[i.value] = i.checked; });
  run($("rSave"), async () => { try { await fb.saveAnswers(Q.slug, Q.a, flags); go(Q.slug); } catch (x) { if (x.code === "permission-denied") return go(Q.slug); err("review", fb.nice(x)); } });
});

$("askJoin").addEventListener("click", e => run(e.target, async () => {
  try { await fb.requestJoin(route.slug); $("pName").textContent = route.name; show("pending"); } catch (x) { err("join", fb.nice(x)); }
}));
$("accept").addEventListener("click", e => run(e.target, async () => {
  try { await fb.acceptInvite(route.slug, route.perms); go(route.slug); } catch (x) { err("invite", fb.nice(x)); }
}));
$("recheck").addEventListener("click", e => run(e.target, land));

document.querySelectorAll("[data-signout]").forEach(a => { const d = document.createElement("a"); d.className = "link"; d.href = "#"; d.textContent = "Delete my account"; d.dataset.delme = ""; a.after(" · ", d); });
document.addEventListener("click", async e => {
  if (!e.target.closest("[data-delme]")) return; e.preventDefault(); const pw = fb.hasPassword();
  const done = await popup({ title: "Delete your account?", icon: "🗑️", danger: true, sticky: true, ok: "Delete it all", cancel: "Cancel", text: "This removes your name, email and sign-in, and anything you've told us so far.",
    html: `<label class="check"><input type="checkbox" name="agree"> <span>I agree to delete my account and all my data. It can't be undone.</span></label>${pw ? '<label class="field">Your password<input class="inp" name="current" type="password" autocomplete="current-password"></label>' : '<p class="sub">Google will ask you to sign in once more.</p>'}`,
    onOk: async d => {
      const p = d.querySelector("[name=current]"); if (!d.querySelector("[name=agree]").checked) throw new Error("Tick the box to agree first."); if (p && !p.value) throw new Error("Type your password.");
      try { await fb.deleteMyAccount(p ? p.value : "", route && route.kind === "pending" ? route.slug : ""); } catch (x) { throw new Error(/invalid-credential|wrong-password/.test(x.code) ? "That password isn't right." : fb.nice(x)); }
    } });
  if (done) location.replace("/");
});
