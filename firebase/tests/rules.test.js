import { test, before, after, beforeEach } from "node:test";
import { readFileSync } from "node:fs";
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, collection, query, where, writeBatch, serverTimestamp, Timestamp } from "firebase/firestore";

let env;
const people = {
  maya: { email: "maya@callcenter15.com" },
  sam: { email: "sam@callcenter15.com" },
  dev: { email: "dev@callcenter15.com" },
  rival: { email: "boss@rival.com" },
  gmail: { email: "someone@gmail.com" },
  gmail2: { email: "other@gmail.com" },
  junk: { email: "x@mailinator.com" },
  staff: { email: "hello@getdialboard.com" }
};
const as = (who, verified = true) => env.authenticatedContext(who, { email: people[who].email, email_verified: verified }).firestore();
const anon = () => env.unauthenticatedContext().firestore();

async function create(db, uid, email, slug, name = "Call Center 15") {
  const d0 = email.split("@")[1], dom = d0 === "gmail.com" ? email : d0, b = writeBatch(db), at = serverTimestamp();
  b.set(doc(db, "workspaces", slug), { name, domain: dom, createdBy: uid, createdAt: at, size: "11–25", approved: false });
  b.set(doc(db, "slugs", slug), { at });
  b.set(doc(db, "domains", dom), { slug });
  b.set(doc(db, "workspaces", slug, "members", uid), { email, name: "", role: "admin", status: "active", at });
  return b.commit();
}
const member = (db, slug, uid, email, role, status) =>
  setDoc(doc(db, "workspaces", slug, "members", uid), { email, name: "", role, status, at: serverTimestamp() });

before(async () => {
  env = await initializeTestEnvironment({ projectId: "demo-dialboard", firestore: { rules: readFileSync("firestore.rules", "utf8"), host: "127.0.0.1", port: 8080 } });
});
after(() => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await assertSucceeds(create(as("maya"), "maya", people.maya.email, "callcenter15"));
  await assertSucceeds(updateDoc(doc(as("staff"), "workspaces/callcenter15"), { approved: true }));
  await assertSucceeds(setDoc(doc(as("staff"), "workspaces/callcenter15/private/links"), { ops: "https://script.google.com/a/exec", display: "", panel: "" }));
});

test("signed-out visitors can read nothing", async () => {
  for (const p of ["workspaces/callcenter15", "workspaces/callcenter15/private/links", "workspaces/callcenter15/members/maya", "workspaces/callcenter15/private/config", "workspaces/callcenter15/private/access", "workspaces/callcenter15/private/onboarding", "workspaces/callcenter15/private/staff", "domains/callcenter15.com", "staffcheck/me", "users/maya"])
    await assertFails(getDoc(doc(anon(), p)));
  await assertSucceeds(getDoc(doc(anon(), "slugs/callcenter15")));
  await assertFails(getDocs(collection(anon(), "slugs")));
});
test("an unverified email can't create a workspace", async () => {
  await assertFails(create(as("rival", false), "rival", people.rival.email, "rivalco"));
});
test("a personal email can set up one workspace, and never claims everyone at that provider", async () => {
  const db = as("gmail"), b = writeBatch(db), at = serverTimestamp();
  b.set(doc(db, "workspaces", "mygig"), { name: "My Gig", domain: "gmail.com", createdBy: "gmail", createdAt: at, size: "1–10", approved: false });
  b.set(doc(db, "slugs", "mygig"), { at }); b.set(doc(db, "domains", "gmail.com"), { slug: "mygig" });
  b.set(doc(db, "workspaces", "mygig", "members", "gmail"), { email: people.gmail.email, name: "", role: "admin", status: "active", at });
  await assertFails(b.commit());
  await assertSucceeds(create(as("gmail"), "gmail", people.gmail.email, "mygig"));
  await assertFails(create(as("gmail"), "gmail", people.gmail.email, "mygig2"));
  await assertFails(getDoc(doc(as("gmail2"), "workspaces/mygig")));
  await assertFails(member(as("gmail2"), "mygig", "gmail2", people.gmail2.email, "member", "pending"));
  await assertSucceeds(create(as("gmail2"), "gmail2", people.gmail2.email, "othergig"));
});
test("a throwaway email can't create a workspace", async () => {
  await assertFails(create(as("junk"), "junk", people.junk.email, "junkco"));
});
test("a company can't get a second workspace, and addresses can't be stolen", async () => {
  await assertFails(create(as("sam"), "sam", people.sam.email, "cc15-second"));
  await assertFails(create(as("rival"), "rival", people.rival.email, "callcenter15"));
});
test("reserved and malformed addresses are refused", async () => {
  await assertFails(create(as("rival"), "rival", people.rival.email, "admin"));
  await assertFails(create(as("rival"), "rival", people.rival.email, "Bad_Slug"));
});
test("a workspace can't be created without claiming the domain and the address together", async () => {
  const db = as("rival"), at = serverTimestamp();
  await assertFails(setDoc(doc(db, "workspaces/rivalco"), { name: "Rival", domain: "rival.com", createdBy: "rival", createdAt: at, size: "1–10" }));
});
test("you can't create a workspace for someone else's domain", async () => {
  const db = as("rival"), b = writeBatch(db), at = serverTimestamp();
  b.set(doc(db, "workspaces", "fake"), { name: "Fake", domain: "callcenter15.com", createdBy: "rival", createdAt: at, size: "1–10" });
  b.set(doc(db, "slugs", "fake"), { at });
  b.set(doc(db, "domains", "callcenter15.com"), { slug: "fake" });
  b.set(doc(db, "workspaces", "fake", "members", "rival"), { email: people.rival.email, name: "", role: "admin", status: "active", at });
  await assertFails(b.commit());
});
test("another company can create its own workspace", async () => {
  await assertSucceeds(create(as("rival"), "rival", people.rival.email, "rivalco", "Rival Co"));
});

