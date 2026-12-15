// Dialboard accounts: one place that talks to Firebase. The pages only call these functions.
import {
  initializeApp, getAuth, onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword,
  signOut as fbSignOut, sendEmailVerification, sendPasswordResetEmail, updateProfile, reload,
  browserLocalPersistence, browserSessionPersistence, setPersistence,
  updatePassword, reauthenticateWithCredential, EmailAuthProvider, deleteUser,
  getFirestore, doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, collection, query, where, writeBatch, serverTimestamp
} from "./vendor/firebase.js";

const CFG = window.DIALBOARD_CONFIG || {};
// Until the Firebase settings are filled in, the pages still load and say sign-in is coming soon.
export const configured = !!(CFG.firebase && CFG.firebase.apiKey && CFG.firebase.projectId);
let app = null, auth = null, db = null;
if (configured) {
  try { app = initializeApp(CFG.firebase); auth = getAuth(app); db = getFirestore(app); }
  catch (e) { console.error("Dialboard: Firebase settings in js/config.js look wrong", e); }
} else console.warn("Dialboard: add your Firebase settings to js/config.js");
const ready = () => { if (!auth) throw Object.assign(new Error("not configured"), { code: "not-configured" }); };

export const FREE_DOMAINS = ["gmail.com", "googlemail.com", "yahoo.com", "ymail.com", "rocketmail.com", "outlook.com",
  "hotmail.com", "live.com", "msn.com", "icloud.com", "me.com", "mac.com", "aol.com", "proton.me", "protonmail.com", "pm.me",
  "gmx.com", "gmx.us", "mail.com", "yandex.com", "zoho.com", "zohomail.com", "tutanota.com", "fastmail.com", "hey.com",
  "comcast.net", "att.net", "verizon.net", "sbcglobal.net", "bellsouth.net", "cox.net", "charter.net", "earthlink.net", "duck.com"];
export const RESERVED = ["login", "signup", "app", "admin", "api", "assets", "css", "js", "www", "help", "support", "about", "pricing",
  "terms", "privacy", "security", "blog", "docs", "status", "dashboard", "settings", "account", "index", "firebase", "apps-script",
  "dialboard", "getdialboard"];
export const domainOf = e => String(e || "").trim().toLowerCase().split("@")[1] || "";
export const isWorkEmail = e => /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(String(e).trim()) && !FREE_DOMAINS.includes(domainOf(e));
export const okSlug = s => /^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/.test(s) && !RESERVED.includes(s);
export const toSlug = s => String(s || "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "")
  .replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30).replace(/-+$/g, "");
export const isStaff = u => !!u && u.emailVerified && (CFG.staffEmails || []).map(x => x.toLowerCase()).includes(String(u.email).toLowerCase());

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
    "permission-denied": "You don't have access to do that.",
    "not-configured": "Sign-in opens soon. Want a demo now? Email hello@getdialboard.com.",
    "auth/invalid-api-key": "Sign-in isn't set up correctly yet. Email hello@getdialboard.com."
  })[c] || "Something went wrong. Please try again.";
}

// ── where should this person go after signing in? ──
// returns { kind: "home"|"pending"|"invite"|"join"|"setup"|"personal", slug?, ws? }
export async function whereTo() {
  const u = auth.currentUser, email = u.email.toLowerCase(), dom = domainOf(email);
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
  if (inv && inv.exists()) return { kind: "invite", slug: inv.data().slug };
  if (FREE_DOMAINS.includes(dom)) return { kind: "personal" };
  const d = await getDoc(doc(db, "domains", dom)).catch(() => null);
  if (d && d.exists()) {
    const ws = await getDoc(doc(db, "workspaces", d.data().slug)).catch(() => null);
    return { kind: "join", slug: d.data().slug, name: ws && ws.exists() ? ws.data().name : d.data().slug };
  }
  return { kind: "setup" };
}

export async function slugTaken(slug) { return (await getDoc(doc(db, "slugs", slug))).exists(); }

