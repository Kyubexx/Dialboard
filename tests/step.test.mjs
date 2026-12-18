import { test } from "node:test"; import assert from "node:assert/strict"; import { makeServer } from "./gas.mjs";
const b = o => Buffer.from(JSON.stringify(o)).toString("base64url");
const tok = (uid, t, email = uid + "@acme.com") => b({ alg: "x" }) + "." + b({ user_id: uid, auth_time: t, email, pad: "x".repeat(60) }) + ".signature";
function mk() {
  const s = makeServer({ dir: "apps-script/", files: ["Code.gs"], props: { FIREBASE_PROJECT: "p" } }), db = {}; s.db = db; s.open = true;
  s.env.onFetch = (url, o) => {
    const m = /documents\/twostep\/([\w-]+)/.exec(url); if (!m) return null; const who = o.headers.Authorization.slice(7), owner = who === "owner";
    if (!owner) { const p = JSON.parse(Buffer.from(who.split(".")[1], "base64url")); if (!s.open || who.endsWith("fake") || p.user_id !== m[1]) return { code: 403, text: "{}" }; }
    if (o.method === "patch") { assert.ok(owner); db[m[1]] = JSON.parse(o.payload); return { code: 200, text: "{}" }; }
    if (o.method === "delete") { assert.ok(owner); delete db[m[1]]; return { code: 200, text: "{}" }; }
    return db[m[1]] ? { code: 200, text: JSON.stringify(db[m[1]]) } : { code: 404, text: "{}" };
  };
  s.ask = (token, o) => s.post({ action: "step", token, ...o }); s.code = () => /code: (\d{6})$/.exec(s.env.mail.at(-1).subject)[1]; return s;
}
const A = tok("maya-uid", 1700000001), B = tok("maya-uid", 1700000002), X = tok("rival-uid", 1700000003);
function on(s) { assert.ok(s.ask(A, { do: "send", for: "on" }).ok); assert.ok(s.ask(A, { do: "check", for: "on", code: s.code() }).ok); return s; }
const bad = c => (c === "000000" ? "000001" : "000000");

test("turning codes on takes a code, and that sign-in carries on", () => {
  const s = mk(); s.ask(A, { do: "send", for: "on" }); assert.equal(s.env.mail[0].to, "maya-uid@acme.com");
  assert.equal(s.ask(A, { do: "check", for: "on", code: bad(s.code()) }).ok, false); assert.equal(s.db["maya-uid"], undefined);
  assert.ok(s.ask(A, { do: "check", for: "on", code: s.code() }).ok); const st = s.ask(A, { do: "state" }); assert.ok(st.on && st.passed);
});
test("a new sign-in needs its own code, and it works once", () => {
  const s = on(mk()); assert.deepEqual([s.ask(B, { do: "state" }).on, s.ask(B, { do: "state" }).passed], [true, false]);
  s.ask(B, { do: "send" }); const c = s.code(); assert.equal(s.ask(B, { do: "check", code: c.slice(0, 3) + " " + c.slice(3) }).ok, true); assert.ok(s.ask(B, { do: "state" }).passed); assert.ok(s.ask(A, { do: "state" }).passed);
  s.at(31 * 86400000); assert.equal(s.ask(B, { do: "state" }).passed, false);
  assert.equal(s.ask(B, { do: "check", code: c }).ok, false);
});
test("guessing stops after 5, and a code dies after 10 minutes", () => {
  const s = on(mk()); s.ask(B, { do: "send" }); const c = s.code(); for (let i = 0; i < 5; i++) assert.equal(s.ask(B, { do: "check", code: bad(c) }).ok, false);
  assert.equal(s.ask(B, { do: "check", code: c }).ok, false); s.at(60000); s.ask(B, { do: "send" }); s.at(601000); assert.equal(s.ask(B, { do: "check", code: s.code() }).ok, false); assert.equal(s.ask(B, { do: "state" }).passed, false);
});
test("a stolen password can't turn codes off, send them elsewhere, or use someone else's", () => {
  const s = on(mk()), moved = tok("maya-uid", 1700000009, "thief@x.com"); s.at(60000);
  assert.equal(s.ask(B, { do: "send", for: "off" }).ok, false); assert.equal(s.ask(B, { do: "check", for: "off", code: "123456" }).ok, false);
  s.ask(moved, { do: "send" }); assert.equal(s.env.mail.at(-1).to, "maya-uid@acme.com"); const c = s.code();
  assert.equal(s.ask(B, { do: "check", code: c }).ok, false);
  assert.equal(s.ask(B, { do: "carry", old: B }).ok, false); assert.equal(s.ask(B, { do: "carry", old: X }).ok, false); assert.equal(s.ask(B, { do: "carry", old: A.replace("signature", "fake") }).ok, false);
  assert.equal(s.ask(B, { do: "state" }).passed, false); assert.equal(s.ask(A.replace("signature", "fake"), { do: "state" }).ok, false);
});
test("proving your password again keeps you in, and you can turn codes off", () => {
  const s = on(mk()); assert.ok(s.ask(B, { do: "carry", old: A }).ok); assert.ok(s.ask(B, { do: "state" }).passed);
  s.ask(B, { do: "send", for: "off" }); assert.ok(s.ask(B, { do: "check", for: "off", code: s.code() }).ok); assert.equal(s.ask(B, { do: "state" }).on, false);
});
test("emails are limited, and nothing happens before the newest rules are published", () => {
  const s = on(mk()); let n = 0; for (let i = 0; i < 10; i++) { s.at(60000); if (s.ask(B, { do: "send" }).ok) n++; } assert.ok(n <= 6);
  const t = mk(); t.open = false; assert.equal(t.ask(A, { do: "state" }).ok, false);
});
