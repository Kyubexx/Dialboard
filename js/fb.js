import {
  initializeApp, getAuth, onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword,
  signOut as fbSignOut, sendEmailVerification, sendPasswordResetEmail, updateProfile, reload,
  browserLocalPersistence, browserSessionPersistence, setPersistence,
  applyActionCode, verifyPasswordResetCode, confirmPasswordReset, updatePassword, reauthenticateWithCredential, EmailAuthProvider, deleteUser, GoogleAuthProvider, signInWithPopup, reauthenticateWithPopup,
  getFirestore, doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, collection, query, where, writeBatch, serverTimestamp, Timestamp
} from "./vendor/firebase.js";
import { defaultFlags, flagsFromAnswers } from "./flags.js";
import BLOCKED from "./blocked-domains.js";
import { device } from "./device.js";

const CFG = window.DIALBOARD_CONFIG || {};
export const configured = !!(CFG.firebase && CFG.firebase.apiKey && CFG.firebase.projectId);
let app = null, auth = null, db = null;
if (configured) {
  try { app = initializeApp(CFG.firebase); auth = getAuth(app); db = getFirestore(app); }
  catch (e) { console.error("Dialboard: Firebase settings in js/config.js look wrong", e); }
} else console.warn("Dialboard: add your Firebase settings to js/config.js");
const ready = () => { if (!auth) throw Object.assign(new Error("not configured"), { code: "not-configured" }); };

export const SHARED_DOMAINS = ["gmail.com", "googlemail.com", "yahoo.com", "ymail.com", "rocketmail.com", "outlook.com",
  "hotmail.com", "live.com", "msn.com", "icloud.com", "me.com", "mac.com", "aol.com", "proton.me", "protonmail.com", "pm.me",
  "gmx.com", "gmx.us", "mail.com", "yandex.com", "zoho.com", "zohomail.com", "tutanota.com", "fastmail.com", "hey.com",
  "comcast.net", "att.net", "verizon.net", "sbcglobal.net", "bellsouth.net", "cox.net", "charter.net", "earthlink.net", "duck.com"];
export const RESERVED = ["login", "signup", "app", "admin", "api", "assets", "css", "js", "www", "help", "support", "about", "pricing",
  "terms", "privacy", "security", "blog", "docs", "status", "dashboard", "settings", "account", "index", "firebase", "apps-script",
  "dialboard", "getdialboard", "sso", "tv", "hooks", "eula", "unclaimed", "legal", "mail", "email", "smtp", "ftp", "cdn", "slack", "floor", "downloads",
  "staging", "dev", "test", "demo", "billing", "team", "crm", "operations", "verify"];
export const domainOf = e => String(e || "").trim().toLowerCase().split("@")[1] || "";
export const claimKey = e => { const d = domainOf(e); return SHARED_DOMAINS.includes(d) ? String(e).trim().toLowerCase() : d; };
export const isPersonal = e => SHARED_DOMAINS.includes(domainOf(e));
const TYPOS = { "gmial.com": "gmail.com", "gmai.com": "gmail.com", "gmail.co": "gmail.com", "gmail.con": "gmail.com", "gnail.com": "gmail.com", "gamil.com": "gmail.com", "gmal.com": "gmail.com", "hotmial.com": "hotmail.com", "hotmail.con": "hotmail.com", "hotmai.com": "hotmail.com", "yaho.com": "yahoo.com", "yahooo.com": "yahoo.com", "yahoo.con": "yahoo.com", "outlok.com": "outlook.com", "outlook.con": "outlook.com", "iclould.com": "icloud.com", "icloud.con": "icloud.com", "aol.con": "aol.com" };
export async function emailProblem(e) {
  e = String(e || "").trim().toLowerCase(); const d = domainOf(e), at = e.split("@")[0];
  if (!/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/.test(e) || /\.\.|^\.|\.@/.test(e) || d.split(".").pop().length < 2 || /^\d+$/.test(d.split(".").pop())) return "That email doesn't look right.";
  if (TYPOS[d] && emailProblem.asked !== e) { emailProblem.asked = e; return `Did you mean ${at}@${TYPOS[d]}? If ${d} is right, press the button again.`; }
  if (BLOCKED.has(d)) return "Temporary email addresses don't work here. Use one you check.";
  return "";
}
export const okSlug = s => /^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/.test(s) && !RESERVED.includes(s);
export const toSlug = s => String(s || "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "")
  .replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30).replace(/-+$/g, "");
export const isStaff = u => !!u && u.emailVerified && (CFG.staffEmails || []).map(x => x.toLowerCase()).includes(String(u.email).toLowerCase());

