
const VERSION = "5.2";
const LEADS_SHEET = "Leads";
const COLS = ["id", "created", "updated", "name", "company", "email", "phone", "size",
  "contact_pref", "best_time", "message", "source", "status", "follow_up", "last_contact", "activity"];
const STATUSES = ["New", "Contacted", "Demo booked", "Trial", "Won", "Lost"];
const C = {}; COLS.forEach((c, i) => C[c] = i);


function doPost(e) {
  let d;
  try { d = JSON.parse((e && e.postData && e.postData.contents) || "{}"); } catch (x) { return json_({ ok: false, error: "Something went wrong. Please try again." }); }
  if (d.action && Object.prototype.hasOwnProperty.call(OPEN_, d.action)) {
    try { return json_(Object.assign({ api: 2 }, OPEN_[d.action](d))); } catch (e) { console.error(e); return json_({ ok: false, api: 2, error: "Something went wrong. Please try again." }); }
  }
  if (d.action) return json_(staffApi_(d));
  if (d.website) return json_({ ok: true });
  if (Number(d.ms) > 0 && Number(d.ms) < 2500) return json_({ ok: true });

  const lead = cleanLead_(d);
  const support = d.kind === "support";
  const me = support && d.token ? who_(d.token) : null; if (me && emailOk_(me.email)) lead.email = me.email;
  const said = "Support" + (me ? ": " : " (not signed in, so check it's really them): ") + lead.message.slice(0, 900);
  if (!lead.name || !lead.company || !emailOk_(lead.email) || (!support && lead.source !== "Workspace request" && !phoneOk_(lead.phone)) || (support && !lead.message))
    return json_({ ok: false, error: support ? "Please write a message." : "Please fill in your name, company, a valid email and phone number." });

  const cache = CacheService.getScriptCache(), hk = "lead_hr_" + Math.floor(Date.now() / 3600000);
  const n = Number(cache.get(hk) || 0);
  if (n >= 40) return json_({ ok: false, error: "We're getting a lot of requests right now. Please email hello@getdialboard.com." });
  cache.put(hk, String(n + 1), 3700);

  const lock = LockService.getScriptLock(); lock.waitLock(15000);
  let isNew = true;
  try {
    const sh = sheet_(), rows = sh.getDataRange().getValues(), now = new Date();
    for (let i = rows.length - 1; i >= 1; i--) {
      if (String(rows[i][C.email]).replace(/^'/, "").toLowerCase() === lead.email && now - toDate_(rows[i][C.created]) < 86400000) {
        const r = rows[i];
        const news = [];
        ["name", "company", "phone", "size", "contact_pref", "best_time", "message"].forEach(k => { const v = safe_(lead[k]), was = String(r[C[k]]); if (!lead[k] || was === String(v) || was === lead[k]) return; if (was === "") r[C[k]] = v; else news.push(k.replace("_", " ") + ": " + lead[k].slice(0, 300)); });
        r[C.updated] = now;
        r[C.activity] = JSON.stringify(addAct_(acts_(r[C.activity]), "form", support ? said : "Sent the demo form again" + (news.length ? ". Now says " + news.join(", ") : "")));
        sh.getRange(i + 1, 1, 1, COLS.length).setValues([r]);
        isNew = false; break;
      }
    }
    if (isNew) {
      const row = COLS.map(() => "");
      row[C.id] = Utilities.getUuid().slice(0, 8);
      row[C.created] = now; row[C.updated] = now; row[C.status] = "New";
      ["name", "company", "email", "phone", "size", "contact_pref", "best_time", "message", "source"].forEach(k => row[C[k]] = safe_(lead[k]));
      row[C.activity] = JSON.stringify(addAct_([], "form", support ? said : lead.source === "Workspace request" ? "Signed up and is waiting for approval" : "Requested a demo on the website"));
      sh.appendRow(row);
    }
  } finally { lock.releaseLock(); }

  if (isNew || support) notify_(lead, support, me);
  return json_({ ok: true });
}


function doGet() {
  return ContentService.createTextOutput("Dialboard Server " + VERSION + " is running. Open getdialboard.com/admin.");
}

function staffOk_(token) {
  token = String(token || "");
  if (token.length < 100 || token.length > 4000) return false;
  const c = CacheService.getScriptCache(), k = "staff_" + hash_(token);
  if (c.get(k)) return true;
  const project = PropertiesService.getScriptProperties().getProperty("FIREBASE_PROJECT");
  if (!project) throw new Error("Add FIREBASE_PROJECT to the script properties.");
  const r = UrlFetchApp.fetch("https://firestore.googleapis.com/v1/projects/" + encodeURIComponent(project) + "/databases/(default)/documents/staffcheck/me", { headers: { Authorization: "Bearer " + token }, muteHttpExceptions: true });
  const code = r.getResponseCode();
  if (code !== 404 && code !== 200) return false;
  c.put(k, "1", 300);
  return true;
}

function staffApi_(d) {
  try {
    if (!staffOk_(d.token)) return { ok: false, api: 1, error: "Sign in again as Dialboard staff." };
    const out = { leads: crmList_, save: function() { return crmSave_(String(d.id || ""), d.patch); }, add: function() { return crmAdd_(d.list); }, "delete": function() { return crmDelete_(String(d.id || "")); },
      send: function() { return send_(d); }, workspaces: function() { return workspacesSave_(d.list); }, payments: function() { return { ok: true, on: Boolean(PropertiesService.getScriptProperties().getProperty("STRIPE_KEY")), payments: payments_() }; }, devices: devicesOut_, release: release_, mail: mailState_, preview: function() { return preview_(d); } }[String(d.action)];
    return Object.assign({ api: 1 }, out ? out() : { ok: false, error: "Unknown request." }, { api: 2 });
  } catch (e) { console.error(e); return { ok: false, api: 1, error: String(e.message || "The lead list had a problem.").slice(0, 200) }; }
}

function crmList_() {
  const rows = sheet_().getDataRange().getValues().slice(1).filter(r => r[C.id]);
  return { ok: true, leads: rows.map(toLead_), statuses: STATUSES, sheetUrl: SpreadsheetApp.getActiveSpreadsheet().getUrl() };
}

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


const SITE = "https://getdialboard.com";
const day_ = t => Utilities.formatDate(new Date(Number(t)), Session.getScriptTimeZone(), "EEEE, MMMM d");
const TEMPLATES = {
  approved: w => ({ subject: "Your Dialboard is approved", pre: "Your free trial starts now.", icon: "🎉", title: "You're in.", lines: [w.company + "'s Dialboard is approved, and your free trial is running.", "We're setting up Operations and your TV link now and will tell you when they're ready. While you wait, invite your team and pick your features."], facts: [["Your page", w.page.replace("https://", "")], ["Trial runs until", day_(w.until)]], button: ["Open your Dialboard", w.page] }),
  approved_paid: w => ({ subject: "Your Dialboard is approved", pre: "One step left: your plan.", icon: "👋", title: "You're approved.", lines: [w.company + "'s Dialboard is ready to set up. Free trials are one per company, so this one starts as soon as your plan is paid.", "Your page is open now. Operations, the TVs and the rest switch on with your plan."], facts: [["Your page", w.page.replace("https://", "")]], button: ["See your plan", w.page + "#billing"] }),
  trial_ending: w => ({ subject: "Your Dialboard trial ends " + day_(w.until), pre: "Keep your boards running without a gap.", icon: "⏳", title: "Your trial ends " + day_(w.until) + ".", lines: ["To keep " + w.company + "'s boards, sales and games running without a gap, finish on your Billing page. It takes a couple of minutes.", "If it isn't right for your floor, you don't need to do anything. We'd still like to hear what was missing: just reply."], button: ["Keep Dialboard running", w.page + "#billing"] }),
  trial_ended: w => ({ subject: "Your Dialboard trial has ended", pre: "Everything you made is saved.", icon: "🔒", title: "Your free trial has ended.", lines: ["Your sales, boards and settings for " + w.company + " are all saved. Operations and your TVs are paused until you pick a plan.", "You can still sign in to see your page, your billing and to message us."], button: ["Pick up where you left off", w.page + "#billing"] }),
  ready: w => ({ subject: "Your floor is ready", pre: "Operations and your TV link are set up.", icon: "🚀", title: "Your floor is ready.", lines: ["Operations is open for " + w.company + ". Sign in, add your products and your reps, and you're running.", "On each TV, open the TV link from your page. It shows a code: approve it in Operations, under Displays."], button: ["Open your Dialboard", w.page] }),
  paid: w => ({ subject: "Payment received. Thank you!", pre: "You're all set.", icon: "💚", title: "Thank you!", lines: ["Your payment for " + w.company + "'s Dialboard went through, and everything you bought is switched on. Stripe sent your receipt separately."], button: ["Open your Dialboard", w.page] }),
  past_due: w => ({ subject: "Your Dialboard payment didn't go through", pre: "Everything keeps working for now.", icon: "💳", title: "Your payment didn't go through.", lines: ["The last payment for " + w.company + "'s Dialboard was declined. Everything keeps working until " + day_(w.until) + ".", "Think this is a mistake? Reply and we'll sort it out."], button: ["Fix your payment", w.page + "#billing"] })
};
const ACCOUNT_MAIL = {
  verify: link => ({ subject: "Confirm your email for Dialboard", pre: "One tap and you're in.", icon: "✉️", title: "Confirm your email", lines: ["Tap the button to confirm this address and finish setting up your account."], button: ["Confirm my email", link], note: "Didn't sign up for Dialboard? You can ignore this email." }),
  reset: link => ({ subject: "Reset your Dialboard password", pre: "Pick a new password.", icon: "🔑", title: "Reset your password", lines: ["Tap the button to pick a new password. The link works for one hour."], button: ["Pick a new password", link], note: "Didn't ask for this? Your password hasn't changed, and you can ignore this email." }),
  code: (code, what) => ({ subject: "Your Dialboard code: " + code, pre: "It works for 10 minutes.", icon: "🔐", title: code.slice(0, 3) + " " + code.slice(3), lines: ["Type this code " + (what === "on" ? "to turn on email codes" : what === "off" ? "to turn off email codes" : "to finish signing in") + ". It works for 10 minutes.", "Dialboard will never ask you to read this code to anyone."], note: "Wasn't you? Someone may know your password. Change it at getdialboard.com/login, under Forgot password." }),
  invite: (company, link) => ({ subject: "You're invited to " + company + "'s Dialboard", pre: "Join your team.", icon: "👋", title: "Join " + company + " on Dialboard", lines: ["You've been invited to help run " + company + "'s sales floor: the boards, the sales and the games.", "Create your account with this email address and you'll go straight in."], button: ["Join the team", link] })
};

const h_ = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const FONT = "font-family:'Plus Jakarta Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
function html_(m, hi, update) {
  const p = (t, s) => '<p style="margin:0 0 16px;' + FONT + ";font-size:16px;line-height:1.6;color:#3c3f4f;" + (s || "") + '">' + h_(t).replace(/(https:\/\/[^\s<]+[^\s<.,)])/g, '<a href="$1" style="color:#2f6bff;font-weight:700">$1</a>').replace(/\n/g, "<br>") + "</p>";
  const bar = (c, h) => '<td valign="bottom" style="padding:0 2px;vertical-align:bottom"><div style="width:6px;height:' + h + "px;border-radius:3px;background:" + c + ';font-size:0;line-height:0">&nbsp;</div></td>';
  const facts = (m.facts || []).length ? '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 22px;background:#f4f4f8;border-radius:16px">' + m.facts.map(f => '<tr><td style="padding:12px 18px;' + FONT + ';font-size:14px;color:#5d6072">' + h_(f[0]) + '</td><td align="right" style="padding:12px 18px;' + FONT + ';font-size:15px;font-weight:700;color:#101018">' + h_(f[1]) + "</td></tr>").join("") + "</table>" : "";
  const btn = m.button ? '<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 24px"><tr><td bgcolor="#101018" style="border-radius:99px"><a href="' + h_(m.button[1]) + '" style="display:inline-block;padding:16px 30px;' + FONT + ';font-size:16px;font-weight:800;color:#ffffff;text-decoration:none;border-radius:99px">' + h_(m.button[0]) + "</a></td></tr></table>" : "";
  return '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>' + h_(m.subject) + '</title></head><body style="margin:0;padding:0;background:#ececf3">' +
    '<div style="display:none;max-height:0;overflow:hidden;opacity:0">' + h_(m.pre || "") + "&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;</div>" +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#ececf3"><tr><td align="center" style="padding:28px 14px">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:28px;overflow:hidden">' +
    '<tr><td bgcolor="#101018" style="padding:26px 34px;background:#101018"><table role="presentation" cellpadding="0" cellspacing="0"><tr>' + bar("#2f6bff", 15) + bar("#ff3d8b", 26) + bar("#b8ee2c", 20) + '<td style="padding-left:12px;' + FONT + ';font-size:21px;font-weight:800;letter-spacing:-.6px;color:#ffffff"><a href="' + SITE + '" style="color:#ffffff;text-decoration:none">Dialboard</a></td></tr></table></td></tr>' +
    '<tr><td style="font-size:0;line-height:0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td height="5" bgcolor="#2f6bff" width="34%">&nbsp;</td><td height="5" bgcolor="#ff3d8b" width="33%">&nbsp;</td><td height="5" bgcolor="#b8ee2c" width="33%">&nbsp;</td></tr></table></td></tr>' +
    '<tr><td style="padding:34px 34px 12px">' + (m.icon ? '<div style="font-size:38px;line-height:1;margin:0 0 14px">' + m.icon + "</div>" : "") +
    '<h1 style="margin:0 0 16px;' + FONT + ';font-size:29px;line-height:1.15;letter-spacing:-1px;font-weight:800;color:#101018">' + h_(m.title) + "</h1>" + (hi ? p(hi) : "") + m.lines.map(x => p(x)).join("") + facts + btn + (m.note ? p(m.note, "font-size:14px;color:#777a8c") : "") + "</td></tr>" +
    '<tr><td style="padding:20px 34px 30px;border-top:1px solid #ececf3;' + FONT + ';font-size:13px;line-height:1.6;color:#8a8d9f">Questions? Reply to this email or write to <a href="mailto:hello@getdialboard.com" style="color:#5d6072">hello@getdialboard.com</a>.<br>Dialboard, sales-floor software · <a href="' + SITE + '" style="color:#5d6072">getdialboard.com</a>' +
    (update ? '<br>Don\'t want product updates? Turn them off under Account on your Dialboard page, or reply "stop".' : "") + "</td></tr></table></td></tr></table></body></html>";
}
function text_(m, hi, update) {
  return (hi ? hi + "\n\n" : "") + m.lines.join("\n\n") + ((m.facts || []).length ? "\n\n" + m.facts.map(f => f[0] + ": " + f[1]).join("\n") : "") + (m.button ? "\n\n" + m.button[0] + ": " + m.button[1] : "") + (m.note ? "\n\n" + m.note : "") +
    "\n\nDialboard\nhello@getdialboard.com\ngetdialboard.com" + (update ? "\n\nDon't want product updates? Turn them off under Account on your Dialboard page, or reply \"stop\"." : "");
}
function mail_(to, m, o) {
  o = o || {}; const hi = o.name ? "Hi " + String(o.name).split(" ")[0] + "," : "";
  const x = { to: to, subject: m.subject, body: text_(m, hi, o.update), htmlBody: html_(m, hi, o.update), name: o.from || "Dialboard", replyTo: o.replyTo || "hello@getdialboard.com" };
  if (!o.code && gmailRoom_() > 0) {
    try { gmailSend_(x); return; } catch (e) { console.error("Gmail: " + (e.message || e)); CacheService.getScriptCache().put("gmail_off", "1", 600); }
  }
  if (!o.code && MailApp.getRemainingDailyQuota() <= 10) throw new Error("No emails left today.");
  MailApp.sendEmail(x);
}

