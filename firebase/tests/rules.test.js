// Proves the security rules keep every company's data private.
// Run from the firebase/ folder:  npm install  then  npm test   (needs Java for the local test server)
import { test, before, after, beforeEach } from "node:test";
import { readFileSync } from "node:fs";
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, collection, query, where, writeBatch, serverTimestamp } from "firebase/firestore";

let env;
const people = {
  maya: { email: "maya@callcenter15.com" },     // creates callcenter15
  sam: { email: "sam@callcenter15.com" },       // same company, asks to join
  dev: { email: "dev@callcenter15.com" },       // invited
  rival: { email: "boss@rival.com" },           // another company
  gmail: { email: "someone@gmail.com" },        // personal email
  staff: { email: "hello@getdialboard.com" }    // Dialboard staff
};
const as = (who, verified = true) => env.authenticatedContext(who, { email: people[who].email, email_verified: verified }).firestore();
const anon = () => env.unauthenticatedContext().firestore();

async function create(db, uid, email, slug, name = "Call Center 15") {
  const dom = email.split("@")[1], b = writeBatch(db), at = serverTimestamp();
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
  await assertSucceeds(setDoc(doc(as("maya"), "workspaces/callcenter15/private/links"), { ops: "https://script.google.com/a/exec", display: "", panel: "" }));
});

// ── creating a workspace ──
test("signed-out visitors can read nothing", async () => {
  for (const p of ["workspaces/callcenter15", "workspaces/callcenter15/private/links", "workspaces/callcenter15/members/maya", "slugs/callcenter15", "domains/callcenter15.com"])
    await assertFails(getDoc(doc(anon(), p)));
});
test("an unverified email can't create a workspace", async () => {
  await assertFails(create(as("rival", false), "rival", people.rival.email, "rivalco"));
});
test("a personal email can't create a workspace", async () => {
  await assertFails(create(as("gmail"), "gmail", people.gmail.email, "mygig"));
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

// ── another company can't see in ──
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

// ── joining ──
test("a colleague can ask to join, but only as pending, and sees no links until approved", async () => {
  const db = as("sam");
  await assertSucceeds(getDoc(doc(db, "workspaces/callcenter15")));          // can see the company name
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

// ── inside the team ──
test("members can't do admin things", async () => {
  await member(as("sam"), "callcenter15", "sam", people.sam.email, "member", "pending");
  await updateDoc(doc(as("maya"), "workspaces/callcenter15/members/sam"), { status: "active" });
  const db = as("sam");
  await assertFails(updateDoc(doc(db, "workspaces/callcenter15/members/sam"), { role: "admin" }));
  await assertFails(updateDoc(doc(db, "workspaces/callcenter15/members/maya"), { role: "member" }));
  await assertFails(deleteDoc(doc(db, "workspaces/callcenter15/members/maya")));
  await assertFails(setDoc(doc(db, "workspaces/callcenter15/private/links"), { ops: "https://x.example", display: "", panel: "" }));
  await assertSucceeds(deleteDoc(doc(db, "workspaces/callcenter15/members/sam")));   // leaving is fine
});
test("an admin can't change or delete their own record (no locking the company out)", async () => {
  await assertFails(updateDoc(doc(as("maya"), "workspaces/callcenter15/members/maya"), { role: "member" }));
  await assertFails(deleteDoc(doc(as("maya"), "workspaces/callcenter15/members/maya")));
});
test("links must be https web addresses", async () => {
  const db = as("maya");
  await assertFails(setDoc(doc(db, "workspaces/callcenter15/private/links"), { ops: "javascript:alert(1)", display: "", panel: "" }));
  await assertFails(setDoc(doc(db, "workspaces/callcenter15/private/links"), { ops: "http://plain.example", display: "", panel: "" }));
  await assertFails(setDoc(doc(db, "workspaces/callcenter15/private/links"), { ops: "https://ok.example", extra: "x" }));
  await assertSucceeds(setDoc(doc(db, "workspaces/callcenter15/private/links"), { ops: "https://ok.example/exec", display: "https://ok.example/d", panel: "" }));
});
test("the workspace's domain and owner can't be changed", async () => {
  await assertFails(updateDoc(doc(as("maya"), "workspaces/callcenter15"), { domain: "rival.com" }));
  await assertFails(updateDoc(doc(as("maya"), "workspaces/callcenter15"), { createdBy: "rival" }));
  await assertSucceeds(updateDoc(doc(as("maya"), "workspaces/callcenter15"), { name: "CC15" }));
});
test("people only see their own login pointer", async () => {
  await assertSucceeds(setDoc(doc(as("maya"), "users/maya"), { workspace: "callcenter15" }));
  await assertFails(getDoc(doc(as("rival"), "users/maya")));
  await assertFails(setDoc(doc(as("rival"), "users/maya"), { workspace: "rivalco" }));
});

// ── Dialboard staff ──
test("staff can see every workspace and fill in links", async () => {
  const db = as("staff");
  await assertSucceeds(getDocs(collection(db, "workspaces")));
  await assertSucceeds(getDoc(doc(db, "workspaces/callcenter15/private/links")));
  await assertSucceeds(setDoc(doc(db, "workspaces/callcenter15/private/links"), { ops: "https://script.google.com/b/exec", display: "", panel: "" }));
});
test("staff access needs a verified email", async () => {
  await assertFails(getDocs(collection(as("staff", false), "workspaces")));
});

// ── billing and profile ──
test("only Dialboard staff can set a company's plan; only that company's admins can read it", async () => {
  const plan = { status: "active", plan: "Dialboard · 1 floor", price: "$199 / month", renews: "2027-01-15", payLink: "", note: "" };
  await assertFails(setDoc(doc(as("maya"), "workspaces/callcenter15/private/billing"), plan));          // admins can't mark themselves paid
  await assertSucceeds(setDoc(doc(as("staff"), "workspaces/callcenter15/private/billing"), plan));
  await assertSucceeds(getDoc(doc(as("maya"), "workspaces/callcenter15/private/billing")));
  await member(as("sam"), "callcenter15", "sam", people.sam.email, "member", "pending");
  await updateDoc(doc(as("maya"), "workspaces/callcenter15/members/sam"), { status: "active" });
  await assertFails(getDoc(doc(as("sam"), "workspaces/callcenter15/private/billing")));                // members don't see billing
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

// ── approval ──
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