test("another company can't read the workspace, its members or its links", async () => {
  const db = as("rival");
  await assertFails(getDoc(doc(db, "workspaces/callcenter15")));
  await assertFails(getDoc(doc(db, "workspaces/callcenter15/private/links")));
  await assertFails(getDoc(doc(db, "workspaces/callcenter15/members/maya")));
  await assertFails(getDocs(collection(db, "workspaces/callcenter15/members")));
  await assertFails(getDocs(collection(db, "workspaces")));
  await assertFails(getDoc(doc(db, "domains/callcenter15.com")));
});
test("another company can't add itself, approve itself, or edit anything", async () => {
  const db = as("rival");
  await assertFails(member(db, "callcenter15", "rival", people.rival.email, "member", "pending"));
  await assertFails(member(db, "callcenter15", "rival", people.rival.email, "admin", "active"));
  await assertFails(setDoc(doc(db, "workspaces/callcenter15/private/links"), { ops: "https://evil.example", display: "", panel: "" }));
  await assertFails(updateDoc(doc(db, "workspaces/callcenter15"), { name: "Pwned" }));
  await assertFails(setDoc(doc(db, "invites", people.rival.email), { slug: "callcenter15", invitedBy: "rival", at: serverTimestamp() }));
});

test("a colleague can ask to join, but only as pending, and sees no links until approved", async () => {
  const db = as("sam");
  await assertSucceeds(getDoc(doc(db, "workspaces/callcenter15")));
  await assertFails(member(db, "callcenter15", "sam", people.sam.email, "member", "active"));
  await assertFails(member(db, "callcenter15", "sam", people.sam.email, "admin", "pending"));
  await assertSucceeds(member(db, "callcenter15", "sam", people.sam.email, "member", "pending"));
  await assertFails(getDoc(doc(db, "workspaces/callcenter15/private/links")));
  await assertFails(getDocs(collection(db, "workspaces/callcenter15/members")));
  await assertFails(updateDoc(doc(db, "workspaces/callcenter15/members/sam"), { status: "active" }));
  await assertSucceeds(updateDoc(doc(as("maya"), "workspaces/callcenter15/members/sam"), { status: "active" }));
  await assertSucceeds(getDoc(doc(db, "workspaces/callcenter15/private/links")));
});
test("an invite lets that exact person in, and nobody else", async () => {
  await assertSucceeds(setDoc(doc(as("maya"), "invites", people.dev.email), { slug: "callcenter15", invitedBy: "maya", at: serverTimestamp() }));
  await assertFails(getDoc(doc(as("rival"), "invites", people.dev.email)));
  await assertSucceeds(getDoc(doc(as("dev"), "invites", people.dev.email)));
  await assertSucceeds(member(as("dev"), "callcenter15", "dev", people.dev.email, "member", "active"));
  await assertFails(member(as("rival"), "callcenter15", "rival", people.rival.email, "member", "active"));
});
test("an admin can list only their own invites", async () => {
  await setDoc(doc(as("maya"), "invites", people.dev.email), { slug: "callcenter15", invitedBy: "maya", at: serverTimestamp() });
  await assertSucceeds(getDocs(query(collection(as("maya"), "invites"), where("slug", "==", "callcenter15"))));
  await assertFails(getDocs(collection(as("maya"), "invites")));
  await assertFails(getDocs(query(collection(as("rival"), "invites"), where("slug", "==", "callcenter15"))));
});

test("members can't do admin things", async () => {
  await member(as("sam"), "callcenter15", "sam", people.sam.email, "member", "pending");
  await updateDoc(doc(as("maya"), "workspaces/callcenter15/members/sam"), { status: "active" });
  const db = as("sam");
  await assertFails(updateDoc(doc(db, "workspaces/callcenter15/members/sam"), { role: "admin" }));
  await assertFails(updateDoc(doc(db, "workspaces/callcenter15/members/maya"), { role: "member" }));
  await assertFails(deleteDoc(doc(db, "workspaces/callcenter15/members/maya")));
  await assertFails(setDoc(doc(db, "workspaces/callcenter15/private/links"), { ops: "https://x.example", display: "", panel: "" }));
  await assertSucceeds(deleteDoc(doc(db, "workspaces/callcenter15/members/sam")));
});
test("an admin can't change or delete their own record (no locking the company out)", async () => {
  await assertFails(updateDoc(doc(as("maya"), "workspaces/callcenter15/members/maya"), { role: "member" }));
  await assertFails(deleteDoc(doc(as("maya"), "workspaces/callcenter15/members/maya")));
});
test("links must be https web addresses", async () => {
  const db = as("staff");
  await assertFails(setDoc(doc(db, "workspaces/callcenter15/private/links"), { ops: "javascript:alert(1)", display: "", panel: "" }));
  await assertFails(setDoc(doc(db, "workspaces/callcenter15/private/links"), { ops: "http://plain.example", display: "", panel: "" }));
  await assertFails(setDoc(doc(db, "workspaces/callcenter15/private/links"), { ops: "https://ok.example", extra: "x" }));
  await assertSucceeds(setDoc(doc(db, "workspaces/callcenter15/private/links"), { ops: "https://ok.example/exec", display: "https://ok.example/d", panel: "" }));
});
test("the workspace's domain and owner can't be changed", async () => {
  await assertFails(updateDoc(doc(as("maya"), "workspaces/callcenter15"), { domain: "rival.com" }));
  await assertFails(updateDoc(doc(as("maya"), "workspaces/callcenter15"), { createdBy: "rival" }));
  { const db = as("maya"), b = writeBatch(db); b.set(doc(db, "names/cc15"), { ws: "callcenter15" }); b.update(doc(db, "workspaces/callcenter15"), { name: "CC15" }); await assertSucceeds(b.commit()); }
});
test("people only see their own login pointer", async () => {
  await assertSucceeds(setDoc(doc(as("maya"), "users/maya"), { workspace: "callcenter15" }));
  await assertFails(getDoc(doc(as("rival"), "users/maya")));
  await assertFails(setDoc(doc(as("rival"), "users/maya"), { workspace: "rivalco" }));
});