const GMAIL_DAY = 300;
function gmailUsed_() { let v = null; try { v = JSON.parse(PropertiesService.getScriptProperties().getProperty("GMAIL_USED") || "null"); } catch (e) {} const d = Math.floor(Date.now() / 86400000); return v && v.d === d ? v : { d: d, n: 0 }; }
function gmailRoom_() { return typeof Gmail === "undefined" || CacheService.getScriptCache().get("gmail_off") ? 0 : Math.max(0, GMAIL_DAY - gmailUsed_().n); }
function gmailSend_(x) {
  const one = v => String(v).replace(/[\r\n]+/g, " ").trim(), b64 = t => Utilities.base64Encode(t, Utilities.Charset.UTF_8), wrap = t => b64(t).replace(/.{76}/g, "$&\r\n");
  const word = v => { const l = Array.from(one(v)), out = []; for (let i = 0; i < l.length; i += 10) out.push("=?UTF-8?B?" + b64(l.slice(i, i + 10).join("")) + "?="); return out.join("\r\n "); };
  const cut = "dialboard_" + Utilities.getUuid().replace(/-/g, ""), part = (type, t) => "--" + cut + "\r\nContent-Type: " + type + "; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n" + wrap(t) + "\r\n";
  const raw = ["From: " + word(x.name) + " <" + Session.getEffectiveUser().getEmail() + ">", "To: " + one(x.to), "Reply-To: " + one(x.replyTo), "Subject: " + word(x.subject), "MIME-Version: 1.0", 'Content-Type: multipart/alternative; boundary="' + cut + '"', ""].join("\r\n") + "\r\n" + part("text/plain", x.body) + part("text/html", x.htmlBody) + "--" + cut + "--";
  Gmail.Users.Messages.send({ raw: Utilities.base64EncodeWebSafe(raw, Utilities.Charset.UTF_8) }, "me");
  const u = gmailUsed_(); u.n++; PropertiesService.getScriptProperties().setProperty("GMAIL_USED", JSON.stringify(u));
}
const own_ = () => PropertiesService.getScriptProperties().getProperty("NOTIFY_EMAIL") || Session.getEffectiveUser().getEmail();

