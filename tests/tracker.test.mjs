import { test } from "node:test"; import assert from "node:assert/strict"; import { makeServer } from "./gas.mjs";
const T = "t".repeat(200), mk = (props = {}) => { const s = makeServer({ dir: "apps-script/", files: ["Code.gs"], props: { FIREBASE_PROJECT: "p", ...props } }); s.env.onFetch = (u, o) => u.includes("staffcheck") ? { code: o.headers.Authorization === "Bearer " + T ? 404 : 403 } : null; return s; };
const A = (s, action, d = {}) => s.post({ action, token: T, ...d });
const lead = { name: "Pat Lee", company: "Acme Solar", email: "pat@acme.com", phone: "512-555-0100", ms: 9999, message: "=HYPERLINK(1)" };
test("the website form still works, and spam is dropped", () => { const s = mk(); assert.ok(s.post(lead).ok); s.post({ ...lead, email: "x@y.com", website: "spam" }); assert.equal(s.post({ ...lead, phone: "1" }).ok, false); const l = A(s, "leads").leads; assert.equal(l.length, 1); assert.equal(l[0].message, "=HYPERLINK(1)"); });
test("only staff can use the CRM", () => { const s = mk(); s.post(lead); for (const a of ["leads", "save", "add", "delete", "send", "workspaces"]) { const j = s.post({ action: a, token: "z".repeat(200) }); assert.equal(j.ok, false); assert.equal(j.leads, undefined); } assert.equal(s.post({ action: "leads" }).ok, false); });
test("save, log, import without repeats, delete", () => {
  const s = mk(); s.post(lead); const id = A(s, "leads").leads[0].id; let j = A(s, "save", { id, patch: { log: "Left voicemail", follow_up: "2026-12-20" } }); assert.equal(j.lead.status, "Contacted"); assert.equal(j.lead.follow_up, "2026-12-20");
  j = A(s, "add", { list: [{ company: "ACME Solar" }, { company: "Bright Roofs", phone: "(512) 555-0199" }, { company: "Other", phone: "512.555.0199" }, {}] }); assert.deepEqual([j.added, j.skipped, j.leads.length], [1, 3, 2]); assert.ok(A(s, "delete", { id }).ok); assert.equal(A(s, "leads").leads.length, 1);
});
test("emails, and one trial reminder per trial", () => {
  const s = mk(), to = [{ email: "a@b.com", name: "Al Roe", phone: "" }, { email: "c@d.com", phone: "5125550111" }];
  const j = A(s, "send", { template: "trial_ending", to, company: "Acme", page: "https://getdialboard.com/acme", until: Date.now() }); assert.equal(j.sent, 2); assert.match(s.env.mail[0].body, /^Hi Al,/); assert.equal(A(s, "send", { template: "constructor", to }).ok, false);
  A(s, "workspaces", { list: [{ slug: "acme", name: "Acme", status: "trial", until: Date.now() + 2 * 864e5, page: "p", to }, { slug: "paid", name: "P", status: "active", until: 0, to }] }); s.env.mail = []; s.run("dailyNotices()"); s.run("dailyNotices()"); assert.equal(s.env.mail.length, 2);
});