test("staff can see every workspace and fill in links", async () => {
  const db = as("staff");
  await assertSucceeds(getDocs(collection(db, "workspaces")));
  await assertSucceeds(getDoc(doc(db, "workspaces/callcenter15/private/links")));
  await assertSucceeds(setDoc(doc(db, "workspaces/callcenter15/private/links"), { ops: "https://script.google.com/b/exec", display: "", panel: "" }));
});
test("staff access needs a verified email", async () => {
  await assertFails(getDocs(collection(as("staff", false), "workspaces")));
});

test("only Dialboard staff can set a company's plan; only that company's admins can read it", async () => {
  const plan = { status: "active", plan: "Dialboard · 1 floor", price: "$199 / month", renews: "2027-01-15", payLink: "", note: "" };
  await assertFails(setDoc(doc(as("maya"), "workspaces/callcenter15/private/billing"), plan));
  await assertSucceeds(setDoc(doc(as("staff"), "workspaces/callcenter15/private/billing"), plan));
  await assertSucceeds(getDoc(doc(as("maya"), "workspaces/callcenter15/private/billing")));
  await member(as("sam"), "callcenter15", "sam", people.sam.email, "member", "pending");
  await updateDoc(doc(as("maya"), "workspaces/callcenter15/members/sam"), { status: "active" });
  await assertFails(getDoc(doc(as("sam"), "workspaces/callcenter15/private/billing")));
  await assertFails(getDoc(doc(as("rival"), "workspaces/callcenter15/private/billing")));
  await assertFails(setDoc(doc(as("staff"), "workspaces/callcenter15/private/billing"), { status: "free-forever" }));
  await assertFails(setDoc(doc(as("staff"), "workspaces/callcenter15/private/billing"), { status: "active", payLink: "javascript:alert(1)" }));
});
test("people can change their own name, and only their name", async () => {
  await assertSucceeds(updateDoc(doc(as("maya"), "workspaces/callcenter15/members/maya"), { name: "Maya T." }));
  await assertFails(updateDoc(doc(as("maya"), "workspaces/callcenter15/members/maya"), { name: "Maya", role: "member" }));
  await member(as("sam"), "callcenter15", "sam", people.sam.email, "member", "pending");
  await assertFails(updateDoc(doc(as("sam"), "workspaces/callcenter15/members/sam"), { name: "Sam", status: "active" }));
  await assertFails(updateDoc(doc(as("sam"), "workspaces/callcenter15/members/maya"), { name: "Hacked" }));
});

test("new companies start unapproved, can't approve themselves, and can't open links until staff approve", async () => {
  await assertSucceeds(create(as("rival"), "rival", people.rival.email, "rivalco", "Rival Co"));
  await assertFails(updateDoc(doc(as("rival"), "workspaces/rivalco"), { approved: true }));
  await assertSucceeds(setDoc(doc(as("staff"), "workspaces/rivalco/private/links"), { ops: "https://x.example/exec", display: "", panel: "" }));
  await assertFails(getDoc(doc(as("rival"), "workspaces/rivalco/private/links")));
  await assertSucceeds(updateDoc(doc(as("staff"), "workspaces/rivalco"), { approved: true }));
  await assertSucceeds(getDoc(doc(as("rival"), "workspaces/rivalco/private/links")));
});
test("a company can't create itself already approved", async () => {
  const db = as("rival"), dom = "rival.com", b = writeBatch(db), at = serverTimestamp();
  b.set(doc(db, "workspaces", "rivalco"), { name: "Rival", domain: dom, createdBy: "rival", createdAt: at, size: "1–10", approved: true });
  b.set(doc(db, "slugs", "rivalco"), { at });
  b.set(doc(db, "domains", dom), { slug: "rivalco" });
  b.set(doc(db, "workspaces", "rivalco", "members", "rival"), { email: people.rival.email, name: "", role: "admin", status: "active", at });
  await assertFails(b.commit());
});

const LATER = () => Timestamp.fromMillis(Date.now() + 7 * 86400000), PAST = () => Timestamp.fromMillis(Date.now() - 1000);
const plan = (x = {}) => ({ status: "trial", until: LATER(), locks: {}, addons: [], seats: 1, at: serverTimestamp(), ...x });
const W = "workspaces/callcenter15/private/";
async function live(x) { await assertSucceeds(setDoc(doc(as("staff"), W + "access"), plan(x))); await assertSucceeds(setDoc(doc(as("maya"), W + "config"), { flags: { trivia: true }, at: serverTimestamp() })); }
async function addSam(perms) { await member(as("sam"), "callcenter15", "sam", people.sam.email, "member", "pending"); await assertSucceeds(updateDoc(doc(as("maya"), "workspaces/callcenter15/members/sam"), Object.assign({ status: "active" }, perms ? { perms } : {}))); }
test("admins pick features; only staff set the plan, add-ons, seats and overrides", async () => {
  await live(); await addSam();
  await assertFails(setDoc(doc(as("sam"), W + "config"), { flags: { trivia: false }, at: serverTimestamp() }));
  await assertFails(setDoc(doc(as("maya"), W + "access"), plan({ status: "active", seats: 9 }))); await assertFails(updateDoc(doc(as("maya"), W + "access"), { addons: ["android"] }));
  await assertFails(setDoc(doc(as("staff"), W + "access"), plan({ status: "free" }))); await assertFails(setDoc(doc(as("staff"), W + "access"), plan({ seats: 0 }))); await assertFails(setDoc(doc(as("staff"), W + "access"), plan({ addons: ["everything"] })));
  await assertSucceeds(getDoc(doc(as("sam"), W + "access"))); await assertFails(getDoc(doc(as("rival"), W + "access"))); await assertFails(getDoc(doc(as("rival"), W + "config")));
});
test("sign-up answers and staff notes stay where they should", async () => {
  await assertSucceeds(setDoc(doc(as("maya"), W + "onboarding"), { answers: { team: "phone", goals: ["volume"] }, at: serverTimestamp() })); await addSam();
  await assertFails(getDoc(doc(as("sam"), W + "onboarding"))); await assertSucceeds(getDoc(doc(as("staff"), W + "onboarding")));
  await assertSucceeds(setDoc(doc(as("staff"), W + "staff"), { notes: "call Friday", steps: {} })); await assertFails(getDoc(doc(as("maya"), W + "staff")));
});
test("only admins set permissions, and an invite carries exactly what they picked", async () => {
  await addSam({ sales_view: true }); await assertFails(updateDoc(doc(as("sam"), "workspaces/callcenter15/members/sam"), { perms: { sales_view: true, settings_edit: true } }));
  await assertFails(updateDoc(doc(as("maya"), "workspaces/callcenter15/members/maya"), { perms: {} }));
  await assertSucceeds(setDoc(doc(as("maya"), "invites", people.dev.email), { slug: "callcenter15", invitedBy: "maya", at: serverTimestamp(), perms: { sales_view: true } }));
  const join = perms => setDoc(doc(as("dev"), "workspaces/callcenter15/members/dev"), Object.assign({ email: people.dev.email, name: "", role: "member", status: "active", at: serverTimestamp() }, perms ? { perms } : {}));
  await assertFails(join({ sales_view: true, reps_edit: true })); await assertFails(join(null)); await assertSucceeds(join({ sales_view: true }));
});
test("someone with the billing permission can read billing, and people set their own notices", async () => {
  await setDoc(doc(as("staff"), W + "billing"), { status: "trial" }); await addSam({ billing_view: true }); await assertSucceeds(getDoc(doc(as("sam"), W + "billing"))); await assertFails(setDoc(doc(as("sam"), W + "billing"), { status: "active" }));
  const me = doc(as("sam"), "workspaces/callcenter15/members/sam"); await assertSucceeds(updateDoc(me, { notify: { email: false } })); await assertFails(updateDoc(me, { notify: { email: "yes" } })); await assertFails(updateDoc(doc(as("maya"), "workspaces/callcenter15/members/sam"), { notify: { email: true } }));
});