export const address = slug => CFG.subdomains ? `${slug}.${CFG.domain || "getdialboard.com"}` : `${CFG.domain || "getdialboard.com"}/${slug}`;

const back = () => ({ url: location.origin + "/login" });

export const currentUser = () => auth ? auth.currentUser : null;
export function onUser(cb) {
  if (!auth) { setTimeout(() => cb(null), 0); return () => {}; }
  return onAuthStateChanged(auth, async u => {
    if (u && u.emailVerified && !/^\/(login|verify)(\.html)?\/?$/.test(location.pathname) && await needsCode().catch(() => false)) {
      if (!/^\/status/.test(location.pathname)) return location.replace("/login?next=" + encodeURIComponent((/^\/app(\.html)?$/.test(location.pathname) ? "/" + (new URLSearchParams(location.search).get("w") || "") : location.pathname + location.search) + location.hash));
      return cb(null);
    }
    cb(u);
  });
}
export async function stepState() {
  const u = auth.currentUser; let d; try { d = await getDoc(doc(db, "twostep", u.uid)); } catch (e) { if (e.code === "permission-denied") return { off: true }; throw e; }
  if (!d.exists() || d.data().on !== true) return { on: false };
  const t = (d.data().ok || {})[String((await u.getIdTokenResult()).claims.auth_time)]; return { on: true, passed: !!t && t.toMillis() > Date.now() };
}
export const needsCode = async () => { const s = await stepState(); return !!s.on && !s.passed; };
async function stepAsk(data) {
  const r = await server("step", Object.assign({ token: await auth.currentUser.getIdToken() }, data), 25000).catch(() => null);
  if (!r || !r.ok) throw Object.assign(new Error(), { code: "say", say: (r && r.error) || "We couldn't reach the server. Try again in a minute." }); return r;
}
export const stepReady = async () => { const r = await stepAsk({ do: "state" }).catch(() => null); return !!r; };
export const sendCode = what => stepAsk({ do: "send", for: what });
export const checkCode = (what, code) => stepAsk({ do: "check", for: what, code });
export async function signUp(name, email, pass) {
  ready();
  const c = await createUserWithEmailAndPassword(auth, email.trim().toLowerCase(), pass);
  if (name) await updateProfile(c.user, { displayName: name.trim().slice(0, 80) });
  try { await accountEmail("verify"); } catch (e) { if (e.code !== "mail-later") throw e; c.user.later = true; }
  return c.user;
}
export async function signIn(email, pass, remember) {
  ready();
  await setPersistence(auth, remember ? browserLocalPersistence : browserSessionPersistence);
  return (await signInWithEmailAndPassword(auth, email.trim().toLowerCase(), pass)).user;
}
export const googleOn = !!CFG.googleSignIn;
export async function signInGoogle(remember = true) {
  ready();
  await setPersistence(auth, remember ? browserLocalPersistence : browserSessionPersistence);
  const p = new GoogleAuthProvider(); p.setCustomParameters({ prompt: "select_account" });
  return (await signInWithPopup(auth, p)).user;
}
export const hasPassword = () => !!auth.currentUser && auth.currentUser.providerData.some(p => p.providerId === "password");
export const signOut = () => fbSignOut(auth);
async function accountEmail(kind, email) {
  const r = await server("auth_email", kind === "reset" ? { kind, email } : { kind, token: await auth.currentUser.getIdToken() }, 12000).catch(() => null);
  if (r && r.ok) return; if (r && r.error) throw Object.assign(new Error(r.error), { code: "say", say: r.error });
  if (kind === "reset") return sendPasswordResetEmail(auth, email, back());
  try { return await sendEmailVerification(auth.currentUser, back()); }
  catch (e) { if (r && r.full && (await later({}).catch(() => ({}))).waiting) throw Object.assign(new Error("later"), { code: "mail-later" }); throw e; }
}
export async function later(d) {
  const r = await server("later", Object.assign({ token: await auth.currentUser.getIdToken() }, d ? Object.assign({ save: true }, d) : {}), 12000);
  if (!r) return { waiting: false }; if (!r.ok) throw Object.assign(new Error(r.error || "failed"), { code: "say", say: r.error }); return r;
}
export const resetPassword = email => { ready(); return accountEmail("reset", email.trim().toLowerCase()); };
export const resendVerification = () => accountEmail("verify");
export const confirmEmail = code => { ready(); return applyActionCode(auth, code); };
export const resetFor = code => { ready(); return verifyPasswordResetCode(auth, code); };
export const finishReset = (code, pass) => confirmPasswordReset(auth, code, pass);
export async function refreshUser() { await reload(auth.currentUser); await auth.currentUser.getIdToken(true); return auth.currentUser; }