const J = o => ({ code: 200, text: JSON.stringify(o) }), tok = "e".repeat(200);
test("every email is designed, with a plain copy, and nothing typed by a customer can break out of it", () => {
  const s = mk(); s.post({ ...lead, company: "<img src=x onerror=1>" }); const n = s.env.mail[0]; assert.ok(n.htmlBody.includes("&lt;img src=x") && !n.htmlBody.includes("<img src=x")); assert.ok(n.body.includes("Pat Lee"));
  for (const template of ["approved", "approved_paid", "trial_ending", "trial_ended", "ready", "paid", "past_due"]) { s.env.mail = []; assert.equal(A(s, "send", { template, to: [{ email: "a@b.com", name: "Al Roe" }], company: "Acme", page: "https://getdialboard.com/acme", until: Date.now() }).sent, 1); const m = s.env.mail[0]; assert.match(m.htmlBody, /Hi Al,/); assert.match(m.htmlBody, /getdialboard\.com\/acme/); assert.equal(m.replyTo, "hello@getdialboard.com"); }
  assert.match(A(s, "preview", { template: "custom", subject: "Hi", text: "One\n\nTwo" }).html, />One<\/p>/);
});
test("a lead list that's really some other script is never mistaken for an answer", () => { assert.equal(A(mk(), "leads").api, 2); });
test("sign-up and password emails: ours when allowed, otherwise the site is told to use Firebase's", () => {
  const s = mk(), old = s.env.onFetch; assert.equal(s.post({ action: "auth_email", kind: "reset", email: "a@b.com" }).off, true);
  s.env.onFetch = (u, o) => u.includes("accounts:lookup") ? J({ users: [{ email: "new@acme.com", displayName: "Nia Day", emailVerified: false }] }) : u.includes("sendOobCode") ? (JSON.parse(o.payload).email === "no@x.com" ? { code: 400, text: JSON.stringify({ error: { message: "EMAIL_NOT_FOUND" } }) } : J({ oobLink: "https://x.firebaseapp.com/__/auth/action?mode=a&oobCode=AbC-1&apiKey=k" })) : old(u, o);
  s.env.mail = []; assert.equal(s.post({ action: "auth_email", kind: "verify", token: tok }).ok, true); assert.equal(s.env.mail[0].to, "new@acme.com"); assert.match(s.env.mail[0].htmlBody, /verify\?mode=verifyEmail&amp;oobCode=AbC-1"/);
  assert.equal(s.post({ action: "auth_email", kind: "reset", email: "no@x.com" }).ok, true); assert.equal(s.env.mail.length, 1);
  for (let i = 0; i < 9; i++) s.post({ action: "auth_email", kind: "reset", email: "a@b.com" }); assert.equal(s.env.mail.length, 4, "four an hour per address");
});
test("one free trial per device: the second company on it is marked", () => {
  const s = mk(), dev = (email, ws, x = {}) => s.post({ action: "device", email, ws, fp: "ab".repeat(16), id: "cd".repeat(16), info: '{"browser":"=1+1"}', ...x });
  assert.equal(dev("a@one.com", "", {}).repeat, false); assert.equal(dev("a@one.com", "one", { save: true }).repeat, false); assert.equal(dev("a@one.com", "").repeat, false, "the same person again is fine");
  assert.equal(dev("b@two.com", "", { id: "ef".repeat(16) }).repeat, true); assert.equal(dev("c@three.com", "", { fp: "12".repeat(16) }).repeat, true); assert.equal(dev("d@four.com", "", { fp: "12".repeat(16), id: "34".repeat(16) }).repeat, false);
  dev("b@two.com", "two", { save: true }); const d = A(s, "devices").devices; assert.deepEqual(d.map(x => [x.ws, x.repeat]), [["one", ""], ["two", "one"]]); assert.equal(s.post({ action: "devices", token: tok }).ok, false);
});
test("the downloads only go to a paid workspace with that add-on", () => {
  const s = mk(), old = s.env.onFetch; let acc = { status: "active", addons: ["extension"] };
  s.env.onFetch = (u, o) => /private\/access$/.test(u) ? (acc ? J({ fields: { status: { stringValue: acc.status }, addons: { arrayValue: { values: acc.addons.map(v => ({ stringValue: v })) } } } }) : { code: 403 }) : old(u, o);
  s.env.html = { Downloads: JSON.stringify({ extension: { version: "2", files: { "a.js": ["YQ"] } }, android: { name: "x.apk", data: ["YQ"] } }) };
  const get = kind => s.post({ action: "download", kind, ws: "acme", token: tok });
  assert.equal(get("extension").file.version, "2"); assert.equal(get("android").ok, false); acc.status = "trial"; assert.equal(get("extension").ok, false); acc = null; assert.equal(get("extension").ok, false); assert.equal(s.post({ action: "download", ws: "acme" }).ok, false); assert.equal(A(s, "download", { kind: "android", ws: "acme" }).ok, true);
});
test("invites are only emailed for the admin who made them", () => {
  const s = mk(), old = s.env.onFetch; s.env.onFetch = (u, o) => u.includes("/invites/") ? J({ fields: { slug: { stringValue: "acme" } } }) : /workspaces\/acme$/.test(u) ? J({ fields: { name: { stringValue: "Acme" }, approved: { booleanValue: true } } }) : old(u, o);
  s.env.mail = []; assert.equal(s.post({ action: "invite", email: "new@acme.com", ws: "acme", token: tok }).ok, true); assert.match(s.env.mail[0].subject, /Acme/); assert.equal(s.post({ action: "invite", email: "new@acme.com", ws: "rival", token: tok }).ok, false);
});

const DAY = 86400, now = () => Math.floor(Date.now() / 1000), PROD = { prod_d: "Dialboard", prod_s: "Dialboard Sideboard", prod_m: "Dialboard Mobile", prod_old: "Dialboard + Mobile" }, PRICE = { p_d: ["prod_d", 4900], p_s: ["prod_s", 1900], p_m: ["prod_m", 900] };
function shop(over = {}) {
  const s = mk({ STRIPE_KEY: "rk", NOTIFY_EMAIL: "me@dialboard.com" }), old = s.env.onFetch, S = { pays: [], subs: {}, calls: [], decline: false, clearing: false, invoices: {}, dbDown: false, docs: { "workspaces/acme": { name: { stringValue: "Acme" }, approved: { booleanValue: true } }, "workspaces/acme/private/access": { status: { stringValue: "trial" }, addons: { arrayValue: {} }, locks: { mapValue: {} }, seats: { integerValue: "2" } } }, ...over };
  const item = (k, i = Math.random()) => ({ id: "si_" + k + String(i).slice(2, 6), quantity: 1, current_period_start: S.from, current_period_end: S.to, price: { id: k, product: PRICE[k][0], unit_amount: PRICE[k][1] } });
  S.from = now() - 15 * DAY; S.to = S.from + 30 * DAY; S.item = item;
  S.newSub = (id, ks, x = {}) => (S.subs[id] = { id, customer: "cus_1", status: "active", start_date: S.from, metadata: {}, items: { data: ks.map(k => item(k)) }, ...x });
  S.pay = (id, lines, x = {}) => S.pays.unshift({ id: "cs_live_" + id.padStart(14, "0"), payment_status: "paid", mode: "payment", client_reference_id: "acme", amount_subtotal: 39900, amount_total: 43192, created: now(), customer: "cus_1", customer_details: { email: "boss@acme.com" }, line_items: { data: lines.map(description => ({ description })) }, ...x });
  S.acc = () => ({ status: S.docs["workspaces/acme/private/access"].status.stringValue, addons: (S.docs["workspaces/acme/private/access"].addons.arrayValue.values || []).map(v => v.stringValue), seats: S.docs["workspaces/acme/private/access"].seats.integerValue }); S.bill = k => ((S.docs["workspaces/acme/private/billing"] || {})[k] || {}).stringValue;
  s.env.onFetch = (u, o) => {
    if (u.includes("firestore") && o.headers.Authorization === "Bearer owner") { if (S.dbDown) return { code: 403, text: "{}" }; const [path, q] = u.split("/documents/")[1].split("?"); if (o.method === "patch") { const f = JSON.parse(o.payload).fields; S.docs[path] = { ...S.docs[path], ...f }; assert.equal(q.split("&").length, Object.keys(f).length); return J({ fields: S.docs[path] }); } return S.docs[path] ? J({ fields: S.docs[path] }) : { code: 404, text: "{}" }; }
    if (/private\/onboarding$/.test(u)) return { code: o.headers.Authorization === "Bearer " + tok ? 404 : 403 };
    if (!u.includes("api.stripe.com")) return old(u, o);
    const p = u.split("/v1/")[1].split("?")[0], d = o.payload || {}; S.calls.push([o.method, p, d]);
    if (p === "checkout/sessions") return J({ data: S.pays }); if (p === "products") return J({ data: Object.entries(PROD).map(([id, name]) => ({ id, name, active: id !== "prod_old" })) }); if (p === "prices") return J({ data: Object.entries(PRICE).map(([id, [product, unit_amount]]) => ({ id, product, unit_amount, recurring: { interval: "month" } })) });
    if (p === "subscriptions") return J({ data: Object.values(S.subs) }); if (p === "invoices") return J({ data: [] }); if (p.startsWith("invoices/")) return J({ status: S.invoices[p.slice(9)] }); if (p === "billing_portal/configurations") return J({ id: "bpc_1" }); if (p === "billing_portal/sessions") return J({ url: "https://billing.stripe.com/x" });
    const sub = S.subs[p.split("/")[1]]; if (!sub) return { code: 404, text: "{}" }; if (o.method === "delete") { sub.status = "canceled"; return J(sub); }
    if (o.method === "post") {
      if (d["items[0][price]"]) { if (S.decline) return { code: 402, text: '{"error":{"message":"declined"}}' }; sub.items.data.push(item(d["items[0][price]"])); sub.latest_invoice = { id: "in_9", status: S.clearing ? "open" : "paid" }; }
      if (d["items[0][deleted]"]) sub.items.data = sub.items.data.filter(i => i.id !== d["items[0][id]"]); if (d.cancel_at_period_end) sub.cancel_at_period_end = d.cancel_at_period_end === "true"; if ("cancel_at" in d) sub.cancel_at = Number(d.cancel_at) || null;
      for (const k in d) { const m = /^metadata\[(.+)\]$/.exec(k); if (m) { if (d[k]) sub.metadata[m[1]] = d[k]; else delete sub.metadata[m[1]]; } }
    }
    return J(sub);
  };
  S.me = (act, x = {}) => s.post({ action: "plan", do: act, ws: "acme", token: tok, ...x }); S.run = () => s.run("payCheck()"); S.mail = to => (s.env.mail || []).filter(m => m.to === to).map(m => m.subject); s.env.mail = []; return Object.assign(S, { s });
}
test("paying once turns Dialboard on by itself, one time, and keeps their seats", () => {
  const S = shop(); S.pay("a", ["Dialboard"]); S.run(); S.run(); assert.deepEqual(S.acc(), { status: "active", addons: [], seats: "2" }); assert.equal(S.bill("price"), "$399 one-time"); assert.deepEqual(S.mail("me@dialboard.com"), ["Acme paid $431.92"]); assert.equal(S.mail("boss@acme.com").length, 1);
  S.pay("b", ["Dialboard Mobile"], { amount_subtotal: 4900, amount_total: 4900 }); S.run(); assert.deepEqual(S.acc().addons, ["android"]); assert.equal(A(S.s, "payments").payments.every(p => p.done), true); assert.equal(S.s.post({ action: "payments", token: tok }).ok, false);
});
test("$49 a month is Dialboard, not Mobile, and Complete brings everything", () => {
  let S = shop(); S.newSub("sub_1", ["p_d"]); S.pay("a", ["Dialboard"], { mode: "subscription", subscription: "sub_1", amount_subtotal: 4900, amount_total: 4900 }); S.run(); assert.deepEqual(S.acc(), { status: "active", addons: [], seats: "2" }); assert.equal(S.bill("price"), "$49/month");
  S = shop(); S.newSub("sub_1", ["p_d", "p_s", "p_m"]); S.pay("a", ["Dialboard", "Dialboard Sideboard", "Dialboard Mobile"], { mode: "subscription", subscription: "sub_1", amount_subtotal: 7700, amount_total: 7700 }); S.run(); assert.deepEqual(S.acc().addons, ["android", "extension"]); assert.deepEqual([S.bill("plan"), S.bill("price")], ["Dialboard Complete", "$77/month"]);
});
test("someone who isn't approved yet waits, then it switches on by itself", () => {
  const S = shop(); S.docs["workspaces/acme"].approved.booleanValue = false; S.pay("a", ["Dialboard"]); S.run(); S.run(); assert.equal(S.acc().status, "trial"); assert.deepEqual(S.mail("me@dialboard.com"), ["Acme paid, and needs you"]);
  S.docs["workspaces/acme"].approved.booleanValue = true; S.run(); assert.equal(S.acc().status, "active");
  S.dbDown = true; S.pay("b", ["Dialboard Sideboard"]); S.run(); S.run(); assert.equal(S.mail("me@dialboard.com").length, 3); S.dbDown = false; S.run(); assert.deepEqual(S.acc().addons, ["extension"], "a hiccup is tried again");
  S.pay("c", ["Candles"]); S.pay("d", ["Dialboard"], { client_reference_id: "nobody" }); S.run(); assert.equal(S.mail("me@dialboard.com").length, 6);
});
const monthly = ks => { const S = shop(); S.newSub("sub_1", ks || ["p_d"]); S.pay("a", ["Dialboard"], { mode: "subscription", subscription: "sub_1", amount_subtotal: 4900 }); S.run(); S.s.env.mail = []; return S; };
test("adding Sideboard charges the rest of the month, then it's on and you're emailed", () => {
  const S = monthly(), o = S.me("state").plan.offers[0]; assert.deepEqual([o.kind, o.price, o.today, o.total], ["extension", 1900, 950, 6800]); const at = S.me("state").plan.at;
  S.decline = true; const bad = S.me("add", { kind: "extension", at }); assert.equal(bad.ok, false); assert.equal(bad.card, true); assert.deepEqual(S.acc().addons, []); S.decline = false;
  const r = S.me("add", { kind: "extension", at }); assert.equal(r.added, "extension"); assert.equal(r.plan.total, 6800); assert.deepEqual(S.acc(), { status: "active", addons: ["extension"], seats: "2" }); assert.equal(S.bill("price"), "$68/month"); assert.deepEqual(S.mail("me@dialboard.com"), ["Acme added Dialboard Sideboard"]); assert.equal(S.mail("boss@acme.com").length, 1);
  const c = S.calls.filter(x => x[2]["items[0][price]"]).pop()[2]; assert.deepEqual([c["items[0][price]"], c.proration_behavior, c.payment_behavior, c.proration_date], ["p_s", "always_invoice", "error_if_incomplete", String(at)]); assert.equal(S.me("add", { kind: "extension", at }).ok, false); assert.equal(S.me("add", { kind: "android", at: at - 9999 }).ok, false);
});
test("a bank payment that's still clearing doesn't switch on until it arrives", () => {
  const S = monthly(); S.clearing = true; S.invoices.in_9 = "open"; const r = S.me("add", { kind: "android", at: S.me("state").plan.at }); assert.equal(r.waiting, true); assert.deepEqual(S.acc().addons, []); S.run(); assert.deepEqual(S.acc().addons, []); S.invoices.in_9 = "paid"; S.run(); S.run(); assert.deepEqual(S.acc().addons, ["android"]);
});
test("a missed payment gets 7 days, then comes back when it's paid; canceled pauses it", () => {
  const S = monthly(["p_d", "p_s"]); S.subs.sub_1.status = "past_due"; S.run(); S.run(); assert.equal(S.acc().status, "past_due"); const until = Date.parse(S.docs["workspaces/acme/private/access"].until.timestampValue); assert.ok(Math.abs(until - Date.now() - 7 * DAY * 1000) < 9000); assert.deepEqual([S.mail("boss@acme.com").length, S.mail("me@dialboard.com").length], [1, 1]); assert.equal(S.me("add", { kind: "android", at: now() }).ok, false); assert.match(S.me("card").url, /^https:\/\/billing/);
  S.subs.sub_1.status = "active"; S.run(); assert.deepEqual(S.acc().addons, ["extension"]); assert.equal(S.acc().status, "active"); S.subs.sub_1.status = "canceled"; S.run(); assert.deepEqual([S.acc().status, S.acc().addons.length], ["canceled", 0]);
});
test("they can cancel any time: it ends with the month they paid for, and can be undone", () => {
  const S = monthly(["p_d", "p_s"]); let p = S.me("cancel").plan; assert.equal(p.ends, S.to * 1000); assert.equal(S.acc().status, "active"); assert.equal(S.me("keep").plan.ends, 0); p = S.me("drop", { kind: "extension" }).plan; assert.equal(p.total, 4900); assert.deepEqual(S.acc().addons, ["extension"], "on until the month they paid for ends"); assert.equal(p.offers[0].today, 0, "putting it back in the same month is free");
  S.s.at((S.to - now() + 60) * 1000); S.subs.sub_1.items.data.forEach(i => { i.current_period_end += 30 * DAY; }); S.run(); assert.deepEqual(S.acc().addons, []);
});
test("switching to one time stops the monthly plan, and add-ons you gave by hand are left alone", () => {
  let S = monthly(["p_d", "p_s"]); S.docs["workspaces/acme/private/access"].addons.arrayValue.values.push({ stringValue: "android" }); S.subs.sub_1.items.data.pop(); S.run(); assert.deepEqual(S.acc().addons, ["android"]);
  S.pay("b", ["Dialboard"]); S.run(); assert.equal(S.subs.sub_1.status, "canceled"); S.run(); assert.deepEqual([S.acc().status, S.bill("price")], ["active", "$399 one-time"]);
});
test("only a company's own admins can change its plan, never staff or anyone else", () => {
  const S = monthly(); assert.equal(S.me("state", { token: "z".repeat(200) }).ok, false); assert.equal(S.me("cancel", { token: T }).ok, false); assert.equal(S.me("state", { ws: "../x" }).ok, false); assert.equal(S.subs.sub_1.cancel_at, undefined); const s = mk(); s.env.onFetch = () => ({ code: 404 }); assert.equal(s.post({ action: "plan", ws: "acme", token: tok }).ready, false);
  assert.match(S.s.run("payTest_()"), /^on\./);
});
test("the full release only goes to staff", () => {
  const s = mk(); s.env.html = { Downloads: JSON.stringify({ app: { files: { "Code.gs": ["YQ"] } }, extension: { version: "2", files: { "a.js": ["YQ"] } }, android: { name: "x.apk", data: ["YQ"] } }) };
  const r = A(s, "release"); assert.equal(r.ok, true); assert.equal(r.app.files["Code.gs"][0], "YQ"); assert.equal(r.extension.version, "2"); assert.equal(r.android.name, "x.apk"); assert.equal(typeof r.version, "string");
  assert.equal(s.post({ action: "release", token: "u".repeat(200) }).ok, false); assert.equal(s.post({ action: "release" }).ok, false);
  s.env.html = { Downloads: JSON.stringify({ extension: { version: "2", files: {} } }) }; const part = A(s, "release"); assert.equal(part.ok, true); assert.equal(part.app, null); assert.equal(part.android, null);
});