function build_(d) {
  if (d.template === "custom") {
    const s = String(d.subject || "").trim().slice(0, 140), t = String(d.text || "").trim().slice(0, 5000), b = Array.isArray(d.button) && d.button[0] && /^https:\/\/[^\s"<>]+$/.test(String(d.button[1])) ? [String(d.button[0]).slice(0, 40), String(d.button[1]).slice(0, 300)] : null;
    return s && t ? { subject: s, title: String(d.title || s).slice(0, 140), lines: t.split(/\n{2,}/), button: b } : null;
  }
  return Object.prototype.hasOwnProperty.call(TEMPLATES, d.template) ? TEMPLATES[d.template]({ company: plain_(d.company, 80) || "Your company", page: String(d.page || SITE).slice(0, 120), until: Number(d.until) || Date.now() }) : null;
}
function preview_(d) { const m = build_(d); return m ? { ok: true, html: html_(m, "Hi Sam,", d.update === true) } : { ok: false, error: "Add a subject and a message." }; }
function send_(d) {
  const to = (Array.isArray(d.to) ? d.to : []).filter(p => p && emailOk_(String(p.email || ""))).slice(0, 200);
  if (!to.length) return { ok: false, error: "Nobody to send to." };
  const m = build_(d); if (!m) return { ok: false, error: "Add a subject and a message." };
  const left = room_(10);
  if (left < to.length) return { ok: false, error: "Google only lets this account send " + left + " more emails today." };
  const r = sendAll_(to, m, d.update === true);
  return r.sent ? Object.assign({ ok: true }, r) : { ok: false, error: "Google didn't accept the email: " + r.why };
}
function sendAll_(to, m, update) {
  let sent = 0, failed = 0, why = "";
  to.forEach(p => { try { mail_(p.email, m, { name: p.name, update: update }); sent++; } catch (e) { console.error(e); failed++; why = String(e.message || e).slice(0, 160); } });
  return { sent: sent, failed: failed, why: why };
}

const OPEN_ = { auth_email: authEmail_, invite: inviteMail_, later: later_, device: device_, download: download_, plan: planApi_, step: step_ };
const P_ = k => PropertiesService.getScriptProperties().getProperty(k) || "";
function few_(key, max, secs) {
  const c = CacheService.getScriptCache(), k = "few_" + hash_(key).slice(0, 40), n = Number(c.get(k) || 0); if (n >= max) return false;
  c.put(k, String(n + 1), Math.min(secs, 21600)); return true;
}
const KEEP_FOR_CODES = 25, room_ = keep => gmailRoom_() + Math.max(0, MailApp.getRemainingDailyQuota() - keep), mailLeft_ = keep => room_(keep) > 0;
const plain_ = (v, max) => String(v == null ? "" : v).replace(/[a-z][a-z0-9+.-]*:\/\/|www\./gi, "").replace(/[\/\\\r\n]+/g, " ").trim().slice(0, max);
function dbAs_(token, path) {
  token = String(token || ""); if (token.length < 100 || token.length > 4000 || !/^[\w.-]+$/.test(token)) return null;
  const r = UrlFetchApp.fetch("https://firestore.googleapis.com/v1/projects/" + encodeURIComponent(P_("FIREBASE_PROJECT")) + "/databases/(default)/documents/" + path, { headers: { Authorization: "Bearer " + token }, muteHttpExceptions: true });
  return r.getResponseCode() === 200 ? JSON.parse(r.getContentText()).fields || {} : null;
}
function idkit_(what, body) {
  const p = P_("FIREBASE_PROJECT"), r = UrlFetchApp.fetch("https://identitytoolkit.googleapis.com/v1/" + what.replace("{p}", "projects/" + encodeURIComponent(p)), { method: "post", contentType: "application/json", payload: JSON.stringify(body), headers: { Authorization: "Bearer " + ScriptApp.getOAuthToken(), "x-goog-user-project": p }, muteHttpExceptions: true });
  let j = {}; try { j = JSON.parse(r.getContentText()); } catch (e) {}
  return { code: r.getResponseCode(), body: j, error: j.error ? String(j.error.message || "") : "" };
}
function authEmail_(d) {
  const reset = d.kind === "reset"; let email = String(d.email || "").trim().toLowerCase(), name = "";
  if (!reset) {
    const u = idkit_("accounts:lookup", { idToken: String(d.token || "") }), a = (u.body.users || [])[0]; if (!a) return { ok: false, off: true };
    email = String(a.email || "").toLowerCase(); name = a.displayName || ""; if (a.emailVerified) return { ok: true };
  }
  if (!emailOk_(email)) return { ok: false, error: "That email doesn't look right." };
  if (!mailLeft_(KEEP_FOR_CODES) || !few_("auth|all", 40, 3600)) return { ok: false, off: true, full: true };
  if (!few_("auth|" + email, 4, 3600)) return reset ? { ok: true } : { ok: false, error: "We've sent a few already. Check your spam folder, or try again in an hour." };
  const r = idkit_("{p}/accounts:sendOobCode", { requestType: reset ? "PASSWORD_RESET" : "VERIFY_EMAIL", email: email, returnOobLink: true });
  if (/EMAIL_NOT_FOUND|USER_NOT_FOUND/.test(r.error)) return { ok: true };
  const code = (/[?&]oobCode=([^&]+)/.exec(String(r.body.oobLink || "")) || [])[1]; if (r.code !== 200 || !code) { console.error("Account email: " + r.code + " " + r.error); return { ok: false, off: true }; }
  mail_(email, ACCOUNT_MAIL[reset ? "reset" : "verify"](SITE + "/verify?mode=" + (reset ? "resetPassword" : "verifyEmail") + "&oobCode=" + code), { name: name });
  return { ok: true };
}
function who_(token) {
  token = String(token || ""); if (token.length < 100 || token.length > 4000 || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(token)) return null;
  let p; try { let b = token.split(".")[1]; while (b.length % 4) b += "="; p = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(b)).getDataAsString()); } catch (e) { return null; }
  const uid = String(p.user_id || p.sub || ""), t = String(p.auth_time || ""); if (!/^[\w-]{6,128}$/.test(uid) || !/^\d{9,12}$/.test(t)) return null;
  const r = UrlFetchApp.fetch("https://firestore.googleapis.com/v1/projects/" + encodeURIComponent(P_("FIREBASE_PROJECT")) + "/databases/(default)/documents/twostep/" + uid, { headers: { Authorization: "Bearer " + token }, muteHttpExceptions: true }), code = r.getResponseCode();
  if (code !== 200 && code !== 404) return null;
  const f = code === 200 ? JSON.parse(r.getContentText()).fields || {} : {}, on = (f.on || {}).booleanValue === true, ok = ((f.ok || {}).mapValue || {}).fields || {};
  return { uid: uid, t: t, on: on, passed: on && Date.parse((ok[t] || {}).timestampValue || 0) > Date.now(), email: on && str_(f.email) || String(p.email || "").toLowerCase() };
}
const STEP_DAYS = 30;
function stepPass_(me, turnOn) {
  const was = turnOn ? {} : db_("get", "twostep/" + me.uid) || {}, ok = ((was.ok || {}).mapValue || {}).fields || {}, until = k => Date.parse(ok[k].timestampValue || 0), keep = {};
  Object.keys(ok).filter(k => until(k) > Date.now()).sort((a, b) => until(b) - until(a)).slice(0, 19).forEach(k => { keep[k] = ok[k]; });
  keep[me.t] = V_(new Date(Date.now() + STEP_DAYS * 86400000));
  db_("patch", "twostep/" + me.uid, { fields: { on: { booleanValue: true }, email: V_(me.email), ok: { mapValue: { fields: keep } } } });
}
function step_(d) {
  const me = who_(d.token), what = ["on", "off"].indexOf(d.for) >= 0 ? d.for : "in"; if (!me) return { ok: false, error: "Sign in again, then try once more." };
  if (d.do === "state") { db_("get", "twostep/" + me.uid); return { ok: true, on: me.on, passed: me.passed, to: me.email }; }
  if (d.do === "carry") {
    const old = who_(d.old); if (!old || old.uid !== me.uid || !old.passed) return { ok: false, error: "Sign in again." };
    const lock = LockService.getScriptLock(); lock.waitLock(15000); try { stepPass_(me); } finally { lock.releaseLock(); } return { ok: true };
  }
  if (what === "in" ? !me.on || me.passed : what === "on" ? me.on : !me.on) return { ok: true, done: true };
  if (what === "off" && !me.passed) return { ok: false, error: "Sign in again, then try once more." };
  const c = CacheService.getScriptCache(), key = "step_" + hash_(me.uid + "|" + me.t + "|" + what).slice(0, 40), lock = LockService.getScriptLock(); lock.waitLock(15000);
  try {
    let had = null; try { had = JSON.parse(c.get(key) || "null"); } catch (e) {}
    if (d.do === "send") {
      if (had && Date.now() - had.at < 45000) return { ok: true, to: me.email };
      if (MailApp.getRemainingDailyQuota() < 1) return { ok: false, error: "We can't send codes right now. Write to hello@getdialboard.com and we'll help." };
      if (!few_("stepmail|" + me.uid, 6, 3600)) return { ok: false, error: "We've sent a few codes already. Check your spam folder, or try again in an hour." };
      const code = ("00000" + parseInt(hash_(Utilities.getUuid() + Utilities.getUuid()).slice(0, 12), 16) % 1000000).slice(-6);
      mail_(me.email, ACCOUNT_MAIL.code(code, what), { code: true }); c.put(key, JSON.stringify({ h: hash_(me.uid + "|" + code), n: 0, at: Date.now() }), 600);
      return { ok: true, to: me.email };
    }
    if (d.do !== "check") return { ok: false, error: "Unknown request." };
    if (!had || Date.now() - had.at > 600000) return { ok: false, again: true, error: "That code has expired. Send a new one." };
    if (!few_("steptry|" + me.uid, 20, 3600)) return { ok: false, error: "Too many tries. Wait an hour and try again." };
    if (hash_(me.uid + "|" + String(d.code || "").replace(/\D/g, "")) !== had.h) {
      had.n++; if (had.n >= 5) c.remove(key); else c.put(key, JSON.stringify(had), 600);
      return had.n >= 5 ? { ok: false, again: true, error: "Too many wrong codes. Send a new one." } : { ok: false, error: "That code isn't right. Check the newest email." };
    }
    if (what === "off") db_("delete", "twostep/" + me.uid); else stepPass_(me, what === "on");
    c.remove(key); return { ok: true, done: true };
  } finally { lock.releaseLock(); }
}
function inviteMail_(d) {
  const email = String(d.email || "").trim().toLowerCase(), ws = String(d.ws || "").toLowerCase(); if (!emailOk_(email) || !/^[a-z0-9-]{3,30}$/.test(ws)) return { ok: false };
  const inv = dbAs_(d.token, "invites/" + encodeURIComponent(email)), w = dbAs_(d.token, "workspaces/" + ws);
  if (!inv || !w || (inv.slug || {}).stringValue !== ws || (w.approved || {}).booleanValue !== true) return { ok: false };
  if (!few_("inv|" + email, 2, 21600) || !few_("invws|" + ws, 40, 86400) || !mailLeft_(KEEP_FOR_CODES + 15)) return { ok: false };
  mail_(email, ACCOUNT_MAIL.invite(plain_((w.name || {}).stringValue, 80) || ws, SITE + "/login#signup")); return { ok: true };
}