export function nice(e) {
  if (e && e.say) return e.say;
  const c = (e && e.code) || "";
  return ({
    "auth/invalid-credential": "That email and password don't match.",
    "auth/wrong-password": "That email and password don't match.",
    "auth/user-not-found": "That email and password don't match.",
    "auth/invalid-email": "That email doesn't look right.",
    "auth/email-already-in-use": "There's already an account with that email. Try signing in.",
    "auth/weak-password": "Pick a stronger password: at least 10 characters.",
    "auth/password-does-not-meet-requirements": "Pick a stronger password: at least 10 characters with a mix of letters and numbers.",
    "auth/too-many-requests": "Too many tries. Wait a few minutes and try again.",
    "auth/network-request-failed": "Can't reach the server. Check your connection.",
    "auth/user-disabled": "This account has been turned off. Contact hello@getdialboard.com.",
    "auth/requires-recent-login": "For safety, sign out and back in, then try again.",
    "auth/missing-password": "Enter your current password.",
    "auth/popup-closed-by-user": "The Google window was closed before you finished.",
    "auth/cancelled-popup-request": "The Google window was closed before you finished.",
    "auth/popup-blocked": "Your browser blocked the Google window. Allow pop-ups for this site and try again.",
    "auth/operation-not-allowed": "Google sign-in isn't switched on yet. Use your email and password.",
    "auth/user-mismatch": "That's a different Google account. Pick the one you're signed in with.",
    "permission-denied": "You don't have access to do that.",
    "not-configured": "Sign-in opens soon. Want a demo now? Email hello@getdialboard.com.",
    "auth/expired-action-code": "That link has expired. Ask for a new one.",
    "auth/invalid-action-code": "That link was already used, or it's an old one. Ask for a new one.",
    "unavailable": "Can't reach the database. Check your connection and try again.",
    "auth/invalid-api-key": "Sign-in isn't set up correctly yet. Email hello@getdialboard.com."
  })[c] || "Something went wrong. Please try again.";
}

export async function whereTo() {
  const u = auth.currentUser, email = u.email.toLowerCase(), dom = claimKey(email);
  const me = await getDoc(doc(db, "users", u.uid)).catch(() => null);
  const home = me && me.exists() ? me.data().workspace : "";
  if (home) {
    const m = await getDoc(doc(db, "workspaces", home, "members", u.uid)).catch(() => null);
    if (m && m.exists()) {
      const ws = await getDoc(doc(db, "workspaces", home)).catch(() => null);
      const name = ws && ws.exists() ? ws.data().name : home;
      return m.data().status === "active" ? { kind: "home", slug: home, name } : { kind: "pending", slug: home, name };
    }
  }
  const inv = await getDoc(doc(db, "invites", email)).catch(() => null);
  if (inv && inv.exists()) return { kind: "invite", slug: inv.data().slug, perms: inv.data().perms || null };
  const d = await getDoc(doc(db, "domains", dom)).catch(() => null);
  if (d && d.exists()) {
    const ws = await getDoc(doc(db, "workspaces", d.data().slug)).catch(() => null);
    if (ws && ws.exists() && ws.data().closed) return { kind: "closed", slug: d.data().slug, name: ws.data().name };
    return { kind: "join", slug: d.data().slug, name: ws && ws.exists() ? ws.data().name : d.data().slug };
  }
  return { kind: "setup" };
}

