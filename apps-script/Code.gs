/**
 * Dialboard Leads
 * - doPost: the website's demo form saves each request here.
 * - doGet:  your private CRM page (passcode protected).
 *
 * Setup (once):
 *   1. Project Settings > Script properties > add SET_PASSCODE = the passcode you want.
 *      Optional: NOTIFY_EMAIL = where new-lead emails go (defaults to your account).
 *   2. Run setup() from the editor and approve the permissions.
 *   3. Deploy > New deployment > Web app. Execute as: Me. Who has access: Anyone.
 *   4. Paste the web app URL into LEADS_URL in the website's index.html.
 */

const LEADS_SHEET = "Leads";
const COLS = ["id", "created", "updated", "name", "company", "email", "phone", "size",
  "contact_pref", "best_time", "message", "source", "status", "follow_up", "last_contact", "activity"];
const STATUSES = ["New", "Contacted", "Demo booked", "Trial", "Won", "Lost"];
const C = {}; COLS.forEach((c, i) => C[c] = i);

// ───────────────────────── public: website form ─────────────────────────

function doPost(e) {
  let d;
  try { d = JSON.parse((e && e.postData && e.postData.contents) || "{}"); } catch (x) { return json_({ ok: false, error: "Something went wrong. Please try again." }); }
  if (d.website) return json_({ ok: true });                       // honeypot field: bots fill it, people never see it
  if (Number(d.ms) > 0 && Number(d.ms) < 2500) return json_({ ok: true }); // submitted faster than a person can type

  const lead = cleanLead_(d);
  const support = d.kind === "support";   // a message from an existing customer's account page
  if (!lead.name || !lead.company || !emailOk_(lead.email) || (!support && !phoneOk_(lead.phone)) || (support && !lead.message))
    return json_({ ok: false, error: support ? "Please write a message." : "Please fill in your name, company, a valid email and phone number." });

  // overall flood limit: 40 new requests per hour
  const cache = CacheService.getScriptCache(), hk = "lead_hr_" + Math.floor(Date.now() / 3600000);
  const n = Number(cache.get(hk) || 0);
  if (n >= 40) return json_({ ok: false, error: "We're getting a lot of requests right now. Please email hello@getdialboard.com." });
  cache.put(hk, String(n + 1), 3700);

  const lock = LockService.getScriptLock(); lock.waitLock(15000);
  let isNew = true;
  try {
    const sh = sheet_(), rows = sh.getDataRange().getValues(), now = new Date();
    // the same email again within a day updates that lead instead of adding a duplicate
    for (let i = rows.length - 1; i >= 1; i--) {
      if (String(rows[i][C.email]).replace(/^'/, "").toLowerCase() === lead.email && now - toDate_(rows[i][C.created]) < 86400000) {
        const r = rows[i];
        ["name", "company", "phone", "size", "contact_pref", "best_time", "message"].forEach(k => { if (lead[k]) r[C[k]] = safe_(lead[k]); });
        r[C.updated] = now;
        r[C.activity] = JSON.stringify(addAct_(acts_(r[C.activity]), "form", support ? "Support: " + lead.message.slice(0, 900) : "Sent the demo form again"));
        sh.getRange(i + 1, 1, 1, COLS.length).setValues([r]);
        isNew = false; break;
      }
    }
    if (isNew) {
      const row = COLS.map(() => "");
      row[C.id] = Utilities.getUuid().slice(0, 8);
      row[C.created] = now; row[C.updated] = now; row[C.status] = "New";
      ["name", "company", "email", "phone", "size", "contact_pref", "best_time", "message", "source"].forEach(k => row[C[k]] = safe_(lead[k]));
      row[C.activity] = JSON.stringify(addAct_([], "form", support ? "Support: " + lead.message.slice(0, 900) : "Requested a demo on the website"));
      sh.appendRow(row);
    }
  } finally { lock.releaseLock(); }

  if (isNew || support) notify_(lead, support);
  return json_({ ok: true });
}

// ───────────────────────── public: CRM page ─────────────────────────

function doGet() {
  if (!ownerOk_()) return HtmlService.createHtmlOutput("<p style='font-family:sans-serif;color:#888'>Nothing here.</p>").setTitle("Not found");
  return HtmlService.createHtmlOutputFromFile("crm")
    .setTitle("Dialboard Leads")
    .addMetaTag("viewport", "width=device-width, initial-scale=1, viewport-fit=cover");
}

function crmLogin(pass, remember) {
  if (!ownerOk_()) return { ok: false, error: "Sign in to the Google account that owns Dialboard Leads." };
  const p = PropertiesService.getScriptProperties(), cache = CacheService.getScriptCache();
  const fails = Number(cache.get("crm_fails") || 0);
  if (fails >= 5) return { ok: false, error: "Too many wrong tries. Wait 10 minutes." };
  const salt = p.getProperty("PASS_SALT"), hash = p.getProperty("PASS_HASH");
  if (!salt || !hash) return { ok: false, error: "No passcode set yet. Run setup() first." };
  if (passHash_(salt, pass) !== hash) {
    cache.put("crm_fails", String(fails + 1), 600);
    return { ok: false, error: "Wrong passcode." };
  }
  cache.remove("crm_fails");
  const tok = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, "");
  const toks = tokens_().filter(t => t.exp > Date.now()).slice(-9);
  toks.push({ h: hash_("tok|" + tok), exp: Date.now() + (remember ? 30 : 1) * 86400000 });
  p.setProperty("CRM_TOKENS", JSON.stringify(toks));
  return { ok: true, token: tok };
}

