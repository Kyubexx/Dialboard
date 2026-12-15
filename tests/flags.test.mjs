import { test } from "node:test"; import assert from "node:assert/strict";
import { FLAGS, FLAG_IDS, QUESTIONS, PRESETS, PERM_IDS, defaultFlags, effectiveFlags, flagsFromAnswers, presetOf, can } from "../js/flags.js";
test("staff overrides win, then paid add-ons, then the admin's choice", () => {
  assert.equal(effectiveFlags({ macros: true }, {}, []).macros, false); assert.equal(effectiveFlags({ macros: true }, {}, ["extension"]).macros, true); assert.equal(effectiveFlags({ bingo: true }, { bingo: false }, []).bingo, false); assert.equal(effectiveFlags({ powerups: true, trivia: false }, {}, []).powerups, false);
});
test("every combination of answers gives a full set of features", () => {
  for (const q of QUESTIONS) for (const [v] of q.a) { const f = flagsFromAnswers({ [q.id]: q.multi ? [v] : v }); assert.deepEqual(Object.keys(f).sort(), [...FLAG_IDS].sort()); Object.values(f).forEach(x => assert.equal(typeof x, "boolean")); }
  assert.ok(QUESTIONS.length >= 5 && QUESTIONS.length <= 10); assert.equal(flagsFromAnswers({ fun: "numbers" }).bingo, false); assert.equal(flagsFromAnswers({ prizes: "cash" }).incentives, true);
});
test("presets are recognized and admins can do everything", () => { for (const k in PRESETS) assert.equal(presetOf(PRESETS[k].perms), k); assert.equal(presetOf({ sales_view: true }), "custom"); PERM_IDS.forEach(p => assert.ok(can({ role: "admin" }, p))); assert.equal(can({ role: "member", perms: {} }, "sales_add"), false); assert.equal(Object.keys(defaultFlags()).length, FLAGS.length); });