const ID = c => c.repeat(43);
async function pass(who, id, x = {}) {
  const d = async p => (await getDoc(doc(as(who), "workspaces/callcenter15/" + p))).data(), m = await d("members/" + who), a = await d("private/access"), c = await d("private/config");
  return setDoc(doc(as(who), "grants", id), { ws: "callcenter15", uid: who, email: m.email, name: "", role: m.role, perms: m.perms || {}, flags: c.flags, locks: a.locks, addons: a.addons, seats: a.seats, status: a.status, until: a.until, at: serverTimestamp(), ...x });
}
test("a pass can't be faked: every value has to match the live records", async () => {
  await live(); await addSam({ sales_view: true });
  for (const x of [{ role: "admin" }, { perms: { sales_view: true, reps_edit: true } }, { flags: { trivia: true, macros: true } }, { seats: 50 }, { addons: ["android"] }, { status: "active" }, { until: Timestamp.fromMillis(Date.now() + 9e11) }, { uid: "maya" }, { email: people.maya.email }, { ws: "rivalco" }, { extra: 1 }]) await assertFails(pass("sam", ID("b"), x));
  await assertFails(pass("sam", "short")); await assertSucceeds(pass("sam", ID("a")));
  const g = doc(anon(), "grants", ID("a")); await assertSucceeds(getDoc(g)); await assertFails(getDocs(collection(anon(), "grants"))); await assertFails(getDoc(doc(anon(), "grants", ID("z")))); await assertFails(updateDoc(doc(as("sam"), "grants", ID("a")), { role: "admin" }));
});
test("a pass stops working the moment anything changes", async () => {
  const g = id => doc(anon(), "grants", ID(id)); await live(); await addSam({ sales_view: true });
  await pass("sam", ID("a")); await updateDoc(doc(as("maya"), "workspaces/callcenter15/members/sam"), { perms: {} }); await assertFails(getDoc(g("a")));
  await pass("sam", ID("b")); await setDoc(doc(as("maya"), W + "config"), { flags: { trivia: false }, at: serverTimestamp() }); await assertFails(getDoc(g("b")));
  await pass("sam", ID("c")); await setDoc(doc(as("staff"), W + "access"), plan({ until: PAST() })); await assertFails(getDoc(g("c"))); await assertFails(pass("sam", ID("d")));
  await live({ status: "active" }); await pass("sam", ID("e")); await assertSucceeds(getDoc(g("e"))); await deleteDoc(doc(as("maya"), "workspaces/callcenter15/members/sam")); await assertFails(getDoc(g("e")));
  await pass("maya", ID("f")); await assertSucceeds(deleteDoc(g("f"))); await assertFails(getDoc(g("f")));
});
test("Dialboard staff can open a company's Operations to help, and nobody else can pretend to", async () => {
  const W2 = "workspaces/callcenter15/", g = id => doc(anon(), "grants", ID(id)); await live(); await addSam({ sales_view: true });
  const help = async (who, id, x = {}, verified = true) => {
    const s = doc(as("staff"), W2 + "private/access"), a = (await getDoc(s)).data(), c = (await getDoc(doc(as("staff"), W2 + "private/config"))).data();
    return setDoc(doc(as(who, verified), "grants", ID(id)), { ws: "callcenter15", uid: who, email: people[who].email, name: "Dialboard support", role: "admin", perms: {}, flags: c.flags, locks: a.locks, addons: a.addons, seats: a.seats, status: a.status, until: a.until, at: serverTimestamp(), staff: true, ...x });
  };
  for (const who of ["sam", "maya", "rival"]) await assertFails(help(who, "a")); await assertFails(help("staff", "a", {}, false));
  await assertFails(pass("sam", ID("a"), { staff: true })); await assertFails(pass("sam", ID("a"), { staff: false }));
  for (const x of [{ staff: false }, { uid: "maya" }, { email: people.maya.email }, { role: "member" }, { seats: 50 }, { perms: { sales_view: true } }]) await assertFails(help("staff", "a", x));
  await assertSucceeds(help("staff", "a")); await assertSucceeds(getDoc(g("a")));
  await setDoc(doc(as("staff"), W + "access"), plan({ until: PAST() })); await assertFails(getDoc(g("a"))); await assertFails(help("staff", "b"));
});
test("the lead tracker can check who's staff, and only staff pass", async () => {
  await assertSucceeds(getDoc(doc(as("staff"), "staffcheck/me"))); await assertFails(getDoc(doc(as("maya"), "staffcheck/me"))); await assertFails(getDoc(doc(as("staff", false), "staffcheck/me")));
});