const DEV_COLS = ["at", "workspace", "email", "fingerprint", "browser_id", "details", "repeat_of"];
function devSheet_() { const ss = SpreadsheetApp.getActiveSpreadsheet(); let sh = ss.getSheetByName("Devices"); if (!sh) { sh = ss.insertSheet("Devices"); sh.appendRow(DEV_COLS); if (sh.setFrozenRows) sh.setFrozenRows(1); } return sh; }
const WAIT_COLS = ["at", "uid", "email", "name", "company", "size", "sent"];
function waitSheet_() { const ss = SpreadsheetApp.getActiveSpreadsheet(); let sh = ss.getSheetByName("Waiting"); if (!sh) { sh = ss.insertSheet("Waiting"); sh.appendRow(WAIT_COLS); } return sh; }
function waitRows_() { return waitSheet_().getDataRange().getValues().slice(1).map((r, i) => ({ row: i + 2, at: toDate_(r[0]).getTime(), uid: String(r[1]), email: String(r[2]), name: String(r[3]).replace(/^'/, ""), company: String(r[4]).replace(/^'/, ""), size: String(r[5]).replace(/^'/, ""), sent: String(r[6] || "") })).filter(x => x.uid); }
function later_(d) {
  const u = idkit_("accounts:lookup", { idToken: String(d.token || "") }), a = (u.body.users || [])[0]; if (!a || !a.localId) return { ok: false, error: "Sign in again, then try once more." };
  if (a.emailVerified) return { ok: true, waiting: false };
  const lock = LockService.getScriptLock(); lock.waitLock(15000);
  try {
    const sh = waitSheet_(), all = waitRows_(), had = all.filter(x => x.uid === String(a.localId) && !x.sent)[0];
    if (d.save !== true) return { ok: true, waiting: Boolean(had), company: had ? had.company : "", size: had ? had.size : "" };
    const company = plain_(d.company, 80), size = plain_(d.size, 20);
    if (had) { if (company) sh.getRange(had.row, 5, 1, 2).setValues([[safe_(company), safe_(size)]]); return { ok: true, waiting: true, company: company || had.company, size: size || had.size }; }
    if (all.filter(x => !x.sent).length >= 300 || !few_("later|all", 60, 3600)) return { ok: false, error: "We're getting a lot of sign-ups right now. Try again in an hour." };
    sh.appendRow([new Date(), String(a.localId), safe_(String(a.email || "").toLowerCase()), safe_(plain_(a.displayName, 80)), safe_(company), safe_(size), ""]);
    return { ok: true, waiting: true, company: company, size: size };
  } finally { lock.releaseLock(); }
}
function mailState_() { return { ok: true, v: VERSION, full: !mailLeft_(KEEP_FOR_CODES), waiting: waitRows_().filter(x => !x.sent).map(x => ({ at: x.at, email: x.email, name: x.name, company: x.company, size: x.size })) }; }
function sendWaiting_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet(); if (!ss.getSheetByName("Waiting") || !mailLeft_(KEEP_FOR_CODES + 10)) return;
  const lock = LockService.getScriptLock(); if (!lock.tryLock(5000)) return;
  try {
    const sh = waitSheet_(), old = waitRows_().filter(x => x.sent && Date.now() - x.at > 30 * 86400000).map(x => x.row).reverse(); old.forEach(n => sh.deleteRow(n));
    waitRows_().filter(x => !x.sent).slice(0, 20).forEach(x => {
      if (!mailLeft_(KEEP_FOR_CODES + 10)) return; const mark = v => sh.getRange(x.row, 7).setValue(v);
      const u = idkit_("{p}/accounts:lookup", { localId: [x.uid] }), a = (u.body.users || [])[0]; if (u.code !== 200) return; if (!a) return mark("gone"); if (a.emailVerified) return mark("confirmed");
      const r = idkit_("{p}/accounts:sendOobCode", { requestType: "VERIFY_EMAIL", email: a.email, returnOobLink: true }), code = (/[?&]oobCode=([^&]+)/.exec(String(r.body.oobLink || "")) || [])[1]; if (r.code !== 200 || !code) return;
      try { mail_(a.email, ACCOUNT_MAIL.verify(SITE + "/verify?mode=verifyEmail&oobCode=" + code), { name: a.displayName || "" }); mark(new Date().toISOString()); } catch (e) { console.error(e); }
    });
  } finally { lock.releaseLock(); }
}
function device_(d) {
  const hex = v => { v = String(v || ""); return /^[a-f0-9]{16,64}$/.test(v) ? v : ""; }, fp = hex(d.fp), id = hex(d.id), email = String(d.email || "").trim().toLowerCase().slice(0, 160), ws = String(d.ws || "").toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 30);
  if (!few_("dev|" + (id || fp || email), 20, 3600) || !few_("dev|all", 300, 3600)) return { ok: true, repeat: false };
  const lock = LockService.getScriptLock(); lock.waitLock(15000);
  try {
    const sh = devSheet_(), rows = sh.getDataRange().getValues().slice(1), hit = rows.filter(r => String(r[2]).toLowerCase() !== email && ((id && String(r[4]) === id) || (fp && String(r[3]) === fp)))[0];
    if (d.save === true && ws && !rows.some(r => String(r[1]) === ws)) {
      let info = {}; try { info = JSON.parse(String(d.info || "{}").slice(0, 1500)); } catch (e) {}
      sh.appendRow([new Date(), ws, safe_(email), fp || "none", id || "none", safe_(Object.keys(info).slice(0, 14).map(k => k + ": " + String(info[k]).slice(0, 120)).join(" · ")), hit ? String(hit[1]) : ""]);
    }
    return { ok: true, repeat: Boolean(hit) };
  } finally { lock.releaseLock(); }
}
function devicesOut_() { return { ok: true, devices: devSheet_().getDataRange().getValues().slice(1).filter(r => r[1]).map(r => ({ at: toDate_(r[0]).getTime(), ws: String(r[1]), email: String(r[2]), fp: String(r[3]).slice(0, 12), info: String(r[5]), repeat: String(r[6] || "") })) }; }

function download_(d) {
  const kind = d.kind === "android" ? "android" : "extension", ws = String(d.ws || "").toLowerCase(); if (!/^[a-z0-9-]{3,30}$/.test(ws)) return { ok: false, error: "Open Downloads from your Dialboard page." };
  if (!staffOk_(d.token)) {
    const a = dbAs_(d.token, "workspaces/" + ws + "/private/access");
    if (!a) return { ok: false, error: "Sign in again, then try the download." };
    const has = ((a.addons || {}).arrayValue || {}).values || [];
    if ((a.status || {}).stringValue !== "active" || !has.some(v => v.stringValue === kind)) return { ok: false, error: "This comes with a paid plan that includes it." };
  }
  let all; try { all = JSON.parse(HtmlService.createHtmlOutputFromFile("Downloads").getContent()); } catch (e) { return { ok: false, error: "It isn't ready yet. Message us and we'll send it." }; }
  return all[kind] ? { ok: true, file: all[kind] } : { ok: false, error: "It isn't ready yet. Message us and we'll send it." };
}

function release_() {
  let all; try { all = JSON.parse(HtmlService.createHtmlOutputFromFile("Downloads").getContent()); } catch (e) { return { ok: false, error: "Add the Downloads file to the Dialboard Server first." }; }
  return { ok: true, version: VERSION, app: all.app || null, extension: all.extension || null, android: all.android || null };
}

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
    const until = Number(r[3]), key = r[0] + "|" + until;
    const over = until < now && now - until < 3 * 86400000, soon = until > now && until - now <= 2.5 * 86400000, tag = key + (over ? "|over" : "");
    if (r[2] !== "trial" || done[tag] || !(over || soon)) return;
    let to = []; try { to = JSON.parse(r[5] || "[]"); } catch (e) {}
    if (!to.length) return;
    const s = sendAll_(to, TEMPLATES[over ? "trial_ended" : "trial_ending"]({ company: String(r[1]), page: String(r[4]), until: until }), false);
    if (s.sent) done[tag] = now;
  });
  p.setProperty("REMINDED", JSON.stringify(done));
}

