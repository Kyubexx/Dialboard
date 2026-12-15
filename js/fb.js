// Dialboard accounts: one place that talks to Firebase. The pages only call these functions.
import {
  initializeApp, getAuth, onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword,
  signOut as fbSignOut, sendEmailVerification, sendPasswordResetEmail, updateProfile, reload,
  browserLocalPersistence, browserSessionPersistence, setPersistence,
  updatePassword, reauthenticateWithCredential, EmailAuthProvider, deleteUser, GoogleAuthProvider, signInWithPopup, reauthenticateWithPopup,
  getFirestore, doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, collection, query, where, writeBatch, serverTimestamp, Timestamp
} from "./vendor/firebase.js";
import { defaultFlags, flagsFromAnswers } from "./flags.js";

const CFG = window.DIALBOARD_CONFIG || {};
// Until the Firebase settings are filled in, the pages still load and say sign-in is coming soon.
export const configured = !!(CFG.firebase && CFG.firebase.apiKey && CFG.firebase.projectId);
let app = null, auth = null, db = null;
if (configured) {
  try { app = initializeApp(CFG.firebase); auth = getAuth(app); db = getFirestore(app); }
  catch (e) { console.error("Dialboard: Firebase settings in js/config.js look wrong", e); }
} else console.warn("Dialboard: add your Firebase settings to js/config.js");
const ready = () => { if (!auth) throw Object.assign(new Error("not configured"), { code: "not-configured" }); };

// Shared providers: fine to sign up with, but nobody can claim the whole domain for their company.
export const SHARED_DOMAINS = ["gmail.com", "googlemail.com", "yahoo.com", "ymail.com", "rocketmail.com", "outlook.com",
  "hotmail.com", "live.com", "msn.com", "icloud.com", "me.com", "mac.com", "aol.com", "proton.me", "protonmail.com", "pm.me",
  "gmx.com", "gmx.us", "mail.com", "yandex.com", "zoho.com", "zohomail.com", "tutanota.com", "fastmail.com", "hey.com",
  "comcast.net", "att.net", "verizon.net", "sbcglobal.net", "bellsouth.net", "cox.net", "charter.net", "earthlink.net", "duck.com"];
export const RESERVED = ["login", "signup", "app", "admin", "api", "assets", "css", "js", "www", "help", "support", "about", "pricing",
  "terms", "privacy", "security", "blog", "docs", "status", "dashboard", "settings", "account", "index", "firebase", "apps-script",
  "dialboard", "getdialboard", "sso", "tv", "hooks", "eula", "unclaimed", "legal", "mail", "email", "smtp", "ftp", "cdn", "slack", "floor", "downloads",
  "staging", "dev", "test", "demo", "billing", "team", "crm"];
export const domainOf = e => String(e || "").trim().toLowerCase().split("@")[1] || "";
// A company address stands for its company. A personal one (Gmail and so on) only stands for itself.
export const claimKey = e => { const d = domainOf(e); return SHARED_DOMAINS.includes(d) ? String(e).trim().toLowerCase() : d; };
export const isPersonal = e => SHARED_DOMAINS.includes(domainOf(e));
const TYPOS = { "gmial.com": "gmail.com", "gmai.com": "gmail.com", "gmail.co": "gmail.com", "gmail.con": "gmail.com", "gnail.com": "gmail.com", "gamil.com": "gmail.com", "gmal.com": "gmail.com", "hotmial.com": "hotmail.com", "hotmail.con": "hotmail.com", "hotmai.com": "hotmail.com", "yaho.com": "yahoo.com", "yahooo.com": "yahoo.com", "yahoo.con": "yahoo.com", "outlok.com": "outlook.com", "outlook.con": "outlook.com", "iclould.com": "icloud.com", "icloud.con": "icloud.com", "aol.con": "aol.com" };
// "" when the address is fine, otherwise what's wrong with it. Only bad, mistyped and throwaway addresses are refused.
export async function emailProblem(e) {
  e = String(e || "").trim().toLowerCase(); const d = domainOf(e), at = e.split("@")[0];
  if (!/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/.test(e) || /\.\.|^\.|\.@/.test(e) || d.split(".").pop().length < 2 || /^\d+$/.test(d.split(".").pop())) return "That email doesn't look right.";
  if (TYPOS[d]) return `Did you mean ${at}@${TYPOS[d]}?`;
  if (/^(example|test|localhost|invalid)\./.test(d + ".") || /\.(test|example|invalid|local)$/.test(d)) return "That email address can't get mail.";
  try { const bad = (await import("./vendor/disposable.js")).default; const p = d.split("."); for (let i = 0; i < p.length - 1; i++) if (bad.has(p.slice(i).join("."))) return "Temporary email addresses don't work here. Use one you check."; }
  catch (x) { /* the list didn't load: the server still blocks the common ones */ }
  return "";
}
export const okSlug = s => /^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/.test(s) && !RESERVED.includes(s);
export const toSlug = s => String(s || "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "")
  .replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30).replace(/-+$/g, "");
export const isStaff = u => !!u && u.emailVerified && (CFG.staffEmails || []).map(x => x.toLowerCase()).includes(String(u.email).toLowerCase());

