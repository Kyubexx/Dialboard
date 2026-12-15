/**
 * Dialboard Leads: saves website requests in your Google Sheet, and answers getdialboard.com/admin.
 * The CRM itself is on the website now. This only keeps the data and sends the emails and texts.
 *
 * Setup (once):
 *   1. Project Settings > Script properties:
 *        FIREBASE_PROJECT = the project id in the website's js/config.js
 *        NOTIFY_EMAIL     = where new-lead emails go (optional, defaults to your account)
 *        TWILIO_SID, TWILIO_TOKEN, TWILIO_FROM = only if you want text messages
 *   2. Run setup() from the editor and approve the permissions. It also starts the daily trial reminders.
 *   3. Deploy > Web app. Execute as: Me. Who has access: Anyone.
 *      Already deployed? Deploy > Manage deployments > Edit > New version, so the address stays the same.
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
  if (d.action) return json_(staffApi_(d));                        // from getdialboard.com/admin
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

// ───────────────────────── getdialboard.com/admin ─────────────────────────

function doGet() {
  return HtmlService.createHtmlOutput('<p style="font:16px sans-serif">Your leads moved to <a target="_top" href="https://getdialboard.com/admin#leads">getdialboard.com/admin</a>.</p>').setTitle("Dialboard Leads");
}

// Every request carries the person's Dialboard sign-in. The database only answers "staffcheck" for Dialboard staff, so
// asking it with their own sign-in proves who they are. Checked again at most every 5 minutes.
function staffOk_(token) {
  token = String(token || "");
  if (token.length < 100 || token.length > 4000) return false;
  const c = CacheService.getScriptCache(), k = "staff_" + hash_(token);
  if (c.get(k)) return true;
  const project = PropertiesService.getScriptProperties().getProperty("FIREBASE_PROJECT");
  if (!project) throw new Error("Add FIREBASE_PROJECT to the script properties.");
  const r = UrlFetchApp.fetch("https://firestore.googleapis.com/v1/projects/" + encodeURIComponent(project) + "/databases/(default)/documents/staffcheck/me", { headers: { Authorization: "Bearer " + token }, muteHttpExceptions: true });
  const code = r.getResponseCode();   // 404 = allowed to look, nothing there. 403 or 401 = not staff.
  if (code !== 404 && code !== 200) return false;
  c.put(k, "1", 300);
  return true;
}

function staffApi_(d) {
  try {
    if (!staffOk_(d.token)) return { ok: false, api: 1, error: "Sign in again as Dialboard staff." };
    const out = { leads: crmList_, save: function() { return crmSave_(String(d.id || ""), d.patch); }, add: function() { return crmAdd_(d.list); }, "delete": function() { return crmDelete_(String(d.id || "")); },
      send: function() { return send_(d); }, workspaces: function() { return workspacesSave_(d.list); } }[String(d.action)];
    return Object.assign({ api: 1 }, out ? out() : { ok: false, error: "Unknown request." });
  } catch (e) { console.error(e); return { ok: false, api: 1, error: String(e.message || "The lead list had a problem.").slice(0, 200) }; }
}

function crmList_() {
  const rows = sheet_().getDataRange().getValues().slice(1).filter(r => r[C.id]);
  return { ok: true, leads: rows.map(toLead_), statuses: STATUSES, sheetUrl: SpreadsheetApp.getActiveSpreadsheet().getUrl(), sms: smsOn_() };
}

/** patch: { status, follow_up ("yyyy-mm-dd" or ""), note, log } — log is a contact attempt like "Left voicemail". */
function crmSave_(id, patch) {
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

/** Add leads you found yourself. Anyone already in the list (same email, phone or company) is skipped. */
function crmAdd_(list) {
  if (!Array.isArray(list) || !list.length) return { ok: false, error: "Nothing to add." };
  const lock = LockService.getScriptLock(); lock.waitLock(15000);
  let added = 0, skipped = 0;
  try {
    const sh = sheet_(), have = {}, key = (k, v) => { v = String(v || "").replace(/^'/, "").toLowerCase(); return k === "phone" ? v.replace(/\D/g, "").slice(-10) : v.replace(/[^a-z0-9@.]/g, ""); };
    const keys = l => ["email", "phone", "company"].map(k => key(k, l[k]) && k + ":" + key(k, l[k])).filter(Boolean);
    sh.getDataRange().getValues().slice(1).forEach(r => keys({ email: r[C.email], phone: r[C.phone], company: r[C.company] }).forEach(k => { have[k] = true; }));
    const rows = [], one = list.length === 1;
    list.slice(0, 200).forEach(x => {
      const lead = cleanLead_(x || {}), ks = keys(lead);
      if ((!lead.name && !lead.company) || ks.some(k => have[k])) { skipped++; return; }
      ks.forEach(k => { have[k] = true; });
      const row = COLS.map(() => ""), now = new Date();
      row[C.id] = Utilities.getUuid().slice(0, 8); row[C.created] = now; row[C.updated] = now; row[C.status] = "New";
      ["name", "company", "email", "phone", "size", "contact_pref", "best_time", "message"].forEach(k => row[C[k]] = safe_(lead[k]));
      row[C.source] = safe_(lead.source || "Added by you");
      row[C.activity] = JSON.stringify(addAct_([], "note", one ? "Added by you" : "Imported"));
      rows.push(row); added++;
    });
    if (one && skipped) return { ok: false, error: "That lead is already in your list." };
    if (rows.length) sh.getRange(sh.getLastRow() + 1, 1, rows.length, COLS.length).setValues(rows);
  } finally { lock.releaseLock(); }
  return Object.assign(crmList_(), { added: added, skipped: skipped });
}

function crmDelete_(id) {
  const lock = LockService.getScriptLock(); lock.waitLock(15000);
  try {
    const sh = sheet_(), rows = sh.getDataRange().getValues();
    for (let i = 1; i < rows.length; i++) if (String(rows[i][C.id]) === String(id)) { sh.deleteRows(i + 1, 1); return { ok: true }; }
    return { ok: false, error: "That lead is gone already." };
  } finally { lock.releaseLock(); }
}

// ───────────────────────── emails and texts ─────────────────────────

const FOOT = "\n\nDialboard\nhello@getdialboard.com\ngetdialboard.com";
const day_ = t => Utilities.formatDate(new Date(Number(t)), Session.getScriptTimeZone(), "EEEE, MMMM d");
const TEMPLATES = {
  approved: w => ({ subject: "Your Dialboard is approved", text: w.company + "'s Dialboard is approved, and your free trial is running until " + day_(w.until) + ".\n\nYour page: " + w.page + "\n\nWe're setting up your Operations and TV screens now and will tell you when they're ready. While you wait, you can invite your team and pick your features.\n\nReply to this email with any questions. It comes straight to us." }),
  trial_ending: w => ({ subject: "Your Dialboard trial ends " + day_(w.until), text: w.company + "'s free trial ends " + day_(w.until) + ".\n\nTo keep your boards, sales and games running without a gap, finish setup on your Billing page: " + w.page + "#billing\n\nIf it isn't right for your floor, you don't need to do anything. We'd still like to hear what was missing: just reply.", sms: "Dialboard: your free trial ends " + day_(w.until) + ". Keep it running: " + w.page + "#billing Reply STOP to stop." }),
  paid: w => ({ subject: "Payment received. Thank you!", text: "Your payment for " + w.company + "'s Dialboard went through. Stripe sent your receipt separately.\n\nYour page: " + w.page }),
  past_due: w => ({ subject: "Your Dialboard payment didn't go through", text: "The last payment for " + w.company + "'s Dialboard didn't go through. Everything keeps working until " + day_(w.until) + ".\n\nFix it here: " + w.page + "#billing\n\nThink this is a mistake? Reply and we'll sort it out.", sms: "Dialboard: your last payment didn't go through. Fix it by " + day_(w.until) + ": " + w.page + "#billing Reply STOP to stop." })
};

function send_(d) {
  const to = (Array.isArray(d.to) ? d.to : []).filter(p => p && emailOk_(String(p.email || ""))).slice(0, 200);
  if (!to.length) return { ok: false, error: "Nobody to send to." };
  let m;
  if (d.template === "custom") m = { subject: String(d.subject || "").slice(0, 140), text: String(d.text || "").slice(0, 5000), sms: "Dialboard: " + String(d.subject || "").slice(0, 120) + " Reply STOP to stop." };
  else if (Object.prototype.hasOwnProperty.call(TEMPLATES, d.template)) m = TEMPLATES[d.template]({ company: String(d.company || "Your company").slice(0, 80), page: String(d.page || "https://getdialboard.com").slice(0, 120), until: Number(d.until) || Date.now() });
  if (!m || !m.subject || !m.text) return { ok: false, error: "Add a subject and a message." };
  const left = MailApp.getRemainingDailyQuota();
  if (left < to.length) return { ok: false, error: "Google only lets this account send " + left + " more emails today." };
  return Object.assign({ ok: true }, sendAll_(to, m, d.update === true));
}
function sendAll_(to, m, update) {
  let sent = 0, failed = 0, texts = 0;
  to.forEach(p => {
    const hi = p.name ? "Hi " + String(p.name).split(" ")[0] + ",\n\n" : "";
    try { MailApp.sendEmail({ to: p.email, subject: m.subject, body: hi + m.text + FOOT + (update ? "\n\nDon't want product updates? Turn them off under Account on your Dialboard page, or reply \"stop\"." : ""), name: "Dialboard", replyTo: "hello@getdialboard.com" }); sent++; } catch (e) { console.error(e); failed++; }
    if (p.phone && m.sms && sms_(p.phone, m.sms)) texts++;
  });
  return { sent: sent, failed: failed, texts: texts };
}

// Texts go only to people who typed in their own number and asked for them.
function smsOn_() { const p = PropertiesService.getScriptProperties(); return Boolean(p.getProperty("TWILIO_SID") && p.getProperty("TWILIO_TOKEN") && p.getProperty("TWILIO_FROM")); }
function sms_(phone, text) {
  if (!smsOn_()) return false;
  let n = String(phone).replace(/[^\d+]/g, ""); if (n[0] !== "+") n = n.length === 10 ? "+1" + n : "+" + n;
  if (!/^\+\d{10,15}$/.test(n)) return false;
  const p = PropertiesService.getScriptProperties(), sid = p.getProperty("TWILIO_SID");
  try {
    const r = UrlFetchApp.fetch("https://api.twilio.com/2010-04-01/Accounts/" + encodeURIComponent(sid) + "/Messages.json", { method: "post", muteHttpExceptions: true, headers: { Authorization: "Basic " + Utilities.base64Encode(sid + ":" + p.getProperty("TWILIO_TOKEN")) }, payload: { To: n, From: p.getProperty("TWILIO_FROM"), Body: text } });
    return r.getResponseCode() < 300;
  } catch (e) { console.error(e); return false; }
}

// The admin page leaves a copy of every workspace's dates here, so trials get a reminder even on days nobody opens it.
function workspacesSave_(list) {
  const ss = SpreadsheetApp.getActiveSpreadsheet(), sh = ss.getSheetByName("Workspaces") || ss.insertSheet("Workspaces");
  const rows = (Array.isArray(list) ? list : []).slice(0, 2000).map(w => [safe_(w.slug), safe_(w.name), String(w.status || ""), Number(w.until) || 0, safe_(w.page), JSON.stringify((w.to || []).slice(0, 20))]);
  const all = [["slug", "name", "status", "until", "page", "admins"]].concat(rows);
  sh.clearContents(); sh.getRange(1, 1, all.length, 6).setValues(all);
  return { ok: true };
}
function dailyNotices() {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Workspaces"); if (!sh || sh.getLastRow() < 2) return;
  const p = PropertiesService.getScriptProperties(), done = JSON.parse(p.getProperty("REMINDED") || "{}"), now = Date.now();
  Object.keys(done).forEach(k => { if (now - done[k] > 60 * 86400000) delete done[k]; });
  sh.getDataRange().getValues().slice(1).forEach(r => {
    const until = Number(r[3]), key = r[0] + "|" + until;   // a longer trial gets its own reminder
    if (r[2] !== "trial" || done[key] || until < now || until - now > 2.5 * 86400000) return;
    let to = []; try { to = JSON.parse(r[5] || "[]"); } catch (e) {}
    if (!to.length) return;
    const s = sendAll_(to, TEMPLATES.trial_ending({ company: String(r[1]), page: String(r[4]), until: until }), false);
    if (s.sent) done[key] = now;
  });
  p.setProperty("REMINDED", JSON.stringify(done));
}

// ───────────────────────── run once from the editor ─────────────────────────

function setup() {
  const sh = sheet_(), p = PropertiesService.getScriptProperties();
  if (!p.getProperty("FIREBASE_PROJECT")) throw new Error("Add a script property FIREBASE_PROJECT first (Project Settings > Script properties).");
  ["PASS_SALT", "PASS_HASH", "CRM_TOKENS", "SET_PASSCODE"].forEach(k => p.deleteProperty(k));   // the old CRM passcode isn't used any more
  if (!ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === "dailyNotices")) ScriptApp.newTrigger("dailyNotices").timeBased().everyDays(1).atHour(9).create();
  UrlFetchApp.fetch("https://firestore.googleapis.com/", { muteHttpExceptions: true });
  Logger.log("Ready. The Leads sheet has " + (sh.getLastRow() - 1) + " leads. Emails left today: " + MailApp.getRemainingDailyQuota() + ". Now deploy a new version.");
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

function hash_(s) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(s), Utilities.Charset.UTF_8)
    .map(b => ((b + 256) % 256).toString(16).padStart(2, "0")).join("");
}
function notify_(lead, support) {
  try {
    const to = PropertiesService.getScriptProperties().getProperty("NOTIFY_EMAIL") || Session.getEffectiveUser().getEmail();
    if (!to) return;
    const url = "https://getdialboard.com/admin#leads";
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