const SELLS = { plan: { name: "Dialboard", cents: 4900 }, extension: { name: "Dialboard Sideboard", cents: 1900 }, android: { name: "Dialboard Companion", cents: 900 } };
const GRACE_DAYS = 7;
const kind_ = n => /side ?b(oard|ar)|chrome/i.test(n) ? "extension" : /mobile|android/i.test(n) ? "android" : /dialboard/i.test(n) ? "plan" : "";
const planName_ = a => a.indexOf("extension") >= 0 ? (a.indexOf("android") >= 0 ? "Dialboard Complete" : "Dialboard + Sideboard") : a.indexOf("android") >= 0 ? "Dialboard + Companion" : "Dialboard";
const usd_ = c => "$" + (c % 100 ? (c / 100).toFixed(2) : String(c / 100));
const slugOk_ = s => /^[a-z0-9-]{3,30}$/.test(s);
const uniq_ = a => a.filter((x, i) => x && a.indexOf(x) === i).sort();

function stripe_(method, path, params, idem) {
  const key = P_("STRIPE_KEY"); if (!key) throw new Error("Add STRIPE_KEY to the script properties.");
  const o = { method: method, headers: { Authorization: "Bearer " + key }, muteHttpExceptions: true }; if (params) o.payload = params; if (idem) o.headers["Idempotency-Key"] = idem;
  const r = UrlFetchApp.fetch("https://api.stripe.com/v1/" + path, o); let j = {}; try { j = JSON.parse(r.getContentText()); } catch (e) {}
  const code = r.getResponseCode(); if (code === 401) throw new Error("Stripe didn't accept the key. Check STRIPE_KEY.");
  if (code === 403) throw new Error("The Stripe key is missing a permission: " + String((j.error || {}).message || "").slice(0, 160));
  return { ok: code === 200, code: code, body: j, error: String((j.error || {}).message || "") };
}

function db_(method, path, body) {
  const p = P_("FIREBASE_PROJECT"), o = { method: method, headers: { Authorization: "Bearer " + ScriptApp.getOAuthToken(), "x-goog-user-project": p }, muteHttpExceptions: true }; if (body) { o.contentType = "application/json"; o.payload = JSON.stringify(body); }
  const r = UrlFetchApp.fetch("https://firestore.googleapis.com/v1/projects/" + encodeURIComponent(p) + "/databases/(default)/documents/" + path, o), code = r.getResponseCode();
  if (code === 404) return null; if (code !== 200) throw new Error("The database said no (" + code + "). Paste the new appsscript.json, then run setup again.");
  return JSON.parse(r.getContentText()).fields || {};
}
const V_ = v => Array.isArray(v) ? { arrayValue: { values: v.map(x => ({ stringValue: x })) } } : v instanceof Date || (v && v.toISOString) ? { timestampValue: v.toISOString() } : { stringValue: String(v) };
function dbSet_(path, o) { const f = {}, k = Object.keys(o); k.forEach(x => { f[x] = V_(o[x]); }); db_("patch", path + "?" + k.map(x => "updateMask.fieldPaths=" + x).join("&"), { fields: f }); }
const str_ = f => (f || {}).stringValue || "", list_ = f => (((f || {}).arrayValue || {}).values || []).map(v => v.stringValue);
function company_(slug) {
  const w = slugOk_(slug) ? db_("get", "workspaces/" + slug) : null; if (!w) return { no: "gone", name: slug };
  const base = { slug: slug, name: str_(w.name) || slug, page: SITE + "/" + (str_(w.address) || slug) }, a = (w.approved || {}).booleanValue === true ? db_("get", "workspaces/" + slug + "/private/access") : null;
  return a ? Object.assign(base, { status: str_(a.status), addons: list_(a.addons) }) : Object.assign(base, { no: "waiting" });
}
function setAccess_(slug, o) { dbSet_("workspaces/" + slug + "/private/access", Object.assign({ at: new Date() }, o)); }
function setBilling_(slug, o) { dbSet_("workspaces/" + slug + "/private/billing", o); }

const BILL_COLS = ["workspace", "subscription", "customer", "email", "status", "add_ons", "total", "renews", "updated"];
function billSheet_() { const ss = SpreadsheetApp.getActiveSpreadsheet(); let sh = ss.getSheetByName("Billing"); if (!sh) { sh = ss.insertSheet("Billing"); sh.appendRow(BILL_COLS); if (sh.setFrozenRows) sh.setFrozenRows(1); } return sh; }
function billRows_() { return billSheet_().getDataRange().getValues().slice(1).map((r, i) => ({ n: i + 2, slug: String(r[0]), sub: String(r[1]), customer: String(r[2]), email: String(r[3]), st: String(r[4]), gave: String(r[5]).split(",").filter(Boolean), total: Number(r[6]) || 0, renews: Number(r[7]) || 0 })).filter(r => r.slug && r.sub); }
function saveRow_(r) { const sh = billSheet_(), v = [[r.slug, r.sub, r.customer, safe_(r.email), r.st, r.gave.join(","), r.total, r.renews, new Date()]]; if (!r.n) r.n = sh.getLastRow() + 1; sh.getRange(r.n, 1, 1, v[0].length).setValues(v); }
const liveRow_ = slug => billRows_().filter(r => r.slug === slug && r.st !== "canceled").pop() || null;

