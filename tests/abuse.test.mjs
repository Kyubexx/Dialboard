import { test } from "node:test"; import assert from "node:assert/strict"; import { makeServer } from "./gas.mjs";
const b = o => Buffer.from(JSON.stringify(o)).toString("base64url"), tok = uid => b({ alg: "x" }) + "." + b({ user_id: uid, auth_time: 1700000001, email: uid + "@acme.com", pad: "x".repeat(60) }) + ".signature";
const str = v => ({ stringValue: v });
function mk(ws = {}) {
  const s = makeServer({ dir: "apps-script/", files: ["Code.gs"], props: { FIREBASE_PROJECT: "p", NOTIFY_EMAIL: "owner@x.com" } }); s.env.mail = [];
  s.env.onFetch = url => {
    if (/documents\/twostep\//.test(url)) return { code: 404, text: "{}" };
    if (/documents\/invites\//.test(url)) return { code: 200, text: JSON.stringify({ fields: { slug: str("acme") } }) };
    if (/documents\/workspaces\/acme/.test(url)) return { code: 200, text: JSON.stringify({ fields: { name: str("Acme"), approved: { booleanValue: true }, ...ws } }) };
    return null;
  };
  s.lead = (n, o) => s.post({ name: "P " + n, company: "Co " + n, email: `p${n}@x.com`, phone: "512 555 0100", ...o }); s.rows = () => s.env.sheets.Leads.d.slice(1); return s;
}
test("a flood of fake leads can't use up the emails", () => {
  const s = mk(); for (let i = 0; i < 40; i++) assert.ok(s.lead(i).ok); assert.equal(s.rows().length, 40); assert.equal(s.env.mail.length, 12);
  for (let h = 1; h < 6; h++) { s.at(3600000); for (let i = 0; i < 40; i++) s.lead(h * 100 + i); } assert.ok(s.env.mail.length <= 30);
  const low = mk(); low.env.quota = 40; low.lead(1); assert.equal(low.env.mail.length, 0); assert.equal(low.rows().length, 1);
});
test("when emails run low, codes still go out and nothing else does", () => {
  const s = mk(); s.env.quota = 20; assert.equal(s.post({ action: "invite", token: tok("maya-uid"), ws: "acme", email: "new@acme.com" }).ok, false);
  assert.ok(s.post({ action: "step", token: tok("maya-uid"), do: "send", for: "on" }).ok); assert.equal(s.env.mail.length, 1);
});
test("invites are only emailed for approved companies, and a company name is never a link", () => {
  const ask = s => s.post({ action: "invite", token: tok("maya-uid"), ws: "acme", email: "new@acme.com" }).ok;
  const no = mk({ approved: { booleanValue: false } }); assert.equal(ask(no), false); assert.equal(no.env.mail.length, 0);
  const s = mk({ name: str("Prize https://evil.example/x") }); assert.ok(ask(s)); const m = s.env.mail[0]; assert.doesNotMatch(m.htmlBody + m.subject + m.body, /https?:\/\/evil/);
});
test("nobody can pose as a customer in support, or change someone else's lead", () => {
  const s = mk(), msg = { kind: "support", message: "Please change our email", email: "maya-uid@acme.com" };
  s.lead(1, msg); assert.match(s.env.mail[0].subject, /not signed in/);
  s.lead(2, { ...msg, email: "fake@x.com", token: tok("sam-uid") }); assert.doesNotMatch(s.env.mail[1].subject, /not signed in/); assert.ok(s.rows().flat().includes("sam-uid@acme.com"));
  s.lead(3); s.lead(3, { phone: "900 555 9999", company: "Hijacked" }); const r = s.rows().find(r => r.includes("p3@x.com")); assert.ok(r.includes("Co 3")); assert.ok(r.some(x => /900 555 9999/.test(x)));
});
test("opening the address shows plain text, never a page that could run the owner's tools", () => { assert.match(String(mk().get({})), /running/); assert.doesNotMatch(String(mk().get({})), /</); });
test("with Gmail on, everything but codes goes through the mailbox, and codes keep their own limit", () => {
  const s = mk(); s.env.gmail = []; s.env.quota = 1;
  assert.ok(s.lead(1, { company: "Café 🚀 & a company name long enough to need folding" }).ok); assert.equal(s.env.gmail.length, 1); assert.equal(s.env.mail.length, 0);
  assert.match(s.env.gmail[0], /^To: owner@x\.com\r$/m); assert.match(s.env.gmail[0], /^Reply-To: p1@x\.com\r$/m);
  assert.ok(s.post({ action: "invite", token: tok("maya-uid"), ws: "acme", email: "new@acme.com" }).ok); assert.equal(s.env.gmail.length, 2);
  assert.ok(s.post({ action: "step", token: tok("maya-uid"), do: "send", for: "on" }).ok); assert.equal(s.env.mail.length, 1); assert.equal(s.env.gmail.length, 2);
});
test("if Gmail stops, emails go the old way, and it's capped each day", () => {
  const s = mk(); s.env.gmail = []; s.env.gmailDown = true; s.lead(1); assert.equal(s.env.mail.length, 1);
  const t = mk(); t.env.gmail = []; t.env.props.GMAIL_USED = JSON.stringify({ d: Math.floor(t.D ? t.D.now() / 864e5 : Date.now() / 864e5), n: 300 }); t.lead(1); assert.equal(t.env.gmail.length, 0); assert.equal(t.env.mail.length, 1);
});