test("only staff say where a workspace's app lives; whoever holds the setup code can look it up", async () => {
  const code = "k".repeat(24), url = "https://script.google.com/macros/s/" + "A".repeat(40) + "/exec", r = (who, x = {}, c = code) => setDoc(doc(as(who), "routes", c), { ws: "callcenter15", url, at: serverTimestamp(), ...x });
  await assertFails(r("maya")); await assertFails(r("staff", {}, "short")); await assertFails(r("staff", { extra: 1 }));
  for (const bad of ["https://evil.example/exec", "https://script.google.com.evil.example/macros/s/" + "A".repeat(40) + "/exec", url + "?x=1", "javascript:alert(1)"]) await assertFails(r("staff", { url: bad }));
  await assertSucceeds(r("staff")); await assertSucceeds(getDoc(doc(anon(), "routes", code))); await assertFails(getDocs(collection(anon(), "routes")));
  await assertFails(updateDoc(doc(as("maya"), "routes", code), { url: url.replace("AAA", "BBB") })); await assertSucceeds(r("staff", { url: url.replace("AAA", "BBB") }));
  await assertFails(deleteDoc(doc(as("maya"), "routes", code))); await assertSucceeds(deleteDoc(doc(as("staff"), "routes", code)));
  await assertFails(setDoc(doc(as("maya"), "workspaces/callcenter15/private/links"), { ops: "https://ok.example/exec", display: "", panel: "" }));
});

test("a workspace's own icon: admins set it, the team sees it, and it can only be a small PNG", async () => {
  await live(); await addSam(); const icon = "data:image/png;base64," + "iVBORw0KGgo".repeat(20), put = (who, v, x = {}) => setDoc(doc(as(who), W + "brand"), { icon: v, at: serverTimestamp(), ...x });
  await assertFails(put("sam", icon)); await assertFails(put("rival", icon)); await assertSucceeds(put("maya", icon)); await assertSucceeds(getDoc(doc(as("sam"), W + "brand"))); await assertFails(getDoc(doc(as("rival"), W + "brand")));
  for (const bad of ["https://evil.example/x.png", "data:image/svg+xml;base64,AAAA", "data:image/png;base64,\"><script>", "data:image/png;base64," + "A".repeat(95000), 5]) await assertFails(put("maya", bad)); await assertFails(put("maya", icon, { extra: 1 })); await assertSucceeds(deleteDoc(doc(as("maya"), W + "brand")));
});
test("only the listed throwaway domains are refused; a company's own domain never is", async () => {
  people.odd = { email: "ceo@temp-mailroom-supplies.xyz" }; people.trash = { email: "x@yopmail.com" };
  await assertSucceeds(create(as("odd"), "odd", people.odd.email, "mailroom")); await assertFails(create(as("trash"), "trash", people.trash.email, "trashco"));
});
test("nothing is stored at the old download addresses any more", async () => { await live(); for (const p of ["files/android", W + "sidebar"]) await assertFails(setDoc(doc(as("staff"), p), { name: "x", data: "QUJD", at: serverTimestamp() })); });

test("anyone can read the status page, and only staff can change it", async () => {
  const good = () => ({ parts: { ops: "down" }, list: [{ id: "a", title: "Boards are slow", kind: "slow", parts: ["tv"], at: 1, done: 0, log: [] }], latest: { app: "2.5.0" }, news: "", at: serverTimestamp() });
  await assertSucceeds(getDoc(doc(anon(), "status/now")));
  for (const db of [anon(), as("maya"), as("rival"), as("staff", false)]) await assertFails(setDoc(doc(db, "status/now"), good()));
  await assertSucceeds(setDoc(doc(as("staff"), "status/now"), good()));
  await assertSucceeds(getDoc(doc(anon(), "status/now")));
  await assertFails(setDoc(doc(as("staff"), "status/now"), { ...good(), extra: 1 }));
  await assertFails(getDoc(doc(anon(), "status/other")));
  await assertFails(deleteDoc(doc(as("maya"), "status/now")));
});
test("a team can ask for an update, and only staff can answer", async () => {
  const p = "workspaces/callcenter15/private/request", mine = (over = {}) => ({ by: people.maya.email, have: "2.4.0", note: "", done: false, reply: "", at: serverTimestamp(), ...over });
  await assertSucceeds(setDoc(doc(as("maya"), p), mine()));
  await assertSucceeds(setDoc(doc(as("maya"), p), mine({ note: "Tonight works" })));
  await assertFails(setDoc(doc(as("maya"), p), mine({ done: true })));
  await assertFails(setDoc(doc(as("maya"), p), mine({ reply: "Done" })));
  await assertFails(setDoc(doc(as("maya"), p), mine({ by: people.sam.email })));
  await assertFails(setDoc(doc(as("rival"), p), mine({ by: people.rival.email })));
  await assertFails(getDoc(doc(as("rival"), p)));
  await assertFails(getDoc(doc(anon(), p)));
  await assertFails(updateDoc(doc(as("staff"), p), { by: "x@y.com" }));
  await assertSucceeds(updateDoc(doc(as("staff"), p), { done: true, reply: "You're on 2.5.0 now." }));
  await assertSucceeds(getDoc(doc(as("maya"), p)));
});

