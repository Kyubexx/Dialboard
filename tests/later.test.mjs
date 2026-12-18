import { test } from "node:test"; import assert from "node:assert/strict"; import { makeServer } from "./gas.mjs";
const J = o => ({ code: 200, text: JSON.stringify(o) }), tok = u => u + "x".repeat(200);
function mk() {
  const s = makeServer({ dir: "apps-script/", files: ["Code.gs"], props: { FIREBASE_PROJECT: "p" } }); s.env.mail = []; s.users = { nia: { localId: "nia", email: "nia@acme.com", displayName: "Nia Day", emailVerified: false } };
  s.env.onFetch = (u, o) => { const d = JSON.parse(o.payload || "{}");
    if (u.includes("staffcheck")) return { code: o.headers.Authorization === "Bearer " + "s".repeat(200) ? 200 : 403, text: "{}" };
    if (u.includes("accounts:lookup")) { const x = d.localId ? s.users[d.localId[0]] : s.users[String(d.idToken).replace(/x+$/, "")]; return J({ users: x ? [x] : [] }); }
    if (u.includes("sendOobCode")) return J({ oobLink: "https://x/?oobCode=LINK-1" }); return null; };
  s.later = (u, d) => s.post({ action: "later", token: tok(u), ...d }); return s;
}
test("out of emails: they're saved, staff see them, and the link goes out once emails are back", () => {
  const s = mk(); s.env.quota = 5; const r = s.post({ action: "auth_email", kind: "verify", token: tok("nia") }); assert.deepEqual([r.ok, r.full], [false, true]);
  assert.equal(s.later("nia").waiting, false); assert.ok(s.later("nia", { save: true }).waiting); assert.ok(s.later("nia", { save: true, company: "=Acme https://evil.example", size: "11–25" }).waiting);
  assert.equal(s.env.sheets.Waiting.d.length, 2); const m = s.run("mailState_()"); assert.equal(m.full, true); assert.equal(m.waiting[0].company, "=Acme evil.example"); assert.equal(m.waiting[0].email, "nia@acme.com");
  s.run("payCheck()"); assert.equal(s.env.mail.length, 0); assert.ok(s.later("nia").waiting);
  s.env.quota = 100; s.run("payCheck()"); s.run("payCheck()"); assert.equal(s.env.mail.length, 1); assert.equal(s.env.mail[0].to, "nia@acme.com"); assert.match(s.env.mail[0].htmlBody, /oobCode=LINK-1/);
  assert.equal(s.later("nia").waiting, false); assert.equal(s.run("mailState_()").waiting.length, 0);
});
test("made-up sign-ins can't join, confirmed people never wait, and only staff see the list", () => {
  const s = mk(); assert.equal(s.later("nobody", { save: true }).ok, false); s.users.nia.emailVerified = true; assert.equal(s.later("nia", { save: true }).waiting, false); assert.equal(s.env.sheets.Waiting, undefined);
  assert.equal(s.post({ action: "mail", token: "z".repeat(200) }).waiting, undefined);
});
test("someone who confirmed another way, or deleted their account, isn't emailed", () => {
  const s = mk(); s.users.bo = { localId: "bo", email: "bo@b.com" }; s.later("nia", { save: true }); s.later("bo", { save: true }); s.users.nia.emailVerified = true; delete s.users.bo;
  s.run("payCheck()"); assert.equal(s.env.mail.length, 0); assert.equal(s.run("mailState_()").waiting.length, 0);
});
