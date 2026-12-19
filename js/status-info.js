export const PARTS = [["site", "Website and sign-in", "🔐"], ["ops", "Operations", "🎛️"], ["tv", "TV boards", "📺"], ["crm", "CRM connections", "🔌"], ["sidebar", "Sideboard", "🧭"], ["android", "Dialboard Companion", "📱"], ["email", "Emails and messages", "✉️"]];
export const STATES = { ok: ["Working", "#3b7d00"], slow: ["Having trouble", "#9a6b00"], down: ["Down", "#c1121f"], work: ["Maintenance", "#1f4fd1"] };
export const KINDS = { down: "Something's down", slow: "Something's not right", work: "Planned maintenance", info: "Just so you know" };
const RANK = ["ok", "info", "work", "slow", "down"];
export const worst = list => list.reduce((a, b) => RANK.indexOf(b) > RANK.indexOf(a) ? b : a, "ok");
export const partName = id => (PARTS.find(p => p[0] === id) || [])[1] || "";

export const clean = v => (String(v || "").match(/\d+(\.\d+){0,3}/) || [""])[0];
export function older(a, b) {
  const x = clean(a).split("."), y = clean(b).split("."); if (!clean(a) || !clean(b)) return false;
  for (let i = 0; i < 4; i++) { const d = (+x[i] || 0) - (+y[i] || 0); if (d) return d < 0; } return false;
}
export function newest(saved) {
  const own = (window.DIALBOARD_CONFIG || {}).versions || {}, out = {};
  ["app", "sidebar", "android"].forEach(k => { const s = clean((saved || {})[k]), o = clean(own[k]); out[k] = older(s || "0", o) ? o : s || o; }); return out;
}
export function tidy(d) {
  d = d || {}; const parts = {}; PARTS.forEach(([id]) => { const s = (d.parts || {})[id]; parts[id] = STATES[s] ? s : "ok"; });
  const list = (Array.isArray(d.list) ? d.list : []).filter(n => n && n.title).map(n => ({ id: String(n.id || ""), title: String(n.title), kind: KINDS[n.kind] ? n.kind : "info", parts: (n.parts || []).filter(partName), at: +n.at || 0, done: +n.done || 0, log: (n.log || []).map(l => ({ t: +l.t || 0, x: String(l.x || "") })) }));
  return { parts, list, latest: newest(d.latest), news: String(d.news || ""), at: d.at && d.at.toMillis ? d.at.toMillis() : 0 };
}
export const openNow = s => s.list.filter(n => !n.done);
export const overall = s => worst(Object.values(s.parts).concat(openNow(s).map(n => n.kind)));