test("joining the line takes the last place, once, and only staff can move anyone", async () => {
  await assertSucceeds(create(as("rival"), "rival", people.rival.email, "rivalco", "Rival"));
  const join = (who, ws, n, by = ws) => { const db = as(who), b = writeBatch(db); b.set(doc(db, "queue/now"), { waiting: n, by }); b.set(doc(db, `workspaces/${ws}/private/queue`), { place: n, at: serverTimestamp() }); return b.commit(); };
  await assertFails(join("rival", "rivalco", 1));
  await assertSucceeds(setDoc(doc(as("staff"), "queue/now"), { waiting: 2, by: "" }));
  await assertFails(join("rival", "rivalco", 1)); await assertFails(join("rival", "rivalco", 5));
  await assertFails(join("rival", "callcenter15", 3));
  await assertFails(join("maya", "callcenter15", 3));
  await assertFails(setDoc(doc(as("rival"), "queue/now"), { waiting: 3, by: "rivalco" }));
  await assertFails(setDoc(doc(as("rival"), "workspaces/rivalco/private/queue"), { place: 1, at: serverTimestamp() }));
  await assertSucceeds(join("rival", "rivalco", 3));
  await assertFails(join("rival", "rivalco", 4));
  await assertFails(updateDoc(doc(as("rival"), "workspaces/rivalco/private/queue"), { place: 1 }));
  await assertSucceeds(setDoc(doc(as("staff"), "workspaces/rivalco/private/queue"), { place: 1, at: serverTimestamp() }));
  await assertSucceeds(getDoc(doc(as("rival"), "workspaces/rivalco/private/queue")));
  await assertFails(getDoc(doc(as("maya"), "workspaces/rivalco/private/queue"))); await assertFails(getDoc(doc(anon(), "queue/now")));
});
test("a waiting company can set up what doesn't need approval, and nothing else", async () => {
  await assertSucceeds(create(as("rival"), "rival", people.rival.email, "rivalco", "Rival")); const db = as("rival"), w = "workspaces/rivalco/private/";
  await assertSucceeds(setDoc(doc(db, w + "prep"), { reps: "Sam, 101", products: "Phones $450", dialer: "", notes: "", at: serverTimestamp() }));
  await assertSucceeds(setDoc(doc(db, w + "config"), { flags: { bingo: true }, at: serverTimestamp() }));
  await assertFails(setDoc(doc(db, w + "prep"), { reps: "x".repeat(7000), at: serverTimestamp() }));
  await assertFails(getDoc(doc(as("maya"), w + "prep"))); await assertFails(getDoc(doc(db, w + "links")));
  await assertFails(updateDoc(doc(db, "workspaces/rivalco"), { approved: true }));
});

test("only staff can make a setup pass, and it runs out", async () => {
  const id = "A".repeat(43), p = "setups/" + id, good = () => ({ ws: "callcenter15", at: serverTimestamp() });
  for (const db of [anon(), as("maya"), as("staff", false)]) await assertFails(setDoc(doc(db, p), good()));
  await assertFails(setDoc(doc(as("staff"), "setups/short"), good())); await assertFails(setDoc(doc(as("staff"), p), { ws: "nobody", at: serverTimestamp() }));
  await assertSucceeds(setDoc(doc(as("staff"), p), good())); await assertSucceeds(getDoc(doc(anon(), p)));
  await assertFails(getDocs(collection(anon(), "setups")));
  await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), p), { ws: "callcenter15", at: Timestamp.fromMillis(Date.now() - 11 * 60000) }));
  await assertFails(getDoc(doc(anon(), p)));
});

test("a company can rename itself, but not to a name another company uses", async () => {
  await assertSucceeds(create(as("rival"), "rival", people.rival.email, "rivalco", "Rival"));
  await assertSucceeds(setDoc(doc(as("rival"), "names/rival"), { ws: "rivalco" })); await assertSucceeds(setDoc(doc(as("maya"), "names/callcenter15"), { ws: "callcenter15" }));
  const rename = (who, ws, name, key, old) => { const db = as(who), b = writeBatch(db); if (key) b.set(doc(db, "names", key), { ws }); if (old) b.delete(doc(db, "names", old)); b.update(doc(db, "workspaces", ws), { name }); return b.commit(); };
  await assertFails(updateDoc(doc(as("maya"), "workspaces/callcenter15"), { name: "Rival!" }));
  await assertFails(rename("maya", "callcenter15", "R I V A L", "rival"));
  await assertFails(rename("maya", "callcenter15", "Bright Line", "rivalish"));
  await assertFails(setDoc(doc(as("maya"), "names/squatted"), { ws: "callcenter15" }));
  await assertSucceeds(rename("maya", "callcenter15", "Bright Line", "brightline", "callcenter15"));
  await assertSucceeds(updateDoc(doc(as("maya"), "workspaces/callcenter15"), { name: "BRIGHT line" }));
  await assertFails(deleteDoc(doc(as("rival"), "names/brightline"))); await assertFails(deleteDoc(doc(as("maya"), "names/brightline")));
  await assertFails(getDocs(collection(as("maya"), "names"))); await assertFails(getDoc(doc(anon(), "names/rival")));
});
test("a company can change its address, and nobody else's", async () => {
  await assertSucceeds(create(as("rival"), "rival", people.rival.email, "rivalco", "Rival"));
  const move = (who, ws, to, moves, alias = true) => { const db = as(who), b = writeBatch(db); if (alias) b.set(doc(db, "aliases", to), { ws, at: serverTimestamp() }); b.update(doc(db, "workspaces", ws), { address: to, moves }); return b.commit(); };
  await assertFails(move("maya", "callcenter15", "rivalco", 1)); await assertFails(move("maya", "callcenter15", "admin", 1)); await assertFails(move("maya", "callcenter15", "brightline", 1, false));
  await assertFails(move("maya", "callcenter15", "brightline", 3)); await assertFails(move("rival", "callcenter15", "brightline", 1));
  await assertFails(setDoc(doc(as("maya"), "aliases/hoarded"), { ws: "callcenter15", at: serverTimestamp() }));
  await assertSucceeds(move("maya", "callcenter15", "brightline", 1)); await assertSucceeds(getDoc(doc(anon(), "aliases/brightline")));
  await assertFails(move("rival", "rivalco", "brightline", 1));
  await assertFails(create(as("gmail"), "gmail", people.gmail.email, "brightline"));
  await assertSucceeds(move("maya", "callcenter15", "callcenter15", 2, false));
  await assertFails(updateDoc(doc(as("maya"), "workspaces/callcenter15"), { moves: 0 })); await assertFails(updateDoc(doc(as("maya"), "workspaces/callcenter15"), { approved: false }));
});