const aliasDoc = s => doc(db, "aliases", s);
export async function slugTaken(slug) { return (await getDoc(doc(db, "slugs", slug))).exists() || getDoc(aliasDoc(slug)).then(d => d.exists(), () => false); }
export async function realSlug(s) { if (await getDoc(doc(db, "slugs", s)).then(d => d.exists(), () => true)) return s; return getDoc(aliasDoc(s)).then(d => (d.exists() ? d.data().ws : s), () => s); }
export async function addressFree(s, mine) { if (!await slugTaken(s)) return true; return getDoc(aliasDoc(s)).then(d => d.exists() && d.data().ws === mine, () => false); }
export async function moveAddress(slug, to, moves) {
  if (moves >= 5) throw Object.assign(new Error(), { code: "say", say: "You've changed your address 5 times. Message us to change it again." });
  const b = writeBatch(db); if (to !== slug && !(await getDoc(aliasDoc(to))).exists()) b.set(aliasDoc(to), { ws: slug, at: serverTimestamp() }); b.update(doc(db, "workspaces", slug), { address: to, moves: moves + 1 }); await b.commit();
}
export const nameKey = n => String(n || "").toLowerCase().replace(/[^a-z0-9]+/g, "");
const nameDoc = k => doc(db, "names", k), SAME = n => Object.assign(new Error(), { code: "say", say: `Another company here is already called ${n}. If that's your company, ask its admin to invite you, or message us.` });
export async function checkName(name, mine) { const k = nameKey(name); if (!k) return; const d = await getDoc(nameDoc(k)).catch(() => null); if (d && d.exists() && d.data().ws !== mine) throw SAME(name); }
export const claimName = (slug, name) => nameKey(name) ? setDoc(nameDoc(nameKey(name)), { ws: slug }) : Promise.resolve();
export async function renameCompany(slug, was, name) {
  await checkName(name, slug); const a = nameKey(was), k = nameKey(name), b = writeBatch(db), own = async x => !!x && getDoc(nameDoc(x)).then(d => d.exists() && d.data().ws === slug, () => false);
  if (k && !await own(k)) b.set(nameDoc(k), { ws: slug }); if (a !== k && await own(a)) b.delete(nameDoc(a)); b.update(doc(db, "workspaces", slug), { name }); await b.commit();
}
export const allNames = async () => Object.fromEntries((await getDocs(collection(db, "names"))).docs.map(d => [d.id, d.data().ws]));

export async function createWorkspace({ name, slug, size }) {
  const u = auth.currentUser, dom = claimKey(u.email), b = writeBatch(db), at = serverTimestamp();
  b.set(doc(db, "workspaces", slug), { name, domain: dom, createdBy: u.uid, createdAt: at, size, approved: false });
  b.set(doc(db, "slugs", slug), { at });
  b.set(doc(db, "domains", dom), { slug });
  b.set(doc(db, "workspaces", slug, "members", u.uid), { email: u.email.toLowerCase(), name: u.displayName || "", role: "admin", status: "active", at });
  await b.commit();
  await setDoc(doc(db, "users", u.uid), { workspace: slug }); claimName(slug, name).catch(() => {});
}

export const keepAnswers = (slug, answers) => setDoc(doc(db, "workspaces", slug, "private", "onboarding"), { answers, at: serverTimestamp() });
export async function saveAnswers(slug, answers, flags) {
  const b = writeBatch(db), at = serverTimestamp();
  b.set(doc(db, "workspaces", slug, "private", "onboarding"), { answers, at });
  b.set(doc(db, "workspaces", slug, "private", "config"), { flags: flags || flagsFromAnswers(answers), at });
  await b.commit();
}

export async function requestJoin(slug) {
  const u = auth.currentUser;
  await setDoc(doc(db, "workspaces", slug, "members", u.uid), { email: u.email.toLowerCase(), name: u.displayName || "", role: "member", status: "pending", at: serverTimestamp() });
  await setDoc(doc(db, "users", u.uid), { workspace: slug });
}

export async function acceptInvite(slug, perms) {
  const u = auth.currentUser;
  await setDoc(doc(db, "workspaces", slug, "members", u.uid), Object.assign({ email: u.email.toLowerCase(), name: u.displayName || "", role: "member", status: "active", at: serverTimestamp() }, perms ? { perms } : {}));
  await setDoc(doc(db, "users", u.uid), { workspace: slug });
  await deleteDoc(doc(db, "invites", u.email.toLowerCase())).catch(() => {});
}