function sub_(s) {
  const items = ((s.items || {}).data || []).map(i => ({ id: i.id, price: i.price || {}, n: i.quantity || 1, from: i.current_period_start || s.current_period_start, to: i.current_period_end || s.current_period_end })), md = s.metadata || {}, now = Date.now() / 1000;
  const names = prices_().byProduct; items.forEach(i => { i.kind = names[i.price.product] || kind_(String(i.price.nickname || "")) || ({ 1900: "extension", 900: "android" }[i.price.unit_amount] || "plan"); });
  const to = Math.max.apply(null, items.map(i => i.to || 0).concat(0)), from = Math.max.apply(null, items.map(i => i.from || 0).concat(0)), drops = {}, holds = {};
  ["extension", "android"].forEach(k => { if (Number(md["drop_" + k]) > now) drops[k] = Number(md["drop_" + k]); if (md["hold_" + k]) holds[k] = md["hold_" + k]; });
  const has = uniq_(items.map(i => i.kind).filter(k => k !== "plan"));
  return { id: s.id, customer: typeof s.customer === "string" ? s.customer : (s.customer || {}).id, st: { active: "active", trialing: "active", past_due: "past_due", unpaid: "past_due", paused: "past_due", canceled: "canceled", incomplete_expired: "canceled" }[s.status] || "", items: items, has: has, drops: drops, holds: holds,
    addons: uniq_(has.filter(k => !holds[k]).concat(Object.keys(drops))), total: items.reduce((t, i) => t + (Number(i.price.unit_amount) || 0) * i.n, 0), from: from, to: to, ends: s.cancel_at || (s.cancel_at_period_end ? to : 0) };
}
function prices_() {
  if (prices_.got) return prices_.got; const c = CacheService.getScriptCache(), had = c.get("prices"); if (had) return prices_.got = JSON.parse(had);
  const out = { byProduct: {}, monthly: {} }, pr = stripe_("get", "products?limit=100"), r = stripe_("get", "prices?limit=100&active=true&type=recurring"); if (!pr.ok || !r.ok) throw new Error("Couldn't read your products in Stripe. " + (pr.error || r.error));
  const live = {}; (pr.body.data || []).forEach(p => { out.byProduct[p.id] = kind_(String(p.name)); live[p.id] = p.active !== false && !/\+|complete/i.test(p.name); });
  (r.body.data || []).forEach(p => { const k = out.byProduct[p.product]; if (k && live[p.product] && p.unit_amount === SELLS[k].cents && (p.recurring || {}).interval === "month") out.monthly[k] = p.id; });
  c.put("prices", JSON.stringify(out), 3600); return prices_.got = out;
}

function payments_() {
  if (!P_("STRIPE_KEY")) return [];
  const r = stripe_("get", "checkout/sessions?limit=100&status=complete&expand%5B%5D=data.line_items"); if (!r.ok) throw new Error("Stripe had a problem. " + r.error);
  const old = { 39900: "plan", 9900: "extension", 4900: "android" }, told = told_();
  return (r.body.data || []).filter(s => s.payment_status === "paid" && s.client_reference_id).map(s => {
    const lines = ((s.line_items || {}).data || []).map(l => kind_(String(l.description || ""))), items = uniq_(lines.length ? lines : s.mode === "subscription" ? [] : [old[s.amount_subtotal]]);
    return { id: s.id, slug: String(s.client_reference_id).toLowerCase(), items: items, what: items.indexOf("plan") >= 0 ? "plan" : items[0] || "other", monthly: s.mode === "subscription", sub: String(s.subscription || ""), customer: String(s.customer || ""),
      amount: Number(s.amount_total) / 100, before: Number(s.amount_subtotal) || 0, email: String((s.customer_details || {}).email || ""), at: Number(s.created) * 1000, done: told[s.id.slice(-12)] === 2 };
  });
}
const told_ = () => { try { return JSON.parse(P_("PAY_TOLD") || "{}"); } catch (e) { return {}; } };
const what_ = items => items.indexOf("plan") >= 0 ? planName_(items) : items.map(k => SELLS[k].name).join(" and ") || "something this doesn't recognize";
function tellMe_(icon, subject, title, lines, facts) { try { mail_(own_(), { subject: subject, icon: icon, title: title, lines: lines, facts: facts, button: ["Open admin", SITE + "/admin"] }); } catch (e) { console.error(e); } }
function tellThem_(email, m) { try { if (emailOk_(String(email || ""))) mail_(email, m); } catch (e) { console.error(e); } }

function checkPays_() {
  const all = payments_(), told = told_(), keep = {};
  all.forEach(x => { const k = x.id.slice(-12); if (told[k]) keep[k] = told[k]; });
  all.slice().reverse().forEach(x => {
    const k = x.id.slice(-12); if (keep[k] === 2 || (keep[k] === 1 && Date.now() - x.at > 14 * 86400000)) return;
    let state, why = "", c = null, warn = "";
    try { const r = applyPay_(x); state = r.state; c = r.c; warn = r.warn || ""; } catch (e) { console.error(e); state = "failed"; why = String(e.message || e).slice(0, 200); }
    const on = state === "on", name = (c && c.name) || x.slug;
    if (on || !keep[k]) tellMe_(on ? "💰" : "💳", name + (on ? " paid " + usd_(Math.round(x.amount * 100)) : " paid, and needs you"), on ? "You got paid." : "Someone paid, but it isn't on yet.",
      on ? ["Everything they bought is switched on. There's nothing to approve."].concat(warn || []) : [state === "waiting" ? "They aren't approved yet. Approve them in admin and it switches on by itself." : state === "gone" ? "There's no company at that address. Look them up in Stripe by their email." : state === "unknown" ? "It's for something this doesn't recognize. Check it in Stripe." : "It couldn't be switched on by itself. Approve it in admin. " + why],
      [["Company", name], ["Bought", what_(x.items)], ["Paid", usd_(Math.round(x.amount * 100)) + (x.monthly ? " (monthly)" : " (one time)")], ["Email", x.email || "none"]]);
    if (on) tellThem_(x.email, TEMPLATES.paid({ company: c.name, page: c.page }));
    keep[k] = on ? 2 : 1;
    PropertiesService.getScriptProperties().setProperty("PAY_TOLD", JSON.stringify(keep));
  });
}
function applyPay_(x) {
  if (!x.items.length) return { state: "unknown" };
  const c = company_(x.slug); if (c.no) return { state: c.no, c: c };
  const plan = x.items.indexOf("plan") >= 0, row = liveRow_(x.slug); let warn = "", bought = x.items.filter(k => k !== "plan"), keep = c.addons;
  if (x.monthly) {
    if (row && row.sub !== x.sub) return { state: "on", c: c, warn: "Careful: they already had a monthly plan, so they're now paying twice. Cancel and refund one of them in Stripe." };
    if (!row && c.status === "active") warn = "Careful: they had already paid for Dialboard before this. Check Stripe in case it's a mistake.";
    const s = stripe_("get", "subscriptions/" + encodeURIComponent(x.sub)); if (!s.ok) throw new Error(s.error);
    syncSub_({ slug: x.slug, sub: x.sub, customer: x.customer, email: x.email, st: "", gave: [], total: 0, renews: 0, n: row ? row.n : 0 }, sub_(s.body), c, true);
    return { state: "on", c: c, warn: warn };
  }
  if (plan && row) {
    const r = stripe_("delete", "subscriptions/" + encodeURIComponent(row.sub)); if (!r.ok && r.code !== 404) throw new Error(r.error);
    keep = keep.filter(k => row.gave.indexOf(k) < 0); row.st = "canceled"; row.gave = []; saveRow_(row); warn = "They were on the monthly plan. It's canceled in Stripe, so they won't be charged again.";
  }
  const o = { addons: uniq_(keep.concat(bought)) }; if (plan) o.status = "active"; setAccess_(x.slug, o);
  if (plan) setBilling_(x.slug, { status: "active", plan: "Dialboard", price: usd_(x.before) + " one-time", renews: "" });
  return { state: "on", c: c, warn: warn };
}