test("staff can delete a whole company, which frees its address, and nobody else can", async () => {
  const w = "workspaces/callcenter15", wipe = who => { const db = as(who), b = writeBatch(db); ["links", "config", "access", "billing", "staff", "brand", "request", "queue", "prep", "onboarding"].forEach(k => b.delete(doc(db, w, "private", k))); b.delete(doc(db, w, "members", "maya")); ["slugs/callcenter15", "domains/callcenter15.com", "names/callcenter15", w].forEach(p => b.delete(doc(db, p))); return b.commit(); };
  await assertSucceeds(setDoc(doc(as("maya"), "names/callcenter15"), { ws: "callcenter15" }));
  for (const who of ["maya", "rival"]) { await assertFails(wipe(who)); await assertFails(deleteDoc(doc(as(who), "slugs/callcenter15"))); await assertFails(deleteDoc(doc(as(who), w))); await assertFails(getDocs(query(collection(as(who), "aliases"), where("ws", "==", "callcenter15")))); }
  await assertSucceeds(getDocs(query(collection(as("staff"), "aliases"), where("ws", "==", "callcenter15"))));
  await assertSucceeds(wipe("staff"));
  await assertSucceeds(create(as("maya"), "maya", people.maya.email, "callcenter15"));
});

test("only staff can decline a company, and it can be put back or approved later", async () => {
  await assertSucceeds(create(as("rival"), "rival", people.rival.email, "rivalco", "Rival")); const p = "workspaces/rivalco", no = (reason = "We're full this month.") => ({ declined: { reason, at: serverTimestamp() } });
  for (const who of ["rival", "maya"]) await assertFails(updateDoc(doc(as(who), p), no()));
  await assertFails(updateDoc(doc(as("staff"), p), no("x".repeat(700)))); await assertFails(updateDoc(doc(as("staff"), p), { ...no(), approved: true }));
  await assertSucceeds(updateDoc(doc(as("staff"), p), no())); await assertSucceeds(getDoc(doc(as("rival"), p)));
  await assertFails(updateDoc(doc(as("rival"), p), { declined: null })); await assertFails(updateDoc(doc(as("rival"), p), { approved: true }));
  await assertSucceeds(setDoc(doc(as("staff"), "queue/now"), { waiting: 0, by: "" }));
  const db = as("rival"), b = writeBatch(db); b.set(doc(db, "queue/now"), { waiting: 1, by: "rivalco" }); b.set(doc(db, p + "/private/queue"), { place: 1, at: serverTimestamp() }); await assertFails(b.commit());
  await assertSucceeds(updateDoc(doc(as("staff"), p), { declined: null })); await assertSucceeds(updateDoc(doc(as("staff"), p), no())); await assertSucceeds(updateDoc(doc(as("staff"), p), { approved: true, declined: null }));
});