export async function loadWorkspace(slug) {
  const u = auth.currentUser;
  const m = await getDoc(doc(db, "workspaces", slug, "members", u.uid)).catch(() => null);
  const staff = isStaff(u);
  const me = m && m.exists() ? m.data() : null;
  if (!staff && (!me || me.status !== "active")) return { access: false, pending: !!me };
  const ws = await getDoc(doc(db, "workspaces", slug));
  if (!ws.exists()) return { access: false, missing: true };
  const l = await getDoc(doc(db, "workspaces", slug, "private", "links")).catch(() => null);
  const admin = staff || (me && me.role === "admin");
  const part = k => getDoc(doc(db, "workspaces", slug, "private", k)).then(d => (d.exists() ? d.data() : null), () => null);
  const [billing, config, access, onboarding, brand] = await Promise.all([admin || (me && me.perms && me.perms.billing_view) ? part("billing") : null, part("config"), part("access"), admin ? part("onboarding") : null, part("brand")]);
  return { access: true, ws: ws.data(), me: me || { role: "admin", status: "active", email: u.email, staff: true },
    links: l && l.exists() ? l.data() : {}, billing, config: config || { flags: {} }, plan: access, onboarding, brand, staff };
}
export const planLive = a => !!a && (a.status === "active" || (["trial", "past_due"].includes(a.status) && a.until.toMillis() > Date.now()));
export const accessKey = (me, a, c) => JSON.stringify([me && me.role, Object.entries((me && me.perms) || {}).sort(), a && [a.status, a.until.toMillis(), a.seats, [...a.addons].sort(), Object.entries(a.locks).sort()], Object.entries((c && c.flags) || {}).sort()]);
export async function readAccess(slug) {
  const at = p => getDoc(doc(db, "workspaces", slug, ...p)).then(d => (d.exists() ? d.data() : null));
  const [me, plan, config] = await Promise.all([at(["members", auth.currentUser.uid]), at(["private", "access"]), at(["private", "config"])]); return { me: me || (isStaff(auth.currentUser) ? { role: "admin", status: "active", staff: true } : null), plan, config };
}
export const saveBrand = (slug, icon) => icon ? setDoc(doc(db, "workspaces", slug, "private", "brand"), { icon, at: serverTimestamp() }) : deleteDoc(doc(db, "workspaces", slug, "private", "brand"));
export const saveFlags = (slug, flags) => setDoc(doc(db, "workspaces", slug, "private", "config"), { flags, at: serverTimestamp() });
export const saveNotify = (slug, notify) => updateDoc(doc(db, "workspaces", slug, "members", auth.currentUser.uid), { notify });
export async function listMembers(slug) {
  return (await getDocs(collection(db, "workspaces", slug, "members"))).docs.map(d => Object.assign({ uid: d.id }, d.data()));
}
export const setMember = (slug, uid, patch) => updateDoc(doc(db, "workspaces", slug, "members", uid), patch);
export const removeMember = (slug, uid) => deleteDoc(doc(db, "workspaces", slug, "members", uid));
export const leave = slug => deleteDoc(doc(db, "workspaces", slug, "members", auth.currentUser.uid));
export async function listInvites(slug) {
  return (await getDocs(query(collection(db, "invites"), where("slug", "==", slug)))).docs.map(d => Object.assign({ email: d.id }, d.data()));
}
export const invite = (slug, email, perms) => setDoc(doc(db, "invites", email.trim().toLowerCase()), Object.assign({ slug, invitedBy: auth.currentUser.uid, at: serverTimestamp() }, perms ? { perms } : {}));
export const revokeInvite = email => deleteDoc(doc(db, "invites", email));

export async function reauth(current) {
  const u = auth.currentUser, was = await u.getIdToken();
  if (!hasPassword()) await reauthenticateWithPopup(u, new GoogleAuthProvider());
  else await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email, current));
  await carryCode(was); return u;
}
async function carryCode(was) { if (await needsCode().catch(() => false)) await stepAsk({ do: "carry", old: was }); }
export async function updateMyName(slug, name) {
  name = name.trim().slice(0, 80);
  await updateProfile(auth.currentUser, { displayName: name });
  await updateDoc(doc(db, "workspaces", slug, "members", auth.currentUser.uid), { name }).catch(() => {});
}
export const renameMe = name => updateProfile(auth.currentUser, { displayName: name.trim().slice(0, 80) });
export async function changePassword(current, next) { const u = await reauth(current), was = await u.getIdToken(); await updatePassword(u, next); await carryCode(was).catch(() => {}); }
export async function deleteMyAccount(current, slug, { to, close, monthly } = {}) {
  if (isStaff(auth.currentUser)) throw Object.assign(new Error(), { code: "say", say: "This is Dialboard's own staff account, so it can't be deleted here." });
  const u = await reauth(current), root = slug && doc(db, "workspaces", slug), person = id => doc(db, "workspaces", slug, "members", id);
  if (close && monthly) {
    const r = await server("plan", { do: "cancel", ws: slug, token: await u.getIdToken() }, 30000).catch(() => null);
    if (!r || !r.ok) throw Object.assign(new Error(), { code: "say", say: "We couldn't cancel your monthly plan, so nothing was deleted. Try again in a minute, or message us." });
  }
  if (slug && (to || close)) {
    const b = writeBatch(db);
    if (to) { b.update(person(to), { role: "admin", status: "active" }); b.update(root, { lead: to }); }
    else {
      const [team, inv] = await Promise.all([listMembers(slug), listInvites(slug).catch(() => [])]);
      team.filter(m => m.uid !== u.uid).slice(0, 200).forEach(m => b.delete(person(m.uid))); inv.slice(0, 200).forEach(i => b.delete(doc(db, "invites", i.email)));
      b.update(root, { closed: { at: serverTimestamp() } });
    }
    b.delete(person(u.uid));
    try { await b.commit(); } catch (e) { if (close && monthly) await server("plan", { do: "keep", ws: slug, token: await u.getIdToken() }, 30000).catch(() => null); throw e; }
  } else if (slug) await deleteDoc(person(u.uid));
  await deleteDoc(doc(db, "users", u.uid)).catch(() => {});
  await deleteDoc(doc(db, "twostep", u.uid)).catch(() => {});
  await deleteUser(u);
}