// A client's address, the way people see it: acme.getdialboard.com once subdomains are on, getdialboard.com/acme until then.
export const address = slug => CFG.subdomains ? `${slug}.${CFG.domain || "getdialboard.com"}` : `${CFG.domain || "getdialboard.com"}/${slug}`;

const back = () => ({ url: location.origin + "/login" });

// ── sign-in ──
export const currentUser = () => auth ? auth.currentUser : null;
export function onUser(cb) { if (!auth) { setTimeout(() => cb(null), 0); return () => {}; } return onAuthStateChanged(auth, cb); }
export async function signUp(name, email, pass) {
  ready();
  const c = await createUserWithEmailAndPassword(auth, email.trim().toLowerCase(), pass);
  if (name) await updateProfile(c.user, { displayName: name.trim().slice(0, 80) });
  await sendEmailVerification(c.user, back());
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
export const resetPassword = email => { ready(); return sendPasswordResetEmail(auth, email.trim().toLowerCase(), back()); };
export const resendVerification = () => sendEmailVerification(auth.currentUser, back());
export async function refreshUser() { await reload(auth.currentUser); await auth.currentUser.getIdToken(true); return auth.currentUser; }

// Friendly words for Firebase's error codes
export function nice(e) {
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
    "auth/invalid-api-key": "Sign-in isn't set up correctly yet. Email hello@getdialboard.com."
  })[c] || "Something went wrong. Please try again.";
}

// ── where should this person go after signing in? ──
// returns { kind: "home"|"pending"|"invite"|"join"|"setup", slug?, ws? }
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
    return { kind: "join", slug: d.data().slug, name: ws && ws.exists() ? ws.data().name : d.data().slug };
  }
  return { kind: "setup" };
}

export async function slugTaken(slug) { return (await getDoc(doc(db, "slugs", slug))).exists(); }

export async function createWorkspace({ name, slug, size }) {
  const u = auth.currentUser, dom = claimKey(u.email), b = writeBatch(db), at = serverTimestamp();
  b.set(doc(db, "workspaces", slug), { name, domain: dom, createdBy: u.uid, createdAt: at, size, approved: false });
  b.set(doc(db, "slugs", slug), { at });
  b.set(doc(db, "domains", dom), { slug });
  b.set(doc(db, "workspaces", slug, "members", u.uid), { email: u.email.toLowerCase(), name: u.displayName || "", role: "admin", status: "active", at });
  await b.commit();
  await setDoc(doc(db, "users", u.uid), { workspace: slug });
}

// The sign-up questions: kept for Dialboard to see, and turned into a starting set of features.
export async function saveAnswers(slug, answers) {
  const b = writeBatch(db), at = serverTimestamp();
  b.set(doc(db, "workspaces", slug, "private", "onboarding"), { answers, at });
  b.set(doc(db, "workspaces", slug, "private", "config"), { flags: flagsFromAnswers(answers), at });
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

// ── a workspace ──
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
  const [billing, config, access, onboarding] = await Promise.all([admin || (me && me.perms && me.perms.billing_view) ? part("billing") : null, part("config"), part("access"), admin ? part("onboarding") : null]);
  return { access: true, ws: ws.data(), me: me || { role: "admin", status: "active", email: u.email, staff: true },
    links: l && l.exists() ? l.data() : {}, billing, config: config || { flags: {} }, plan: access, onboarding, staff };
}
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
export const saveName = (slug, name) => updateDoc(doc(db, "workspaces", slug), { name });

// ── your own sign-in ──
export async function reauth(current) {
  const u = auth.currentUser;
  if (!hasPassword()) { await reauthenticateWithPopup(u, new GoogleAuthProvider()); return u; }
  await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email, current));
  return u;
}
export async function updateMyName(slug, name) {
  name = name.trim().slice(0, 80);
  await updateProfile(auth.currentUser, { displayName: name });
  await updateDoc(doc(db, "workspaces", slug, "members", auth.currentUser.uid), { name }).catch(() => {});
}
// Changing the password also signs this account out on every other device.
export async function changePassword(current, next) { const u = await reauth(current); await updatePassword(u, next); }
export async function deleteMyAccount(current, slug) {
  const u = await reauth(current);
  if (slug) await deleteDoc(doc(db, "workspaces", slug, "members", u.uid));
  await deleteDoc(doc(db, "users", u.uid)).catch(() => {});
  await deleteUser(u);
}

// ── support: lands in your lead tracker as a support request ──
export async function sendSupport({ company, topic, message, phone }) {
  if (!CFG.leadsUrl) throw Object.assign(new Error("no leads url"), { code: "no-leads" });
  const u = auth.currentUser;
  const body = JSON.stringify({ kind: "support", ms: 99999, name: u.displayName || u.email, company, email: u.email, phone: phone || "",
    message: "[" + topic + "] " + message, source: "Support: getdialboard.com/" + (location.pathname.split("/")[1] || "") });
  const opts = { method: "POST", body, headers: { "Content-Type": "text/plain;charset=utf-8" } };
  try { const r = await fetch(CFG.leadsUrl, opts); const j = await r.json(); if (!j.ok) throw Object.assign(new Error(j.error || "failed"), { code: "send-failed" }); }
  catch (e) { if (e.code === "send-failed") throw e; await fetch(CFG.leadsUrl, Object.assign({ mode: "no-cors" }, opts)); }
}