test("with email codes on, a password alone opens nothing until that sign-in's code is typed", async () => {
  const at = (t, who = "maya") => env.authenticatedContext(who, { email: people[who].email, email_verified: true, auth_time: t }).firestore(), now = Math.floor(Date.now() / 1000);
  const later = Timestamp.fromMillis(Date.now() + 864e5), past = Timestamp.fromMillis(Date.now() - 1000);
  const set = (who, ok) => env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), "twostep", who), { on: true, email: people[who].email, ok }));
  await assertSucceeds(getDoc(doc(at(now), "twostep/maya")));
  await set("maya", { [now]: later, [now - 50]: past, [now - 900]: later });
  for (const p of ["workspaces/callcenter15", "workspaces/callcenter15/private/links", "workspaces/callcenter15/members/maya", "workspaces/callcenter15/private/billing"]) {
    await assertSucceeds(getDoc(doc(at(now), p))); await assertFails(getDoc(doc(at(now - 10), p))); await assertFails(getDoc(doc(at(now - 50), p)));
  }
  await assertFails(updateDoc(doc(at(now - 10), "workspaces/callcenter15"), { size: "1–10" }));
  await assertSucceeds(getDoc(doc(at(now - 10), "twostep/maya"))); await assertFails(getDoc(doc(at(now, "rival"), "twostep/maya")));
  for (const t of [now, now - 10]) { await assertFails(setDoc(doc(at(t), "twostep/maya"), { on: false })); await assertFails(updateDoc(doc(at(t), "twostep/maya"), { on: false })); }
  await assertFails(deleteDoc(doc(at(now - 10), "twostep/maya"))); await assertFails(deleteDoc(doc(at(now - 900), "twostep/maya"))); await assertSucceeds(deleteDoc(doc(at(now), "twostep/maya")));
  await set("staff", { [now]: later }); await assertFails(getDoc(doc(at(now - 10, "staff"), "staffcheck/me"))); await assertFails(getDocs(collection(at(now - 10, "staff"), "workspaces"))); await assertSucceeds(getDocs(collection(at(now, "staff"), "workspaces")));
});
test("everything big still fits the database's limits with email codes on", async () => {
  const now = Math.floor(Date.now() / 1000), db = env.authenticatedContext("rival", { email: people.rival.email, email_verified: true, auth_time: now }).firestore();
  await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), "twostep/rival"), { on: true, email: people.rival.email, ok: { [now]: Timestamp.fromMillis(Date.now() + 864e5) } }));
  await assertSucceeds(create(db, "rival", people.rival.email, "rivalco", "Rival Co")); await assertSucceeds(setDoc(doc(db, "names/rivalco"), { ws: "rivalco" }));
  const b = writeBatch(db); b.set(doc(db, "names/rivalnew"), { ws: "rivalco" }); b.delete(doc(db, "names/rivalco")); b.update(doc(db, "workspaces/rivalco"), { name: "Rival New" }); await assertSucceeds(b.commit());
});
test("someone with email codes on can still get their pass into Operations, only after the code", async () => {
  await live(); await addSam({ sales_view: true }); const now = Math.floor(Date.now() / 1000), at = t => env.authenticatedContext("sam", { email: people.sam.email, email_verified: true, auth_time: t }).firestore();
  const d = async p => (await getDoc(doc(as("maya"), "workspaces/callcenter15/" + p))).data(), m = await d("members/sam"), a = await d("private/access"), c = await d("private/config");
  await env.withSecurityRulesDisabled(x => setDoc(doc(x.firestore(), "twostep/sam"), { on: true, email: people.sam.email, ok: { [now]: Timestamp.fromMillis(Date.now() + 864e5) } }));
  const go = (t, id) => setDoc(doc(at(t), "grants", ID(id)), { ws: "callcenter15", uid: "sam", email: m.email, name: "", role: m.role, perms: m.perms, flags: c.flags, locks: a.locks, addons: a.addons, seats: a.seats, status: a.status, until: a.until, at: serverTimestamp() });
  await assertFails(go(now - 10, "a")); await assertSucceeds(go(now, "b")); await assertSucceeds(getDoc(doc(anon(), "grants", ID("b"))));
});
test("an unapproved company's invite can't block an approved one's", async () => {
  await assertSucceeds(create(as("rival"), "rival", people.rival.email, "rivalco", "Rival Co"));
  const inv = (who, slug) => setDoc(doc(as(who), "invites", people.dev.email), { slug, invitedBy: who, at: serverTimestamp() });
  await assertSucceeds(inv("rival", "rivalco")); await assertSucceeds(inv("maya", "callcenter15")); await assertFails(inv("rival", "rivalco"));
  await assertSucceeds(updateDoc(doc(as("staff"), "workspaces/rivalco"), { approved: true })); await assertFails(inv("rival", "rivalco"));
});
test("a company name can't hold a link, and an odd email address opens nothing", async () => {
  await assertFails(create(as("rival"), "rival", people.rival.email, "rivalco", "Win https://evil.example"));
  const odd = env.authenticatedContext("odd", { email: '"x@callcenter15.com"@evil.com', email_verified: true }).firestore();
  await assertFails(getDoc(doc(odd, "workspaces/callcenter15")));
});
test("the only admin can delete their account: hand the company on, or close it, and only right after proving it's them", async () => {
  const now = Math.floor(Date.now() / 1000), at = (t, who = "maya") => env.authenticatedContext(who, { email: people[who].email, email_verified: true, auth_time: t }).firestore(), W0 = "workspaces/callcenter15";
  await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), W0 + "/members/sam"), { email: people.sam.email, name: "Sam", role: "member", status: "active", at: Timestamp.now() }));
  const go = (db, o) => { const b = writeBatch(db); if (o.promote) b.update(doc(db, W0 + "/members/sam"), { role: "admin", status: "active" }); if (o.lead) b.update(doc(db, W0), { lead: o.lead }); if (o.close) { b.delete(doc(db, W0 + "/members/sam")); b.update(doc(db, W0), { closed: { at: serverTimestamp() } }); } b.delete(doc(db, W0 + "/members/" + (o.who || "maya"))); return b.commit(); };
  await assertFails(go(at(now), {})); await assertFails(go(at(now), { lead: "sam" })); await assertFails(go(at(now), { lead: "maya" })); await assertFails(go(at(now), { lead: "nobody" }));
  await assertFails(go(at(now - 900), { promote: true, lead: "sam" })); await assertFails(go(at(now - 900), { close: true })); await assertFails(updateDoc(doc(at(now, "sam"), W0), { closed: { at: serverTimestamp() } })); await assertFails(updateDoc(doc(at(now, "rival"), W0), { closed: { at: serverTimestamp() } }));
  await assertSucceeds(go(at(now), { promote: true, lead: "sam" })); await assertFails(getDoc(doc(at(now), W0 + "/private/config")));
  await assertSucceeds(updateDoc(doc(at(now, "sam"), W0), { closed: { at: serverTimestamp() } })); await assertFails(updateDoc(doc(at(now, "sam"), W0), { closed: null })); await assertSucceeds(go(at(now, "sam"), { who: "sam" }));
  await assertFails(member(at(now, "dev"), "callcenter15", "dev", people.dev.email, "member", "pending"));
  await assertSucceeds(updateDoc(doc(as("staff"), W0), { closed: null })); await assertSucceeds(member(at(now, "dev"), "callcenter15", "dev", people.dev.email, "member", "pending"));
});
test("closing a company takes everyone out in one go", async () => {
  const now = Math.floor(Date.now() / 1000), db = env.authenticatedContext("maya", { email: people.maya.email, email_verified: true, auth_time: now }).firestore(), W0 = "workspaces/callcenter15";
  await env.withSecurityRulesDisabled(async c => { for (const u of ["sam", "a1", "a2", "a3", "a4", "a5", "a6", "a7", "a8"]) await setDoc(doc(c.firestore(), W0 + "/members/" + u), { email: u + "@callcenter15.com", name: u, role: "member", status: "active", at: Timestamp.now() }); await setDoc(doc(c.firestore(), "invites/dev@callcenter15.com"), { slug: "callcenter15", invitedBy: "maya", at: Timestamp.now() }); });
  const b = writeBatch(db); for (const u of ["sam", "a1", "a2", "a3", "a4", "a5", "a6", "a7", "a8"]) b.delete(doc(db, W0 + "/members/" + u)); b.delete(doc(db, "invites/dev@callcenter15.com")); b.update(doc(db, W0), { closed: { at: serverTimestamp() } }); b.delete(doc(db, W0 + "/members/maya"));
  await assertSucceeds(b.commit());
});