export async function sendSupport({ company, topic, message, phone }) {
  if (!CFG.leadsUrl) throw Object.assign(new Error("no leads url"), { code: "no-leads" });
  const u = auth.currentUser;
  const token = await u.getIdToken().catch(() => ""), body = JSON.stringify({ kind: "support", ms: 99999, token, name: u.displayName || u.email, company, email: u.email, phone: phone || "",
    message: "[" + topic + "] " + message, source: "Support: getdialboard.com/" + (location.pathname.split("/")[1] || "") });
  const opts = { method: "POST", body, headers: { "Content-Type": "text/plain;charset=utf-8" } };
  try { const r = await fetch(CFG.leadsUrl, opts); const j = await r.json(); if (!j.ok) throw Object.assign(new Error(j.error || "failed"), { code: "send-failed" }); }
  catch (e) { if (e.code === "send-failed") throw e; await fetch(CFG.leadsUrl, Object.assign({ mode: "no-cors" }, opts)); }
}

const lineDoc = () => doc(db, "queue", "now"), placeDoc = s => doc(db, "workspaces", s, "private", "queue");
export async function myPlace(slug, join) {
  const get = r => getDoc(r).then(d => (d.exists() ? d.data() : null), () => null), [w, mine, line] = await Promise.all([get(doc(db, "workspaces", slug)), get(placeDoc(slug)), get(lineDoc())]);
  if (w && !w.approved && !w.declined && !mine && line && join) for (let i = 0; i < 3; i++) {
    const now = i ? await get(lineDoc()) : line, b = writeBatch(db), n = now.waiting + 1; b.set(lineDoc(), { waiting: n, by: slug }); b.set(placeDoc(slug), { place: n, at: serverTimestamp() });
    try { await b.commit(); return { approved: false, place: n, waiting: n }; } catch (e) {}
  }
  return { approved: !!(w && w.approved), declined: !!(w && w.declined), place: mine ? mine.place : 0, waiting: line ? Math.max(line.waiting, mine ? mine.place : 0) : 0 };
}
export const saveLine = slugs => { const b = writeBatch(db); b.set(lineDoc(), { waiting: slugs.length, by: "" }); slugs.forEach((s, i) => b.set(placeDoc(s), { place: i + 1, at: serverTimestamp() })); return b.commit(); };
export const readLine = () => getDoc(lineDoc()).then(d => (d.exists() ? d.data().waiting : -1));
export const readPrep = slug => getDoc(ownDoc(slug, "prep")).then(d => (d.exists() ? d.data() : null), () => null);
export const savePrep = (slug, p) => setDoc(ownDoc(slug, "prep"), Object.assign({}, p, { at: serverTimestamp() }));

export const readStatus = () => { ready(); return getDoc(doc(db, "status", "now")).then(d => (d.exists() ? d.data() : null)); };
export const saveStatus = s => setDoc(doc(db, "status", "now"), { parts: s.parts, list: s.list.slice(0, 20), latest: s.latest, news: s.news, at: serverTimestamp() });
export const readRequest = slug => getDoc(doc(db, "workspaces", slug, "private", "request")).then(d => (d.exists() ? d.data() : null), () => null);
export const askUpdate = (slug, have, note) => setDoc(doc(db, "workspaces", slug, "private", "request"), { by: auth.currentUser.email.toLowerCase(), have: have || "", note: note || "", done: false, reply: "", at: serverTimestamp() });
export const answerRequest = (slug, done, reply) => updateDoc(doc(db, "workspaces", slug, "private", "request"), { done, reply: reply || "" });

