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

test("the rules and the sign-up form refuse exactly the same email domains", async () => {
  const { readFileSync } = await import("node:fs"), list = [...(await import("../js/blocked-domains.js")).default].sort(), rules = readFileSync("firebase/firestore.rules", "utf8"), part = rules.slice(rules.indexOf("function disposable(d)")); assert.deepEqual([...part.slice(0, part.indexOf("]")).matchAll(/'([^']+)'/g)].map(m => m[1]).sort(), list);
});
test("nothing that needs the sidebar works without the add-on", () => { const all = Object.fromEntries(FLAG_IDS.map(f => [f, true])), e = effectiveFlags(all, {}, []); for (const f of ["scripts", "callbacks", "chat", "macros", "extension"]) assert.equal(e[f], false); assert.equal(effectiveFlags(all, {}, ["extension"]).chat, true); });

test("status page: versions compare as numbers, and odd data can't break it", async () => {
  globalThis.window = globalThis.window || {}; window.DIALBOARD_CONFIG = { versions: { app: "2.5.0", sidebar: "2.2.0", android: "1.0" } };
  const { older, clean, tidy, overall, openNow } = await import("../js/status-info.js");
  assert.ok(older("2.9.0", "2.10.0")); assert.ok(!older("2.5", "2.5.0")); assert.ok(!older("", "2.5.0")); assert.equal(clean("dialboard-2.5.0"), "2.5.0");
  assert.equal(tidy({ latest: { app: "2.4.0" } }).latest.app, "2.5.0"); assert.equal(tidy({ latest: { app: "2.6.0" } }).latest.app, "2.6.0");
  assert.equal(overall(tidy(null)), "ok"); const s = tidy({ parts: { tv: "nope", ops: "slow" }, list: [{ title: "x", kind: "down", done: 0 }, { title: "y", kind: "down", done: 5 }, null] });
  assert.equal(s.parts.tv, "ok"); assert.equal(openNow(s).length, 1); assert.equal(overall(s), "down");
});

test("every part of Dialboard carries the same version", async () => {
  const { readFileSync: f } = await import("node:fs"), v = /versions: \{ app: "([\d.]+)", sidebar: "([\d.]+)", android: "([\d.]+)", server: "([\d.]+)" \}/.exec(f("js/config.js", "utf8"));
  assert.equal(new Set([...v.slice(1), /const VERSION = "([\d.]+)"/.exec(f("apps-script/Code.gs", "utf8"))[1]]).size, 1);
});