function syncSub_(row, i, c, quiet) {
  if (!i.st) return; c = c || company_(row.slug); const was = row.st, changed = i.st !== was, want = i.st === "canceled" ? [] : i.addons;
  Object.keys(i.holds).forEach(k => {
    const v = stripe_("get", "invoices/" + encodeURIComponent(i.holds[k])); if (!v.ok || v.body.status !== "paid") return;
    const p = {}; p["metadata[hold_" + k + "]"] = ""; stripe_("post", "subscriptions/" + encodeURIComponent(i.id), p); if (i.st !== "canceled" && want.indexOf(k) < 0) { want.push(k); want.sort(); }
  });
  const addons = want.join() !== row.gave.join(); if (!changed && !addons && i.total === row.total && i.to === row.renews) return;
  if (!c.no) {
    const o = {}, until = Date.now() + GRACE_DAYS * 86400000;
    if (changed) { o.status = i.st; if (i.st === "past_due") o.until = new Date(until); }
    if (addons || changed) o.addons = uniq_(c.addons.filter(k => row.gave.indexOf(k) < 0).concat(want));
    if (Object.keys(o).length) setAccess_(row.slug, o);
    setBilling_(row.slug, Object.assign({ status: i.st, plan: planName_(want), price: usd_(i.total) + "/month" }, { renews: i.st === "canceled" ? "" : Utilities.formatDate(new Date(i.to * 1000), Session.getScriptTimeZone(), "yyyy-MM-dd") }));
    if (changed && !quiet) {
      const facts = [["Company", c.name], ["Plan", planName_(row.gave) + " · " + usd_(row.total || i.total) + "/month"], ["Email", row.email || "none"]];
      if (i.st === "past_due") { tellThem_(row.email, TEMPLATES.past_due({ company: c.name, page: c.page, until: until })); tellMe_("💳", c.name + " missed a payment", "A payment didn't go through.", ["Everything keeps working until " + day_(until) + ", then it pauses. Stripe keeps trying the card, and they've been emailed."], facts); }
      else if (i.st === "canceled") { tellThem_(row.email, { subject: "Your Dialboard plan has ended", icon: "👋", title: "Your plan has ended.", lines: ["You won't be charged again for " + c.name + "'s Dialboard.", "Everything is saved for at least 30 days, so you can pick up where you left off."], button: ["Come back any time", c.page + "#billing"] }); tellMe_("👋", c.name + "'s monthly plan ended", "A monthly plan ended.", ["Their workspace is paused. Keep their data for at least 30 days."], facts); }
      else if (was === "past_due") tellMe_("💚", c.name + " is paid up again", "Their payment went through.", ["Everything is running again."], facts);
    }
  }
  row.st = i.st; row.gave = want; row.total = i.total; row.renews = i.to; row.customer = i.customer || row.customer; saveRow_(row);
}
function checkSubs_() {
  const rows = billRows_().filter(r => r.st !== "canceled"); if (!rows.length) return;
  const by = {}; let after = "";
  for (let p = 0; p < 10; p++) { const r = stripe_("get", "subscriptions?limit=100&status=all" + (after ? "&starting_after=" + after : "")); if (!r.ok) throw new Error(r.error); const l = r.body.data || []; l.forEach(s => { by[s.id] = s; }); if (!r.body.has_more || !l.length) break; after = l[l.length - 1].id; }
  rows.forEach(r => { if (by[r.sub]) try { syncSub_(r, sub_(by[r.sub])); } catch (e) { console.error(e); } });
}
function payCheck() {
  try { sendWaiting_(); } catch (e) { console.error(e); }
  if (!P_("STRIPE_KEY")) return; const lock = LockService.getScriptLock(); if (!lock.tryLock(5000)) return;
  try { checkPays_(); checkSubs_(); } finally { lock.releaseLock(); }
}