export async function makeGrant(slug) {
  const u = auth.currentUser, at = p => getDoc(doc(db, "workspaces", slug, ...p)).then(d => (d.exists() ? d.data() : null));
  let [m, a, c] = await Promise.all([at(["members", u.uid]), at(["private", "access"]), at(["private", "config"])]);
  const staff = isStaff(u) && (!m || m.status !== "active"); if (staff) m = { status: "active", email: u.email.toLowerCase(), name: "Dialboard support", role: "admin" };
  if (!m || m.status !== "active") throw Object.assign(new Error(), { code: "not-member" });
  if (!a || !c) throw Object.assign(new Error(), { code: "not-set-up" });
  if (!planLive(a)) throw Object.assign(new Error(), { code: "ended" });
  const id = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  await setDoc(doc(db, "grants", id), { ws: slug, uid: u.uid, email: m.email, name: m.name || u.displayName || "", role: m.role, perms: m.perms || {}, flags: c.flags,
    locks: a.locks, addons: a.addons, seats: a.seats, status: a.status, until: a.until, at: serverTimestamp(), ...(staff ? { staff: true } : {}) });
  return id;
}

const DAY = 86400000;
const ownDoc = (slug, k) => doc(db, "workspaces", slug, "private", k);
export async function approveWorkspace(w, noTrial) {
  const b = writeBatch(db);
  b.update(doc(db, "workspaces", w.slug), Object.assign({ approved: true }, w.declined ? { declined: null } : {}));
  if (!w.access) b.set(ownDoc(w.slug, "access"), { status: "trial", until: Timestamp.fromMillis(noTrial ? Date.now() - 1000 : Date.now() + ((CFG.billing || {}).trialDays || 7) * DAY), locks: {}, addons: [], seats: 1, at: serverTimestamp() });
  if (!w.config) b.set(ownDoc(w.slug, "config"), { flags: defaultFlags(), at: serverTimestamp() });
  await b.commit();
}
export async function savePlan(slug, { status, until, locks, addons, seats }, billing, hasConfig) {
  const b = writeBatch(db);
  b.set(ownDoc(slug, "access"), { status, until: Timestamp.fromMillis(until), locks, addons, seats, at: serverTimestamp() });
  b.set(ownDoc(slug, "billing"), billing);
  if (!hasConfig) b.set(ownDoc(slug, "config"), { flags: defaultFlags(), at: serverTimestamp() });
  await b.commit();
}
export const APP_URL = /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{20,200}\/exec$/;
export async function saveApp(slug, url, code, newCode) {
  const b = writeBatch(db), abc = "abcdefghijklmnopqrstuvwxyz0123456789", next = code && !newCode ? code : Array.from(crypto.getRandomValues(new Uint32Array(24)), n => abc[n % 36]).join("");
  if (code && next !== code) b.delete(doc(db, "routes", code));
  b.set(doc(db, "routes", next), { ws: slug, url, at: serverTimestamp() });
  b.set(ownDoc(slug, "links"), { ops: url, display: location.origin + "/tv?k=" + next, panel: "", code: next });
  await b.commit();
}
export const declineCompany = (slug, reason) => { const b = writeBatch(db); b.update(doc(db, "workspaces", slug), { declined: { reason, at: serverTimestamp() } }); b.delete(placeDoc(slug)); return b.commit(); };
export const reopen = slug => updateDoc(doc(db, "workspaces", slug), { closed: null });
export const undecline = slug => updateDoc(doc(db, "workspaces", slug), { declined: null });
export async function deleteCompany(w) {
  const mine = async (r, k) => getDoc(r).then(d => (d.exists() && d.data()[k] === w.slug ? r : null)), root = doc(db, "workspaces", w.slug), k = nameKey(w.name);
  const [members, invites, old, dom, name] = await Promise.all([getDocs(collection(root, "members")), getDocs(query(collection(db, "invites"), where("slug", "==", w.slug))), getDocs(query(collection(db, "aliases"), where("ws", "==", w.slug))), w.domain ? mine(doc(db, "domains", w.domain), "slug") : null, k ? mine(nameDoc(k), "ws") : null]);
  const all = [...members.docs, ...invites.docs, ...old.docs].map(d => d.ref).concat(["links", "access", "config", "onboarding", "billing", "staff", "brand", "request", "queue", "prep"].map(x => ownDoc(w.slug, x)), dom || [], name || [], w.links && w.links.code ? doc(db, "routes", w.links.code) : [], doc(db, "slugs", w.slug), root);
  if (all.length > 480) throw Object.assign(new Error(), { code: "say", say: "This team is too big to delete at once. Remove some people first." });
  const b = writeBatch(db); all.forEach(r => b.delete(r)); await b.commit();
}
const bytes = list => Uint8Array.from(atob(list.join("").replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
export async function getFile(kind, slug) {
  const r = await server("download", { kind, ws: slug, token: await auth.currentUser.getIdToken() }, 60000); if (!r.ok) throw Object.assign(new Error(r.error), { code: "say", say: r.error || "It isn't ready yet. Message us and we'll send it." });
  return kind === "android" ? { name: r.file.name, bytes: bytes(r.file.data) } : { version: r.file.version, files: Object.entries(r.file.files).map(([name, d]) => [name, bytes(d)]) };
}
export async function getRelease() {
  const r = await server("release", { token: await auth.currentUser.getIdToken() }, 90000);
  if (!r || !r.ok) throw Object.assign(new Error((r && r.error) || "release"), { code: "say", say: !r ? "The Dialboard Server didn't answer. Try again in a minute." : r.error === "Unknown request." ? "Put the newest Code.gs on the Dialboard Server first. It is in folder 1 of the package." : r.error || "Try again in a minute." });
  const files = o => o && o.files ? Object.entries(o.files).map(([name, d]) => [name, bytes(d)]) : null;
  return { version: r.version, app: files(r.app), sideboard: files(r.extension), sideboardVersion: r.extension ? r.extension.version : "", apk: r.android ? { name: r.android.name, bytes: bytes(r.android.data) } : null };
}
export async function setupPass(slug) {
  const id = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  await setDoc(doc(db, "setups", id), { ws: slug, at: serverTimestamp() }); return id;
}
export const dropSetupPass = id => deleteDoc(doc(db, "setups", id)).catch(() => {});
export const saveStaffNotes = (slug, d) => setDoc(ownDoc(slug, "staff"), d);
export async function waitingWorkspaces() { return (await getDocs(query(collection(db, "workspaces"), where("approved", "==", false)))).docs.filter(d => !d.data().declined).map(d => ({ slug: d.id, name: d.data().name })); }
export async function allWorkspaces() {
  const ws = (await getDocs(collection(db, "workspaces"))).docs.map(d => Object.assign({ slug: d.id }, d.data()));
  await Promise.all(ws.map(async w => {
    const keys = ["links", "access", "config", "onboarding", "billing", "staff", "brand", "request", "queue", "prep"];
    const got = await Promise.all(keys.map(k => getDoc(ownDoc(w.slug, k)).then(d => (d.exists() ? d.data() : null), () => null)));
    keys.forEach((k, i) => { w[k] = got[i]; });
    w.links = w.links || {};
    w.members = await listMembers(w.slug).catch(() => []);
  }));
  return ws;
}
export async function server(action, data, ms = 15000) {
  if (!CFG.leadsUrl) return null;
  const j = await (await fetch(CFG.leadsUrl, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(Object.assign({ action }, data)), signal: AbortSignal.timeout(ms) })).json();
  return j && j.api === 2 ? j : null;
}
export async function trialCheck(slug, save) {
  try { const r = await server("device", Object.assign({ email: auth.currentUser.email, ws: slug || "", save: !!save }, await device()), 9000); return !!(r && r.repeat); } catch (e) { return false; }
}
export async function emailInvite(slug, email) { try { const r = await server("invite", { ws: slug, email, token: await auth.currentUser.getIdToken() }); return !!(r && r.ok); } catch (e) { return false; } }
export async function tracker(action, data) {
  if (!CFG.leadsUrl) throw Object.assign(new Error("Add leadsUrl to js/config.js first."), { code: "tracker" });
  const token = await auth.currentUser.getIdToken();
  let j;
  try { j = await (await fetch(CFG.leadsUrl, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(Object.assign({ action, token }, data || {})) })).json(); }
  catch (e) { throw Object.assign(new Error("Can't reach your lead list."), { code: "tracker" }); }
  if (!j || !("api" in j)) throw Object.assign(new Error("Your Dialboard Server is running the wrong code. Paste the newest Code file into it, then deploy a new version."), { code: "tracker-old" });
  if (!j.ok) throw Object.assign(new Error(j.error || "Your Dialboard Server had a problem. Try again."), { code: "tracker" });
  return j;
}

export async function tellLeads(lead) {
  if (!CFG.leadsUrl) return;
  const body = JSON.stringify(Object.assign({ ms: 99999, contact_pref: "Call", best_time: "Anytime" }, lead));
  const opts = { method: "POST", body, headers: { "Content-Type": "text/plain;charset=utf-8" } };
  try { await fetch(CFG.leadsUrl, opts); } catch (e) { try { await fetch(CFG.leadsUrl, Object.assign({ mode: "no-cors" }, opts)); } catch (x) {} }
}