export async function createWorkspace({ name, slug, size }) {
  const u = auth.currentUser, dom = domainOf(u.email), b = writeBatch(db), at = serverTimestamp();
  b.set(doc(db, "workspaces", slug), { name, domain: dom, createdBy: u.uid, createdAt: at, size, approved: false });
  b.set(doc(db, "slugs", slug), { at });
  b.set(doc(db, "domains", dom), { slug });
  b.set(doc(db, "workspaces", slug, "members", u.uid), { email: u.email.toLowerCase(), name: u.displayName || "", role: "admin", status: "active", at });
  await b.commit();
  await setDoc(doc(db, "users", u.uid), { workspace: slug });
}

export async function requestJoin(slug) {
  const u = auth.currentUser;
  await setDoc(doc(db, "workspaces", slug, "members", u.uid), { email: u.email.toLowerCase(), name: u.displayName || "", role: "member", status: "pending", at: serverTimestamp() });
  await setDoc(doc(db, "users", u.uid), { workspace: slug });
}

export async function acceptInvite(slug) {
  const u = auth.currentUser;
  await setDoc(doc(db, "workspaces", slug, "members", u.uid), { email: u.email.toLowerCase(), name: u.displayName || "", role: "member", status: "active", at: serverTimestamp() });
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
  const bl = admin ? await getDoc(doc(db, "workspaces", slug, "private", "billing")).catch(() => null) : null;
  return { access: true, ws: ws.data(), me: me || { role: "admin", status: "active", email: u.email, staff: true },
    links: l && l.exists() ? l.data() : {}, billing: bl && bl.exists() ? bl.data() : null, staff };
}
export async function listMembers(slug) {
  return (await getDocs(collection(db, "workspaces", slug, "members"))).docs.map(d => Object.assign({ uid: d.id }, d.data()));
}
export const setMember = (slug, uid, patch) => updateDoc(doc(db, "workspaces", slug, "members", uid), patch);
export const removeMember = (slug, uid) => deleteDoc(doc(db, "workspaces", slug, "members", uid));
export const leave = slug => deleteDoc(doc(db, "workspaces", slug, "members", auth.currentUser.uid));
export async function listInvites(slug) {
  return (await getDocs(query(collection(db, "invites"), where("slug", "==", slug)))).docs.map(d => Object.assign({ email: d.id }, d.data()));
}
export const invite = (slug, email) => setDoc(doc(db, "invites", email.trim().toLowerCase()), { slug, invitedBy: auth.currentUser.uid, at: serverTimestamp() });
export const revokeInvite = email => deleteDoc(doc(db, "invites", email));
export const saveName = (slug, name) => updateDoc(doc(db, "workspaces", slug), { name });
export const saveLinks = (slug, links) => setDoc(doc(db, "workspaces", slug, "private", "links"), links);

// ── your own sign-in ──
async function reauth(current) {
  const u = auth.currentUser;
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

// ── staff only ──
export const approveWorkspace = slug => updateDoc(doc(db, "workspaces", slug), { approved: true });
export const saveBilling = (slug, b) => setDoc(doc(db, "workspaces", slug, "private", "billing"), b);
export async function allWorkspaces() {
  const ws = (await getDocs(collection(db, "workspaces"))).docs.map(d => Object.assign({ slug: d.id }, d.data()));
  await Promise.all(ws.map(async w => {
    const l = await getDoc(doc(db, "workspaces", w.slug, "private", "links")).catch(() => null);
    w.links = l && l.exists() ? l.data() : {};
  }));
  return ws;
}

// Let you know about every new company in your lead tracker
export async function tellLeads(lead) {
  if (!CFG.leadsUrl) return;
  const body = JSON.stringify(Object.assign({ ms: 99999, contact_pref: "Call", best_time: "Anytime" }, lead));
  const opts = { method: "POST", body, headers: { "Content-Type": "text/plain;charset=utf-8" } };
  try { await fetch(CFG.leadsUrl, opts); } catch (e) { try { await fetch(CFG.leadsUrl, Object.assign({ mode: "no-cors" }, opts)); } catch (x) {} }
}
