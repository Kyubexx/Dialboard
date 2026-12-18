import { readFileSync } from "node:fs";
import vm from "node:vm";
import { createHash, randomUUID } from "node:crypto";

export function makeServer({ props = {}, files = ["Code.gs", "Dialboard.gs", "Features.gs", "Parse.gs"], dir = "src/server/", html = {}, tz = "America/Chicago" } = {}) {
  const env = { now: 0, fetches: [], firestore: {}, offline: false, sheets: {}, props: { ...props }, cache: new Map(), log: [] };
  const D = class extends Date { constructor(...a) { if (a.length) super(...a); else super(D.now()); } static now() { return Date.now() + env.now; } };
  const col = a => [...a].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0);
  class Range {
    constructor(sh, r, c, nr, nc) { Object.assign(this, { sh, r, c, nr, nc }); }
    getValues() { return Array.from({ length: this.nr }, (_, i) => Array.from({ length: this.nc }, (_, j) => (this.sh.d[this.r - 1 + i] || [])[this.c - 1 + j] ?? "")); }
    getValue() { return this.getValues()[0][0]; }
    setValues(v) {
      if (v.length !== this.nr || v.some(x => x.length !== this.nc)) throw new Error(`setValues size ${v.length}x${v[0] && v[0].length} for ${this.nr}x${this.nc}`);
      v.forEach((row, i) => row.forEach((x, j) => { const R = this.r - 1 + i; while (this.sh.d.length <= R) this.sh.d.push([]); const a = this.sh.d[R]; while (a.length < this.c + j) a.push(""); a[this.c - 1 + j] = typeof x === "string" && x[0] === "'" ? x.slice(1) : x === undefined || x === null ? "" : x; }));
      return this;
    }
    setValue(x) { return this.setValues([[x]]); }
    clearContent() { for (let i = 0; i < this.nr; i++) for (let j = 0; j < this.nc; j++) if (this.sh.d[this.r - 1 + i]) this.sh.d[this.r - 1 + i][this.c - 1 + j] = ""; return this; }
    setNumberFormat() { return this; }
  }
  const sheet = name => ({
    name, d: [],
    getLastRow() { let n = this.d.length; while (n && !(this.d[n - 1] || []).some(x => x !== "" && x != null)) n--; return n; },
    getLastColumn() { return Math.max(0, ...this.d.map(r => { let n = r.length; while (n && (r[n - 1] === "" || r[n - 1] == null)) n--; return n; })); },
    getRange(a, c, nr = 1, nc = 1) {
      if (typeof a === "string") { const m = /^([A-Z]+)(\d*)(?::([A-Z]+)(\d*))?$/.exec(a); const r = +(m[2] || 1); return new Range(this, r, col(m[1]), m[4] ? +m[4] - r + 1 : 1, m[3] ? col(m[3]) - col(m[1]) + 1 : 1); }
      if (nr < 1 || nc < 1) throw new Error("The number of rows in the range must be at least 1.");
      return new Range(this, a, c, nr, nc);
    },
    getDataRange() { return new Range(this, 1, 1, Math.max(1, this.getLastRow()), Math.max(1, this.getLastColumn())); },
    appendRow(r) { this.d.length = this.getLastRow(); this.d.push([]); new Range(this, this.d.length, 1, 1, r.length).setValues([r]); },
    deleteRows(r, n) { this.d.splice(r - 1, n); }, deleteRow(r) { this.d.splice(r - 1, 1); }, setFrozenRows() {}, clearContents() { this.d = []; }
  });
  const ss = { getSheetByName: n => env.sheets[n] || null, insertSheet: n => (env.sheets[n] = sheet(n)), getSpreadsheetTimeZone: () => tz, getUrl: () => "https://docs.google.com/x" };
  const cache = {
    get: k => { const e = env.cache.get(k); return e && e.exp > D.now() ? e.v : null; },
    put: (k, v, ttl = 600) => { if (Buffer.byteLength(String(v)) > 100000) throw new Error("Argument too large"); env.cache.set(k, { v: String(v), exp: D.now() + ttl * 1000 }); },
    remove: k => env.cache.delete(k), removeAll: ks => ks.forEach(k => env.cache.delete(k)),
    putAll: (o, ttl) => Object.entries(o).forEach(([k, v]) => cache.put(k, v, ttl)),
    getAll: ks => Object.fromEntries(ks.map(k => [k, cache.get(k)]).filter(x => x[1] !== null))
  };
  const propStore = { getProperty: k => (k in env.props ? env.props[k] : null), setProperty: (k, v) => { if (Buffer.byteLength(String(v)) > 9216) throw new Error("Property too large: " + k); env.props[k] = String(v); }, deleteProperty: k => delete env.props[k] };
  let held = false;
  const lock = { waitLock: () => { held = true; }, tryLock: () => (held = true), releaseLock: () => { held = false; }, hasLock: () => held };
  const out = c => ({ getContent: () => c, setMimeType() { return this; }, setTitle() { return this; }, addMetaTag() { return this; }, setXFrameOptionsMode() { return this; } });
  const fv = v => v === null ? { nullValue: null } : typeof v === "string" ? { stringValue: v } : typeof v === "boolean" ? { booleanValue: v } : typeof v === "number" ? { integerValue: String(v) } : v instanceof Date ? { timestampValue: v.toISOString() } : Array.isArray(v) ? { arrayValue: { values: v.map(fv) } } : { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fv(x)])) } };
  const sandbox = {
    console: { log() {}, error: (...a) => env.log.push(a.map(x => (x && x.stack) || String(x)).join(" ")) }, Date: D, JSON, Math, Object, Array, String, Number, Boolean, RegExp, Error, parseInt, parseFloat, isFinite, isNaN, encodeURIComponent, decodeURIComponent,
    SpreadsheetApp: { getActiveSpreadsheet: () => ss, flush() {} }, CacheService: { getScriptCache: () => cache }, PropertiesService: { getScriptProperties: () => propStore }, LockService: { getScriptLock: () => lock },
    Utilities: {
      DigestAlgorithm: { SHA_256: "sha256", MD5: "md5" }, Charset: { UTF_8: "utf8" }, getUuid: () => randomUUID(), base64Encode: s => Buffer.from(s).toString("base64"), base64EncodeWebSafe: s => Buffer.from(s).toString("base64").replace(/\+/g, "-").replace(/\//g, "_"), base64DecodeWebSafe: s => [...Buffer.from(s, "base64url")], newBlob: b => ({ getDataAsString: () => Buffer.from(b).toString("utf8") }),
      computeDigest: (a, s) => [...createHash(a).update(String(s)).digest()].map(b => (b > 127 ? b - 256 : b)),
      formatDate: (d, z, f) => { const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: z, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(d).map(x => [x.type, x.value])); return f.replace("yyyy", p.year).replace("MM", p.month).replace("dd", p.day).replace("HH", p.hour).replace("mm", p.minute); }
    },
    Session: { getActiveUser: () => ({ getEmail: () => "" }), getEffectiveUser: () => ({ getEmail: () => "owner@x.com" }), getScriptTimeZone: () => tz },
    ScriptApp: { getOAuthToken: () => "owner", getService: () => ({ getUrl: () => "https://script.google.com/macros/s/TEST/exec" }), getProjectTriggers: () => [], deleteTrigger() {}, newTrigger: () => ({ timeBased: () => ({ everyDays: () => ({ atHour: () => ({ create() {} }) }), everyMinutes: () => ({ create() {} }) }) }) },
    ContentService: { MimeType: { JSON: "json", CSV: "csv" }, createTextOutput: c => out(c) },
    HtmlService: { XFrameOptionsMode: { ALLOWALL: 1 }, createHtmlOutput: c => out(c), createHtmlOutputFromFile: f => out((env.html || html)[f] || `<script>window.BOOT = "@@BOOT@@";</script>${f}`) },
    UrlFetchApp: { fetch: (url, o = {}) => {
      env.fetches.push({ url, o }); if (env.offline) throw new Error("offline");
      if (env.onFetch) { const r = env.onFetch(url, o); if (r) return { getResponseCode: () => r.code, getContentText: () => r.text || "" }; }
      const m = /\/documents\/(.+)$/.exec(url), doc = m && env.firestore[decodeURIComponent(m[1])];
      if (o.method === "delete") { if (m) delete env.firestore[m[1]]; return { getResponseCode: () => 200, getContentText: () => "{}" }; }
      return doc ? { getResponseCode: () => 200, getContentText: () => JSON.stringify({ fields: fv(doc).mapValue.fields }) } : { getResponseCode: () => 403, getContentText: () => "{}" };
    } },
    get Gmail() { return env.gmail ? { Users: { Messages: { send: (m, who) => { if (env.gmailDown) throw new Error("down"); env.gmail.push(Buffer.from(m.raw, "base64url").toString()); return { id: "1" }; } } } } : undefined; },
    MailApp: { sendEmail: m => (env.mail ||= []).push(m), getRemainingDailyQuota: () => env.quota ?? 100 }, Logger: { log: t => env.log.push(t) }
  };
  const src = files.map(f => readFileSync(dir + f, "utf8")).join("\n");
  const script = new vm.Script(src + "\n;globalThis.__x = { doGet, doPost, run: s => eval(s) };", { filename: "server.gs" });
  const fresh = () => { held = false; const ctx = vm.createContext({ ...sandbox }); script.runInContext(ctx); return ctx.__x; };
  const parse = r => { const t = r.getContent(); try { return JSON.parse(t); } catch { return t; } };
  return { env, get: p => parse(fresh().doGet({ parameter: p })), post: b => parse(fresh().doPost({ postData: { contents: JSON.stringify(b) } })), run: s => fresh().run(s), at: ms => { env.now += ms; }, D };
}
