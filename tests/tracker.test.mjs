import { test } from "node:test"; import assert from "node:assert/strict"; import { makeServer } from "./gas.mjs";
const T = "t".repeat(200), mk = (props = {}) => { const s = makeServer({ dir: "apps-script/", files: ["Code.gs"], props: { FIREBASE_PROJECT: "p", ...props } }); s.env.onFetch = (u, o) => u.includes("staffcheck") ? { code: o.headers.Authorization === "Bearer " + T ? 404 : 403 } : u.includes("twilio") ? { code: 201 } : null; return s; };
const A = (s, action, d = {}) => s.post({ action, token: T, ...d });
const lead = { name: "Pat Lee", company: "Acme Solar", email: "pat@acme.com", phone: "512-555-0100", ms: 9999, message: "=HYPERLINK(1)" };
test("the website form still works, and spam is dropped", () => { const s = mk(); assert.ok(s.post(lead).ok); s.post({ ...lead, email: "x@y.com", website: "spam" }); assert.equal(s.post({ ...lead, phone: "1" }).ok, false); const l = A(s, "leads").leads; assert.equal(l.length, 1); assert.equal(l[0].message, "=HYPERLINK(1)"); });
test("only staff can use the CRM", () => { const s = mk(); s.post(lead); for (const a of ["leads", "save", "add", "delete", "send", "workspaces"]) { const j = s.post({ action: a, token: "z".repeat(200) }); assert.equal(j.ok, false); assert.equal(j.leads, undefined); } assert.equal(s.post({ action: "leads" }).ok, false); });
test("save, log, import without repeats, delete", () => {
  const s = mk(); s.post(lead); const id = A(s, "leads").leads[0].id; let j = A(s, "save", { id, patch: { log: "Left voicemail", follow_up: "2026-12-20" } }); assert.equal(j.lead.status, "Contacted"); assert.equal(j.lead.follow_up, "2026-12-20");
  j = A(s, "add", { list: [{ company: "ACME Solar" }, { company: "Bright Roofs", phone: "(512) 555-0199" }, { company: "Other", phone: "512.555.0199" }, {}] }); assert.deepEqual([j.added, j.skipped, j.leads.length], [1, 3, 2]); assert.ok(A(s, "delete", { id }).ok); assert.equal(A(s, "leads").leads.length, 1);
});
test("emails, opt-in texts, and one trial reminder per trial", () => {
  const s = mk({ TWILIO_SID: "a", TWILIO_TOKEN: "b", TWILIO_FROM: "+15125550000" }), to = [{ email: "a@b.com", name: "Al Roe", phone: "" }, { email: "c@d.com", phone: "5125550111" }];
  const j = A(s, "send", { template: "trial_ending", to, company: "Acme", page: "https://getdialboard.com/acme", until: Date.now() }); assert.deepEqual([j.sent, j.texts], [2, 1]); assert.match(s.env.mail[0].body, /^Hi Al,/); assert.equal(A(s, "send", { template: "constructor", to }).ok, false);
  A(s, "workspaces", { list: [{ slug: "acme", name: "Acme", status: "trial", until: Date.now() + 2 * 864e5, page: "p", to }, { slug: "paid", name: "P", status: "active", until: 0, to }] }); s.env.mail = []; s.run("dailyNotices()"); s.run("dailyNotices()"); assert.equal(s.env.mail.length, 2);
});