function crmLogout(token) {
  if (!ownerOk_()) return { ok: false, auth: true };
  const h = hash_("tok|" + token);
  PropertiesService.getScriptProperties().setProperty("CRM_TOKENS", JSON.stringify(tokens_().filter(t => t.h !== h)));
  return { ok: true };
}

function crmList(token) {
  if (!authed_(token)) return { ok: false, auth: true };
  const rows = sheet_().getDataRange().getValues().slice(1).filter(r => r[C.id]);
  return { ok: true, leads: rows.map(toLead_), statuses: STATUSES, sheetUrl: SpreadsheetApp.getActiveSpreadsheet().getUrl() };
}

/** patch: { status, follow_up ("yyyy-mm-dd" or ""), note, log } — log is a contact attempt like "Left voicemail". */
function crmSave(token, id, patch) {
  if (!authed_(token)) return { ok: false, auth: true };
  patch = patch || {};
  return withRow_(id, r => {
    const acts = acts_(r[C.activity]);
    if (patch.status !== undefined && STATUSES.indexOf(patch.status) >= 0 && patch.status !== r[C.status]) {
      addAct_(acts, "status", "Status: " + (r[C.status] || "New") + " → " + patch.status);
      r[C.status] = patch.status;
    }
    if (patch.follow_up !== undefined) {
      const f = /^\d{4}-\d{2}-\d{2}$/.test(String(patch.follow_up)) ? String(patch.follow_up) : "";
      if (f !== dayStr_(r[C.follow_up])) addAct_(acts, "follow", f ? "Follow-up set for " + f : "Follow-up cleared");
      r[C.follow_up] = f ? "'" + f : "";
    }
    if (patch.log) {
      addAct_(acts, "contact", String(patch.log).slice(0, 80));
      r[C.last_contact] = new Date();
      if ((r[C.status] || "New") === "New") { r[C.status] = "Contacted"; addAct_(acts, "status", "Status: New → Contacted"); }
    }
    if (patch.note) addAct_(acts, "note", String(patch.note).slice(0, 1000));
    if (patch.edit) ["name", "company", "email", "phone", "size", "contact_pref", "best_time"].forEach(k => {
      if (patch.edit[k] !== undefined) r[C[k]] = safe_(String(patch.edit[k]).slice(0, 200));
    });
    r[C.activity] = JSON.stringify(acts);
  });
}

