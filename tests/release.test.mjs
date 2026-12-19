import { test } from "node:test"; import assert from "node:assert/strict";
import { NAMES, readme, layout } from "../js/release.js"; import { zip } from "../js/zip.js";
const f = (n, t) => [n, new TextEncoder().encode(t)];
test("the package has one folder per part and a READ ME FIRST", async () => {
  const p = { server: [f("Code.gs", "a")], rules: [f("firestore.rules", "b")], app: [f("Code.gs", "c"), f("operations.html", "d")], sideboard: [f("Dialboard-Sideboard.zip", "e")], companion: [f("Dialboard.apk", "g")] };
  const names = layout("5.2", p).map(x => x[0]);
  assert.deepEqual(names, ["Dialboard v5.2/READ ME FIRST.txt", "Dialboard v5.2/1 Dialboard Server/Code.gs", "Dialboard v5.2/2 Firebase rules/firestore.rules", "Dialboard v5.2/3 Company app files/Code.gs", "Dialboard v5.2/3 Company app files/operations.html", "Dialboard v5.2/4 Sideboard/Dialboard-Sideboard.zip", "Dialboard v5.2/5 Companion/Dialboard.apk"]);
  const buf = Buffer.from(await zip(layout("5.2", p)).arrayBuffer()); names.forEach(n => assert.ok(buf.includes(n), n));
});
test("a missing part is said plainly in the READ ME and left out", () => {
  const p = { server: [f("Code.gs", "a")], rules: [f("firestore.rules", "b")], app: null, sideboard: null, companion: null };
  const t = readme("5.2", p); assert.match(t, /NOT INCLUDED YET: 3 Company app files/); assert.match(t, /NOT INCLUDED YET: 5 Companion/); assert.doesNotMatch(t, /NOT INCLUDED YET: 1 Dialboard Server/);
  assert.equal(layout("5.2", p).length, 3);
});
test("the READ ME keeps to the public wording rules", () => {
  const t = readme("5.2", {}); assert.doesNotMatch(t, /google sheet|twilio/i); assert.equal(Object.keys(NAMES).length, 5);
});