function adminOk_(token, ws) {
  token = String(token || ""); if (token.length < 100 || token.length > 4000 || !/^[\w.-]+$/.test(token)) return false;
  const code = UrlFetchApp.fetch("https://firestore.googleapis.com/v1/projects/" + encodeURIComponent(P_("FIREBASE_PROJECT")) + "/databases/(default)/documents/workspaces/" + ws + "/private/onboarding", { headers: { Authorization: "Bearer " + token }, muteHttpExceptions: true }).getResponseCode();
  return code === 200 || code === 404;
}
const share_ = (i, k, at) => i.drops[k] ? 0 : Math.max(0, Math.round(SELLS[k].cents * (i.to - at) / Math.max(1, i.to - i.from)));
function planView_(i) {
  const at = Math.floor(Date.now() / 1000);
  return { status: i.st, name: planName_(i.addons), addons: i.addons, total: i.total, renews: i.to * 1000, ends: i.ends ? i.ends * 1000 : 0, drops: i.drops, holds: Object.keys(i.holds), at: at, offers: ["extension", "android"].filter(k => i.has.indexOf(k) < 0).map(k => ({ kind: k, price: SELLS[k].cents, today: share_(i, k, at), total: i.total + SELLS[k].cents })) };
}
function planApi_(d) {
  const ws = String(d.ws || "").toLowerCase(), act = String(d["do"] || "state"), kind = d.kind === "extension" || d.kind === "android" ? d.kind : "", no = e => ({ ok: false, error: e });
  if (act === "ready") return { ok: true, ready: Boolean(P_("STRIPE_KEY")) };
  if (!slugOk_(ws) || !adminOk_(d.token, ws)) return no("Only your company's admins can change the plan.");
  if (!P_("STRIPE_KEY")) return { ok: true, ready: false, plan: null };
  if (act !== "state" && staffOk_(d.token)) return no("You're signed in as Dialboard staff. Only the company can change what it pays.");
  if (!few_("plan|" + ws, 120, 3600)) return no("That's a lot of changes. Try again in an hour.");
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    if (d.fresh === true) { checkPays_(); }
    const row = liveRow_(ws); if (!row) return act === "state" ? { ok: true, ready: true, plan: null } : no("There's no monthly plan here.");
    const path = "subscriptions/" + encodeURIComponent(row.sub), got = stripe_("get", path); if (!got.ok) return no("Stripe isn't answering. Try again in a minute.");
    let i = sub_(got.body); const c = company_(ws), save = (p, idem) => { const r = stripe_("post", path, p, idem); if (r.ok) i = sub_(r.body); return r; };
    const when = s => day_(s * 1000), out = x => Object.assign({ ok: true, ready: true, plan: planView_(i) }, x), sync = () => { try { syncSub_(row, i, c, true); return true; } catch (e) { console.error(e); return false; } };
    if (act === "state") { syncSub_(row, i, c); return out(); }
    if (i.st === "canceled") return no("This plan has ended. Start a new one on this page.");

    if (act === "card") return Object.assign(out(), { url: portal_(i.customer, c.page + "#billing") });

    if (act === "add") {
      if (!kind || i.has.indexOf(kind) >= 0) return no("You already have that one."); if (i.st !== "active") return no("Your last payment didn't go through. Update your card first.");
      const at = Math.round(Number(d.at)), now = Date.now() / 1000; if (!(at <= now + 5 && now - at < 1800 && at >= i.from)) return no("That price is out of date. Refresh the page and try again.");
      const price = prices_().monthly[kind], today = share_(i, kind, at); if (!price) { tellMe_("⚠️", "An upgrade couldn't start", "An upgrade couldn't start.", ["The monthly price for " + SELLS[kind].name + " (" + usd_(SELLS[kind].cents) + ") is missing in Stripe, or its product was renamed."], [["Company", c.name]]); return no("That isn't available right now. Message us and we'll add it for you."); }
      const p = { "items[0][price]": price, "items[0][quantity]": "1", "expand[]": "latest_invoice" };
      if (i.drops[kind]) { p.proration_behavior = "none"; p["metadata[drop_" + kind + "]"] = ""; } else { p.proration_behavior = "always_invoice"; p.proration_date = String(at); p.payment_behavior = "error_if_incomplete"; }
      const r = save(p, "add-" + hash_([row.sub, kind, at].join("|")).slice(0, 40));
      if (!r.ok) { console.error("Upgrade: " + r.code + " " + r.error); return Object.assign(no(r.code === 402 ? "Your card was declined, so nothing changed. Update your card, then try again." : "That didn't go through, and nothing was charged. Try again, or message us."), { card: r.code === 402 }); }
      const inv = r.body.latest_invoice || {}, paid = !today || inv.status === "paid";
      if (!paid && inv.id) { const h = {}; h["metadata[hold_" + kind + "]"] = inv.id; save(h); }
      const ok = sync(), facts = [["Company", c.name], ["Added", SELLS[kind].name], ["Paid today", usd_(today) + " plus tax"], ["New total", usd_(i.total) + "/month"]];
      tellMe_("🚀", c.name + " added " + SELLS[kind].name, "Someone upgraded.", [!paid ? "Their bank payment is still clearing. It switches on by itself when it arrives." : ok ? "Stripe confirmed the payment and it's switched on." : "Stripe confirmed the payment, but it couldn't be switched on. Tick it in their Plan tab in admin."], facts);
      if (paid) tellThem_(row.email, { subject: SELLS[kind].name + " is on", icon: "🚀", title: SELLS[kind].name + " is on.", lines: ["It's ready on your Downloads page.", "Your plan is now " + usd_(i.total) + " a month plus tax, and renews on " + when(i.to) + "."], button: ["Get it now", c.page + "#downloads"] });
      return out({ added: kind, waiting: !paid });
    }
    if (act === "drop") {
      const it = i.items.filter(x => x.kind === kind)[0]; if (!kind || !it) return no("That isn't on your plan.");
      const p = { "items[0][id]": it.id, "items[0][deleted]": "true", proration_behavior: "none" }; p["metadata[drop_" + kind + "]"] = String(i.to);
      if (!save(p).ok) return no("That didn't save. Try again, or message us."); sync();
      tellMe_("📉", c.name + " is dropping " + SELLS[kind].name, "Someone dropped an add-on.", ["It stays on until " + when(i.to) + "."], [["Company", c.name], ["New total", usd_(i.total) + "/month"]]);
      tellThem_(row.email, { subject: SELLS[kind].name + " is coming off your plan", icon: "👍", title: "Done.", lines: [SELLS[kind].name + " stays on until " + when(i.to) + ". From then your plan is " + usd_(i.total) + " a month plus tax."], button: ["See your plan", c.page + "#billing"] });
      return out();
    }
    if (act === "cancel") {
      if (i.ends) return out(); const r = save({ cancel_at_period_end: "true" }); if (!r.ok) { console.error("Cancel: " + r.error); return no("That didn't save. Message us and we'll cancel it for you."); }
      tellMe_("👋", c.name + " canceled", "Someone canceled their monthly plan.", ["It runs until " + when(i.ends) + ", then their workspace pauses."], [["Company", c.name], ["Plan", planName_(i.addons) + " · " + usd_(i.total) + "/month"], ["Email", row.email || "none"]]);
      tellThem_(row.email, { subject: "Your Dialboard plan is canceled", icon: "👋", title: "Your plan is canceled.", lines: ["Everything keeps working until " + when(i.ends) + ", and you won't be charged again.", "Your data is saved for at least 30 days after that. Changed your mind? You can undo this on your Billing page."], button: ["See your plan", c.page + "#billing"] });
      return out();
    }
    if (act === "keep") { if (i.ends && !save(got.body.cancel_at_period_end ? { cancel_at_period_end: "false" } : { cancel_at: "" }).ok) return no("That didn't save. Try again, or message us."); tellMe_("💚", c.name + " is staying", "They undid their cancellation.", ["Their monthly plan keeps going."], [["Company", c.name]]); return out(); }
    return no("Unknown request.");
  } finally { lock.releaseLock(); }
}
function portal_(customer, back) {
  const p = PropertiesService.getScriptProperties(); let id = p.getProperty("STRIPE_PORTAL");
  if (!id) { const r = stripe_("post", "billing_portal/configurations", { "features[payment_method_update][enabled]": "true", "features[invoice_history][enabled]": "true", "features[customer_update][enabled]": "true", "features[customer_update][allowed_updates][0]": "email", "features[customer_update][allowed_updates][1]": "address", "business_profile[privacy_policy_url]": SITE + "/privacy", "business_profile[terms_of_service_url]": SITE + "/terms" }); if (!r.ok) throw new Error(r.error); id = r.body.id; p.setProperty("STRIPE_PORTAL", id); }
  const s = stripe_("post", "billing_portal/sessions", { customer: customer, configuration: id, return_url: back }); if (!s.ok) throw new Error(s.error); return s.body.url;
}
function payTest_() {
  if (!P_("STRIPE_KEY")) return "off: add STRIPE_KEY to the script properties";
  const bad = []; CacheService.getScriptCache().remove("prices");
  [["Checkout Sessions", "checkout/sessions?limit=1"], ["Subscriptions", "subscriptions?limit=1"], ["Products", "products?limit=1"], ["Prices", "prices?limit=1"], ["Invoices", "invoices?limit=1"], ["Customer portal", "billing_portal/configurations?limit=1"]].forEach(t => { try { if (!stripe_("get", t[1]).ok) bad.push(t[0]); } catch (e) { bad.push(/didn't accept/.test(e.message) ? "a working key" : t[0]); } });
  if (bad.length) return "NOT READY. The Stripe key is missing: " + uniq_(bad).join(", ");
  try { const m = prices_().monthly, gone = Object.keys(SELLS).filter(k => !m[k]).map(k => SELLS[k].name + " " + usd_(SELLS[k].cents) + "/month"); if (gone.length) return "NOT READY. Can't find these prices in Stripe: " + gone.join(", "); } catch (e) { return "NOT READY. " + e.message; }
  try { db_("get", "workspaces/dialboard-setup-check"); } catch (e) { return "NOT READY. " + e.message; }
  return "on. New payments switch access on by themselves, checked every 5 minutes";
}


function setup() {
  const sh = sheet_(), p = PropertiesService.getScriptProperties();
  if (!p.getProperty("FIREBASE_PROJECT")) throw new Error("Add a script property FIREBASE_PROJECT first (Project Settings > Script properties).");
  ["PASS_SALT", "PASS_HASH", "CRM_TOKENS", "SET_PASSCODE"].forEach(k => p.deleteProperty(k));
  if (!ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === "dailyNotices")) ScriptApp.newTrigger("dailyNotices").timeBased().everyDays(1).atHour(9).create();
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === "payCheck").forEach(t => ScriptApp.deleteTrigger(t)); ScriptApp.newTrigger("payCheck").timeBased().everyMinutes(5).create();
  UrlFetchApp.fetch("https://firestore.googleapis.com/", { muteHttpExceptions: true });
  Logger.log("Dialboard Server " + VERSION + ". Ready. The Leads sheet has " + (sh.getLastRow() - 1) + " leads. Emails left today: " + MailApp.getRemainingDailyQuota() + ". Now deploy a new version.");
  let acct = "off"; try { const r = idkit_("{p}/accounts:query", { returnUserInfo: false }); acct = r.code === 200 ? "on" : "off (" + r.code + " " + r.error.slice(0, 140) + ")"; } catch (e) { acct = "off (" + String(e.message).slice(0, 140) + ")"; }
  Logger.log("Styled sign-up and password emails: " + acct + ". When this is off, Firebase sends its own plain ones instead.");
  let dl = "missing: add an HTML file called Downloads"; try { const d = JSON.parse(HtmlService.createHtmlOutputFromFile("Downloads").getContent()); dl = "Sideboard " + d.extension.version + (d.android ? ", Companion" : ""); } catch (e) {}
  Logger.log("Downloads: " + dl);
  CacheService.getScriptCache().remove("gmail_off"); let gm = "off. Paste the newest appsscript.json, then run setup again";
  if (typeof Gmail !== "undefined") { try { gmailSend_({ to: own_(), subject: "Dialboard email works", body: "This came through your own mailbox. Nothing to do.", htmlBody: "<p>This came through your own mailbox. Nothing to do.</p>", name: "Dialboard", replyTo: "hello@getdialboard.com" }); gm = "on. A test is in the inbox of " + own_(); } catch (e) { gm = "off (" + String(e.message || e).slice(0, 200) + ")"; } }
  Logger.log("Email through Gmail: " + gm);
  Logger.log("Payments: " + payTest_());
}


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
function notify_(lead, support, me) {
  try {
    if (!mailLeft_(KEEP_FOR_CODES + 15) || !(me ? few_("tell|" + me.uid, 5, 3600) : few_("tell|hour", 12, 3600) && few_("tell|six", 30, 21600))) return;
    const ask = lead.source === "Workspace request", facts = [["Name", lead.name], ["Email", lead.email]].concat([["Phone", lead.phone], ["Reps", lead.size], ["Prefers", ask ? "" : lead.contact_pref], ["Best time", ask ? "" : lead.best_time]].filter(f => f[1]));
    mail_(own_(), { subject: (support ? me ? "Support: " : "Support (not signed in): " : ask ? "Wants a Dialboard: " : "New lead: ") + lead.company, icon: support ? "💬" : ask ? "🏢" : "📇", title: support ? lead.company + " needs a hand" : ask ? lead.company + " is waiting for approval" : "New lead: " + lead.company, lines: lead.message ? [lead.message] : [], facts: facts, button: ask ? ["Review and approve", SITE + "/admin#workspaces"] : ["Open your leads", SITE + "/admin#leads"] }, { replyTo: lead.email, from: "Dialboard alerts" });
  } catch (e) {  }
}

function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