/** Add a lead you found yourself (cold outreach, referral, a call-in). */
function crmAdd(token, d) {
  if (!authed_(token)) return { ok: false, auth: true };
  const lead = cleanLead_(d || {});
  if (!lead.name && !lead.company) return { ok: false, error: "Add at least a name or company." };
  const lock = LockService.getScriptLock(); lock.waitLock(15000);
  try {
    const row = COLS.map(() => ""), now = new Date();
    row[C.id] = Utilities.getUuid().slice(0, 8);
    row[C.created] = now; row[C.updated] = now; row[C.status] = "New";
    ["name", "company", "email", "phone", "size", "contact_pref", "best_time", "message"].forEach(k => row[C[k]] = safe_(lead[k]));
    row[C.source] = safe_(lead.source || "Added by you");
    row[C.activity] = JSON.stringify(addAct_([], "note", "Added by you"));
    sheet_().appendRow(row);
    return { ok: true, lead: toLead_(row) };
  } finally { lock.releaseLock(); }
}

function crmDelete(token, id) {
  if (!authed_(token)) return { ok: false, auth: true };
  const lock = LockService.getScriptLock(); lock.waitLock(15000);
  try {
    const sh = sheet_(), rows = sh.getDataRange().getValues();
    for (let i = 1; i < rows.length; i++) if (String(rows[i][C.id]) === String(id)) { sh.deleteRows(i + 1, 1); return { ok: true }; }
    return { ok: false, error: "That lead is gone already." };
  } finally { lock.releaseLock(); }
}

// ───────────────────────── run once from the editor ─────────────────────────

function setup() {
  const sh = sheet_();
  const p = PropertiesService.getScriptProperties();
  const pass = p.getProperty("SET_PASSCODE");
  if (pass) {
    if (String(pass).length < 12) throw new Error("Pick a passcode of at least 12 characters.");
    const salt = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, "");
    p.setProperty("PASS_SALT", salt);
    p.setProperty("PASS_HASH", passHash_(salt, pass));
    p.deleteProperty("SET_PASSCODE");       // the plain passcode never stays stored
    p.deleteProperty("CRM_TOKENS");         // a new passcode signs every device out
  } else if (!p.getProperty("PASS_HASH")) {
    throw new Error("Add a script property SET_PASSCODE first (Project Settings > Script properties).");
  }
  Logger.log("Ready. Leads sheet has " + (sh.getLastRow() - 1) + " leads. Now deploy as a web app.");
}

// ───────────────────────── helpers ─────────────────────────

function sheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(LEADS_SHEET);
  if (!sh) {
    sh = ss.insertSheet(LEADS_SHEET);
    sh.appendRow(COLS);
    if (sh.setFrozenRows) sh.setFrozenRows(1);
  }
  return sh;
}

function withRow_(id, fn) {
  const lock = LockService.getScriptLock(); lock.waitLock(15000);
  try {
    const sh = sheet_(), rows = sh.getDataRange().getValues();
    for (let i = 1; i < rows.length; i++) {
      if (String(rows[i][C.id]) !== String(id)) continue;
      const r = rows[i];
      while (r.length < COLS.length) r.push("");
      fn(r);
      r[C.updated] = new Date();
      sh.getRange(i + 1, 1, 1, COLS.length).setValues([r]);
      return { ok: true, lead: toLead_(r) };
    }
    return { ok: false, error: "That lead was deleted." };
  } finally { lock.releaseLock(); }
}