// ── single sign-on into a workspace's Operations (see /sso) ──
// Makes a one-time pass for the person signed in here. The database checks every value against the live records.
export async function makeGrant(slug) {
  const u = auth.currentUser, at = p => getDoc(doc(db, "workspaces", slug, ...p)).then(d => (d.exists() ? d.data() : null));
  const [m, a, c] = await Promise.all([at(["members", u.uid]), at(["private", "access"]), at(["private", "config"])]);
  if (!m || m.status !== "active") throw Object.assign(new Error(), { code: "not-member" });
  if (!a || !c) throw Object.assign(new Error(), { code: "not-set-up" });
  if (a.status !== "active" && !(["trial", "past_due"].includes(a.status) && a.until.toMillis() > Date.now())) throw Object.assign(new Error(), { code: "ended" });
  const id = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  await setDoc(doc(db, "grants", id), { ws: slug, uid: u.uid, email: m.email, name: m.name || u.displayName || "", role: m.role, perms: m.perms || {}, flags: c.flags,
    locks: a.locks, addons: a.addons, seats: a.seats, status: a.status, until: a.until, at: serverTimestamp() });
  return id;
}

// ── staff only ──
const DAY = 86400000;
const ownDoc = (slug, k) => doc(db, "workspaces", slug, "private", k);
// Approving starts the free trial right then, so setup time doesn't eat into it.
export async function approveWorkspace(w) {
  const b = writeBatch(db);
  b.update(doc(db, "workspaces", w.slug), { approved: true });
  if (!w.access) b.set(ownDoc(w.slug, "access"), { status: "trial", until: Timestamp.fromMillis(Date.now() + ((CFG.billing || {}).trialDays || 7) * DAY), locks: {}, addons: [], seats: 1, at: serverTimestamp() });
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
// Where this client's app lives. Operations, TVs, the sidebar and the Android app all look it up, so changing it here moves everyone.
// newCode replaces the setup code, which cuts off every TV and sidebar still holding the old one.
export const APP_URL = /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{20,200}\/exec$/;
export async function saveApp(slug, url, code, newCode) {
  const b = writeBatch(db), abc = "abcdefghijklmnopqrstuvwxyz0123456789", next = code && !newCode ? code : Array.from(crypto.getRandomValues(new Uint32Array(24)), n => abc[n % 36]).join("");
  if (code && next !== code) b.delete(doc(db, "routes", code));
  b.set(doc(db, "routes", next), { ws: slug, url, at: serverTimestamp() });
  b.set(ownDoc(slug, "links"), { ops: url + "?page=operations", display: location.origin + "/tv?k=" + next, panel: "", code: next });
  await b.commit();
}
export const saveStaffNotes = (slug, d) => setDoc(ownDoc(slug, "staff"), d);
export async function allWorkspaces() {
  const ws = (await getDocs(collection(db, "workspaces"))).docs.map(d => Object.assign({ slug: d.id }, d.data()));
  await Promise.all(ws.map(async w => {
    const keys = ["links", "access", "config", "onboarding", "billing", "staff"];
    const got = await Promise.all(keys.map(k => getDoc(ownDoc(w.slug, k)).then(d => (d.exists() ? d.data() : null), () => null)));
    keys.forEach((k, i) => { w[k] = got[i]; });
    w.links = w.links || {};
    w.members = await listMembers(w.slug).catch(() => []);
  }));
  return ws;
}
// The lead list lives in your Google Sheet. It only answers someone it has checked is Dialboard staff.
export async function tracker(action, data) {
  if (!CFG.leadsUrl) throw Object.assign(new Error("Add leadsUrl to js/config.js first."), { code: "tracker" });
  const token = await auth.currentUser.getIdToken();
  let j;
  try { j = await (await fetch(CFG.leadsUrl, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(Object.assign({ action, token }, data || {})) })).json(); }
  catch (e) { throw Object.assign(new Error("Can't reach your lead list."), { code: "tracker" }); }
  if (j && j.ok && !("api" in j)) throw Object.assign(new Error("Your lead list is running the old script. Update it with apps-script/Code.gs, then deploy a new version."), { code: "tracker-old" });
  if (!j || !j.ok) throw Object.assign(new Error((j && j.error) || "Your lead list didn't answer."), { code: "tracker" });
  return j;
}

// Let you know about every new company in your lead tracker
export async function tellLeads(lead) {
  if (!CFG.leadsUrl) return;
  const body = JSON.stringify(Object.assign({ ms: 99999, contact_pref: "Call", best_time: "Anytime" }, lead));
  const opts = { method: "POST", body, headers: { "Content-Type": "text/plain;charset=utf-8" } };
  try { await fetch(CFG.leadsUrl, opts); } catch (e) { try { await fetch(CFG.leadsUrl, Object.assign({ mode: "no-cors" }, opts)); } catch (x) {} }
}