function toLead_(r) {
  const o = {};
  COLS.forEach((c, i) => o[c] = String(r[i] === undefined ? "" : r[i]).replace(/^'/, ""));
  o.created = toDate_(r[C.created]).getTime();
  o.updated = toDate_(r[C.updated]).getTime();
  o.last_contact = r[C.last_contact] ? toDate_(r[C.last_contact]).getTime() : 0;
  o.follow_up = dayStr_(r[C.follow_up]);
  o.status = o.status || "New";
  o.activity = acts_(r[C.activity]);
  return o;
}

function cleanLead_(d) {
  const s = (v, max) => String(v === undefined || v === null ? "" : v).replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max);
  return {
    name: s(d.name, 100), company: s(d.company, 120), email: s(d.email, 160).toLowerCase(),
    phone: s(d.phone, 40), size: s(d.size, 20), contact_pref: s(d.contact_pref, 20), best_time: s(d.best_time, 30),
    message: String(d.message || d.msg || "").replace(/\u0000/g, "").trim().slice(0, 2000),
    source: s(d.source, 300)
  };
}

function emailOk_(e) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e); }
function phoneOk_(p) { return String(p).replace(/\D/g, "").length >= 10; }

// stops a value like =HYPERLINK(...) from running as a formula when you open the spreadsheet
function safe_(v) { v = String(v === undefined || v === null ? "" : v); return /^[=+\-@]/.test(v) ? "'" + v : v; }

function acts_(v) { try { const a = JSON.parse(v || "[]"); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
function addAct_(a, kind, text) { a.push({ t: Date.now(), k: kind, x: text }); while (a.length > 150) a.shift(); return a; }

function toDate_(v) { if (v instanceof Date) return v; const t = Date.parse(v); return new Date(isNaN(t) ? 0 : t); }
function dayStr_(v) {
  if (!v) return "";
  if (v instanceof Date) return Utilities.formatDate(v, Session.getScriptTimeZone(), "yyyy-MM-dd");
  const m = String(v).replace(/^'/, "").match(/^\d{4}-\d{2}-\d{2}/);
  return m ? m[0] : "";
}

// The CRM only answers when the visitor is signed into the Google account that owns this script.
// Anonymous visitors (and anyone else's account) get nothing, even with the right passcode.
function ownerOk_() {
  try {
    const me = String(Session.getEffectiveUser().getEmail() || "").toLowerCase();
    const you = String(Session.getActiveUser().getEmail() || "").toLowerCase();
    return !!me && you === me;
  } catch (e) { return false; }
}

function tokens_() { try { return JSON.parse(PropertiesService.getScriptProperties().getProperty("CRM_TOKENS") || "[]"); } catch (e) { return []; } }
function authed_(token) {
  if (!ownerOk_()) return false;
  if (!token || String(token).length < 40) return false;
  const h = hash_("tok|" + token);
  return tokens_().some(t => t.h === h && t.exp > Date.now());
}

function hash_(s) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(s), Utilities.Charset.UTF_8)
    .map(b => ((b + 256) % 256).toString(16).padStart(2, "0")).join("");
}
// salted and stretched, so a copied hash is slow to guess
function passHash_(salt, pass) { let h = hash_(salt + "|" + String(pass || "")); for (let i = 0; i < 1500; i++) h = hash_(salt + h); return h; }

function notify_(lead, support) {
  try {
    const to = PropertiesService.getScriptProperties().getProperty("NOTIFY_EMAIL") || Session.getEffectiveUser().getEmail();
    if (!to) return;
    const url = ScriptApp.getService().getUrl();
    const lines = [
      lead.name + " · " + lead.company,
      "Phone: " + lead.phone + "   Email: " + lead.email,
      "Reps: " + (lead.size || "-") + "   Best way: " + (lead.contact_pref || "-") + "   Best time: " + (lead.best_time || "-"),
      lead.message ? "\n" + lead.message : "",
      "\nOpen your leads: " + url
    ];
    MailApp.sendEmail({ to: to, subject: (support ? "Support request: " : "New Dialboard lead: ") + lead.company, body: lines.join("\n"), replyTo: lead.email, name: "Dialboard Leads" });
  } catch (e) { /* a failed email never loses the lead: it is already saved */ }
}

function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
