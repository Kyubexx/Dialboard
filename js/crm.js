import * as fb from "./fb.js";
import { ask as post, APP_URL } from "./floor.js";
import { ask, toast } from "./ui.js";
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const CRMS = {
  hubspot: { n: "HubSpot", steps: ["In HubSpot, open <b>Settings → Integrations → Service Keys</b> and create a key.", "Turn on two permissions: <b>crm.objects.deals.read</b> and <b>crm.objects.owners.read</b>.", "Copy the key and paste it here."] },
  pipedrive: { n: "Pipedrive", steps: ["In Pipedrive, click your picture, then <b>Personal preferences → API</b>.", "Copy <b>Your personal API token</b> and paste it here. Use an account that can see everyone's deals."] },
  highlevel: { n: "HighLevel", loc: "Location ID", steps: ["In your sub-account, open <b>Settings → Private Integrations</b> and create one.", "Turn on <b>View Opportunities</b> and <b>View Users</b>, then copy the token.", "Your Location ID is under <b>Settings → Business Profile</b>."] },
  close: { n: "Close", steps: ["In Close, open <b>Settings → Developer → API Keys</b> and create a key.", "Copy it and paste it here."] },
  salesforce: { n: "Salesforce", v27: true, loc: ["Your Salesforce address", "https://acme.my.salesforce.com"], id: "Consumer Key", key: "Consumer Secret", link: true, steps: ["A Salesforce admin opens <b>Setup → External Client App Manager</b> and creates an app called Dialboard. Tick <b>Enable OAuth</b>. For the callback address, use <code>https://getdialboard.com</code>.", "Add the scope <b>Manage user data via APIs (api)</b>, tick <b>Enable Client Credentials Flow</b> and save.", "Open the app's <b>Policies</b>, turn on <b>Client Credentials Flow</b> and set <b>Run As</b> to a user who can see everyone's opportunities.", "Under <b>Settings → OAuth Settings</b>, open <b>Consumer Key and Secret</b> and copy both here."] },
  zoho: { n: "Zoho CRM", v27: true, id: "Client ID", key: "Client Secret", code: "Generated code", link: true, steps: ["A Zoho CRM admin opens <a class=\"link\" href=\"https://api-console.zoho.com\" target=\"_blank\" rel=\"noopener\">api-console.zoho.com</a>, and makes a <b>Self Client</b>.", "Open its <b>Client Secret</b> tab and copy the Client ID and Client Secret here.", "Open <b>Generate Code</b>, pick <b>10 minutes</b>, and paste this as the scope: <code class=\"crm-code\">ZohoCRM.coql.READ,ZohoCRM.modules.deals.READ,ZohoCRM.modules.accounts.READ,ZohoCRM.users.READ,ZohoCRM.settings.fields.READ</code>", "Copy the code it makes and press Connect before the 10 minutes are up. The code works once."] },
  monday: { n: "monday.com", v27: true, key: "API token", loc: ["Link to your deals board", "https://acme.monday.com/boards/1234567890"], link: true, steps: ["In monday.com, click your picture, then <b>Developers → API token</b>, and copy it. Use an account that can see the whole board.", "Open your deals board and copy the link from the address bar.", "Your board needs a status column with a label that says <b>Won</b>, and a people column for the owner."] },
  freshsales: { n: "Freshsales", v27: true, key: "API key", loc: ["Your Freshsales address", "acme.myfreshworks.com"], steps: ["In Freshsales, click your picture, then <b>Profile Settings → API Settings</b>.", "Copy the API key. The address is right below it, under <b>Bundle alias</b>.", "Use an account that can see everyone's deals."] },
  activecampaign: { n: "ActiveCampaign", v27: true, loc: ["API URL", "https://acme.api-us1.com"], steps: ["In ActiveCampaign, open <b>Settings → Developer</b>.", "Copy the <b>URL</b> and the <b>Key</b> here. Use an account that can see every pipeline."] },
  copper: { n: "Copper", v27: true, key: "API key", loc: ["Email you sign in to Copper with", "you@yourcompany.com"], steps: ["In Copper, open <b>Settings → Integrations → API Keys</b> and generate a key.", "Paste it here with the email of the account you made it from."] },
  capsule: { n: "Capsule", v27: true, key: "API token", steps: ["In Capsule, click your name, then <b>My Preferences → API Authentication Tokens</b>.", "Generate a token and paste it here. Use an account that can see everyone's opportunities."] },
  insightly: { n: "Insightly", v27: true, key: "API key", loc: ["API URL", "https://api.na1.insightly.com"], steps: ["In Insightly, click your picture, then <b>User Settings</b>, and scroll to <b>API</b>.", "Copy the API key and the API URL under it."] },
  attio: { n: "Attio", v27: true, key: "Access token", steps: ["In Attio, open <b>Workspace settings → Developers</b> and create an access token.", "Give it <b>read</b> access to <b>Records</b>, <b>Object configuration</b> and <b>User management</b>, then paste it here.", "Your deal stages need one with the word <b>Won</b> in it."] },
  dynamics: { n: "Dynamics 365", v27: true, loc: ["Your Dynamics address", "https://acme.crm.dynamics.com"], code: "Directory (tenant) ID", id: "Application (client) ID", key: "Client secret value", steps: ["A Microsoft admin opens <a class=\"link\" href=\"https://entra.microsoft.com\" target=\"_blank\" rel=\"noopener\">entra.microsoft.com</a>, then <b>App registrations → New registration</b>, and names it Dialboard.", "Copy the <b>Application (client) ID</b> and <b>Directory (tenant) ID</b> from its Overview page.", "Open <b>Certificates & secrets → New client secret</b> and copy its <b>Value</b>, not its ID.", "In the <b>Power Platform admin center</b>, open your environment, then <b>Settings → Users + permissions → Application users</b>. Add the app and give it a role that can read opportunities, accounts, contacts and users."] },
  bigin: { n: "Bigin", v27: true, id: "Client ID", key: "Client Secret", code: "Generated code", steps: ["A Bigin admin opens <a class=\"link\" href=\"https://api-console.zoho.com\" target=\"_blank\" rel=\"noopener\">api-console.zoho.com</a>, and makes a <b>Self Client</b>.", "Open its <b>Client Secret</b> tab and copy the Client ID and Client Secret here.", "Open <b>Generate Code</b>, pick <b>10 minutes</b>, and paste this as the scope: <code class=\"crm-code\">ZohoBigin.coql.READ,ZohoBigin.modules.ALL,ZohoBigin.users.READ</code>", "Copy the code it makes and press Connect before the 10 minutes are up. The code works once."] },
  bitrix24: { n: "Bitrix24", v27: true, key: "Webhook link", steps: ["In Bitrix24, open <b>Developer resources → Other → Inbound webhook</b>. Use an account that can see everyone's deals.", "Give it access to <b>CRM</b> and <b>Users</b>, and save.", "Copy the whole webhook link, like https://acme.bitrix24.com/rest/1/abc123/, and paste it here."] },
  kommo: { n: "Kommo", v27: true, key: "Long-lived token", loc: ["Your Kommo address", "https://acme.kommo.com"], steps: ["A Kommo admin opens <b>Settings → Integrations → Create integration → Private</b> and gives it access to the account's data.", "Open its <b>Keys and scopes</b> tab, press <b>Generate long-lived token</b>, and pick the latest end date.", "Copy the token right away, because Kommo shows it once."] },
  odoo: { n: "Odoo", v27: true, key: "API key", loc: ["Your Odoo address", "https://acme.odoo.com"], steps: ["This needs Odoo 19 or newer on a <b>Custom</b> plan, hosted at odoo.com.", "In Odoo, click your picture, then <b>My Preferences → Security → New API Key</b>. Use an account that can see the whole pipeline.", "Odoo keys last 3 months at most, so you'll make a new one when it ends. We'll tell you when it stops working."] },
  followupboss: { n: "Follow Up Boss", v27: true, key: "API key", steps: ["In Follow Up Boss, the account owner or an admin opens <b>Admin → API</b> and creates a key called Dialboard.", "Paste it here. Deals count when they move to a stage called <b>Closed</b>, <b>Won</b> or <b>Sold</b>."] },
  jobnimbus: { n: "JobNimbus", v27: true, key: "API key", loc: ["Job status that means sold", "Signed Contract"], steps: ["In JobNimbus, open <b>Settings → API → New API Key</b>. Pick a profile that can see every job.", "Copy the key and paste it here.", "Type the job status that means it's sold, spelled the way it is in JobNimbus."] },
  zapier: { n: "Zapier", via: true, steps: ["Start a Zap with your CRM's <b>deal won</b> trigger.", "Add <b>Webhooks by Zapier → POST</b>, paste your link, and fill in the fields below."] },
  make: { n: "Make", via: true, steps: ["Start a scenario with your CRM's <b>deal won</b> trigger.", "Add <b>HTTP → Make a request</b>, set it to POST, paste your link, and fill in the fields below."] },
  other: { n: "Another CRM", via: true, steps: ["If your CRM can send a webhook when a deal is won, point it at your link."] }
};
const LINKS = {
  salesforce: { n: "Salesforce", via: true, steps: ["In Salesforce, open <b>Setup → Flows</b> and make a record-triggered flow for opportunities that are <b>Closed Won</b>.", "Add an <b>HTTP Callout</b> action that sends a POST to your link. Already use Zapier? That works too, and it's quicker."] },
  zoho: { n: "Zoho CRM", via: true, steps: ["In Zoho, open <b>Setup → Automation → Workflow Rules</b> and make a rule for deals that are <b>Closed Won</b>.", "Add a <b>Webhook</b> action with your link, set it to POST, and add the fields below."] },
  monday: { n: "monday.com", via: true, steps: ["In Zapier or Make, start with <b>monday.com: status changes to Won</b>.", "Send it to your link with a webhook step."] }
};
const offered = () => { const now = D && Array.isArray(D.kinds) ? D.kinds : null; return Object.entries(CRMS).map(([k, c]) => !c.v27 || (now && now.includes(k)) ? [k, c] : LINKS[k] ? [k, LINKS[k]] : null).filter(Boolean); };
const choice = () => (byLink ? LINKS[pick] : (offered().find(x => x[0] === pick) || [])[1]) || CRMS[pick];
let byLink = false, root = null, slug = "", url = "", staff = false, token = "", D = null, pick = "", busy = "", err = "", state = "load", timer = 0;

export function crmTab(on, o) {
  clearInterval(timer); if (!on) return;
  root = o.root; slug = o.slug; staff = o.staff; url = String(o.ops || "").split("?")[0];
  if (!APP_URL.test(url)) { state = "setup"; return draw(true); }
  if (!D) state = "load"; draw(true); op({ op: "list" }, "", true);
  timer = setInterval(() => { if (document.visibilityState === "visible" && D) op({ op: "list" }, "", true); }, 30000);
}
const call = async ops => JSON.parse(await post(url, "POST", null, JSON.stringify({ ops })));
async function signIn() {
  const r = await call({ op: "sso", for: "crm", grant: await fb.makeGrant(slug) });
  if (r.ok && r.crm) { token = r.token; return; }
  throw Object.assign(new Error(r.msg || ""), { code: r.denied ? "denied" : r.ok || /add-on/.test(r.msg || "") ? "old" : "" });
}
async function op(body, note, quiet) {
  if (busy) return null; busy = quiet ? "quiet" : body.op; if (!quiet) { err = ""; draw(true); }
  let j = null, why = "";
  try {
    if (!token) await signIn();
    j = await call({ op: "crm", token, crm: body });
    if (j.signedOut) { token = ""; await signIn(); j = await call({ op: "crm", token, crm: body }); }
  } catch (e) {
    console.error(e); state = e.code === "old" ? "old" : D ? state : "fail";
    why = e.code === "denied" ? "Your account can't change this. Ask a workspace admin." : e.code === "permission-denied" ? (staff ? "Publish the newest rules in Firebase first, then try again." : "Your account doesn't have access right now.") : "Your floor didn't answer. Check your internet and try again.";
  }
  busy = "";
  if (!j || !j.ok) { err = why || (j && j.msg) || "Something went wrong. Try again."; if (j && j.kind !== undefined) { D = j; state = "on"; } if (!quiet && !pick) toast(err, true); draw(!quiet || !D); return null; }
  err = ""; state = "on"; const first = !D; D = j; draw(!quiet || first); if (note) toast(note); return j;
}
async function connect() {
  const v = id => (root.querySelector(id) || {}).value || "", c = choice();
  const j = await op({ op: "connect", kind: c.via ? "other" : pick, via: pick, key: v("#crmKey"), loc: v("#crmLoc"), id: v("#crmId"), code: v("#crmCode") }); if (!j) return;
  pick = ""; byLink = false; draw(true); if (c.via) return;
  const r = await op({ op: "sync" }); if (r) toast(r.added ? `Connected. ${r.added} sale${r.added === 1 ? "" : "s"} came in from today.` : "Connected. New sales will show up by themselves.");
}
const ago = t => { const s = Math.round((Date.now() - t) / 1000); return !t ? "not yet" : s < 90 ? "just now" : s < 5400 ? Math.round(s / 60) + " min ago" : s < 129600 ? Math.round(s / 3600) + " hours ago" : Math.round(s / 86400) + " days ago"; };
const money = n => n ? "$" + Number(n).toLocaleString("en-US", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }) : "No amount";
const day = d => { const x = new Date(d + "T12:00"); return isNaN(x) ? "" : x.toLocaleDateString(undefined, { month: "short", day: "numeric" }); };
const list = (l, dis) => `<div class="crm-g">${l.map(([k, c]) => `<button type="button" class="crm-t" data-pick="${k}" ${dis}><b>${c.n}</b>${c.v27 ? '<em class="pill p-invite">Beta</em>' : ""}</button>`).join("")}</div>`;
const steps = c => `<ol class="crm-steps">${c.steps.map(s => `<li>${s}</li>`).join("")}</ol>`;

function draw(force) {
  if (!root) return; const at = document.activeElement;
  if (!force && (root.contains(at) && /^(INPUT|SELECT)$/.test(at.tagName) || document.querySelector(".ui-pop"))) return;
  const dis = busy && busy !== "quiet" ? "disabled" : "", all = offered(), foot = `<p class="hint crm-foot">Dialboard only reads from your CRM and never changes it. Stuck? <a class="link" href="#support">Message us</a> and we'll set it up with you. All names belong to their owners, and Dialboard isn't affiliated with them.</p>`;
  if (state === "load") { root.innerHTML = `<div class="panel" style="margin-top:0"><h2>Connect your CRM</h2><p class="sub">Checking your floor…</p></div>`; return; }
  if (state !== "on" || (!D.kind && !pick)) {
    const note = { setup: "We're still setting up your floor. You can connect your CRM as soon as that's done.", old: staff ? "This company's copy needs the newest update before a CRM can be connected." : "Your floor needs a quick update before you can connect. Message us and we'll take care of it.", fail: err }[state];
    root.innerHTML = `<div class="panel" style="margin-top:0"><h2>Connect your CRM</h2><p class="sub">Mark a deal won, and it goes on your board by itself. Which one do you use?</p>
      ${note ? `<div class="crm-note" role="status"><span>${esc(note)}</span>${state === "fail" ? `<button type="button" class="btn b-ink" data-do="retry">Try again</button>` : ""}</div>` : ""}
      <input class="inp" id="crmFind" type="search" placeholder="Find your CRM" aria-label="Find your CRM" autocomplete="off"><p class="sub" id="crmNone" hidden>We don't have that one yet. Pick <b>Zapier</b>, <b>Make</b> or <b>Another CRM</b> below, or message us.</p>
      <h3 class="crm-h">Connects directly</h3>${list(all.filter(x => !x[1].via), note ? "disabled" : "")}<h3 class="crm-h">Sends sales to a private link</h3>${list(all.filter(x => x[1].via), note ? "disabled" : "")}${foot}</div>`; return;
  }
  if (pick) {
    const c = choice(), boxes = ["#crmLoc", "#crmId", "#crmKey", "#crmCode"], keep = boxes.map(i => (root.querySelector(i) || {}).value || ""), [locN, locP] = [].concat(c.loc || []);
    const box = (id, label, o = "") => label ? `<label class="field">${label}<input class="inp" id="${id}" autocomplete="off" spellcheck="false" autocapitalize="off" required ${o}></label>` : "";
    root.innerHTML = `<form class="panel crm-form" style="margin-top:0"><button type="button" class="link crm-back" data-do="back">← All CRMs</button><h2>Connect ${pick === "other" ? "your CRM" : c.n}</h2>
      ${c.via ? `<p class="sub">We'll make you a private link. Your CRM sends each won deal to it.</p>` : ""}${c.v27 ? `<p class="crm-note"><span>This one is new. If anything looks off, message us and we'll fix it with you.</span></p>` : ""}${steps(c)}
      ${c.via ? "" : box("crmLoc", locN, locP ? `placeholder="${locP}"` : "") + box("crmId", c.id) + box("crmKey", c.key || c.n + " key", 'type="password"') + box("crmCode", c.code)}
      ${err ? `<p class="crm-err" role="alert">${esc(err)}</p>` : ""}<button class="btn b-ink" ${dis}>${busy === "connect" ? "Checking…" : c.via ? "Make my link" : "Connect"}</button>${c.link ? `<button type="button" class="link crm-back" data-do="bylink">Can't make a key? Use a private link instead</button>` : ""}${foot}</form>`;
    boxes.forEach((b, i) => { const x = root.querySelector(b); if (x) x.value = keep[i]; }); const f = [...root.querySelectorAll(".crm-form input")].find(x => !x.value); if (f && !dis && !matchMedia("(hover:none)").matches) f.focus(); return;
  }
  const other = D.kind === "other", lost = D.users.filter(u => !u.rep).length, E = esc, sure = n => D.reps.find(r => r.toLowerCase() === String(n).toLowerCase()) || "";
  const opts = (sel, first) => first + D.reps.map(r => `<option ${r === sel ? "selected" : ""}>${E(r)}</option>`).join("");
  root.innerHTML = `<div class="panel" style="margin-top:0"><div class="ph"><div><h2>${D.err ? "⚠️ " + E(D.name) + " needs a look" : !D.on ? "Paused" : other ? "✅ Your link is ready" : "✅ " + E(D.name) + " is connected"}</h2>
      <p class="sub">${D.err ? E(D.err) : other ? "Last sale received: " + ago(D.last) : `Last checked ${ago(D.last)}. It looks for won deals about every ${(D.every || (D.kind === "highlevel" ? 180 : 60)) > 60 ? Math.round((D.every || 180) / 60) + " minutes" : "minute"} while a TV or Operations is open. Key ends in ${E(D.tail)}.`}</p></div></div>
    ${other ? `<div class="crm-link"><input class="inp" readonly aria-label="Your private link" value="${E(D.hook)}"><button type="button" class="btn b-ink" data-do="copy">Copy link</button></div>${steps(LINKS[D.via] || CRMS[D.via] || CRMS.other)}<p class="hint">Send a <b>POST</b> when a deal is won, with these fields: <code>rep</code>, <code>amount</code>, <code>company</code>, <code>product</code> and <code>id</code>. Anyone with this link can add sales, so treat it like a password.</p>` : ""}
    <div class="crm-acts">${other ? `<button type="button" class="btn b-soft" data-do="hook" ${dis}>New link</button>` : `<button type="button" class="btn b-ink" data-do="sync" ${dis}>${busy === "sync" ? "Checking…" : "Check now"}</button><button type="button" class="btn b-soft" data-do="key" ${dis}>Change key</button>`}
      <button type="button" class="btn b-soft" data-do="pause" ${dis}>${D.on ? "Pause" : "Turn back on"}</button><button type="button" class="btn b-soft" data-do="off" ${dis}>Disconnect</button></div></div>
  ${D.waiting.length ? `<div class="panel"><h2>${D.waiting.length} need${D.waiting.length === 1 ? "s" : ""} a look</h2><p class="sub">These aren't on the board yet.</p><div class="crm-l">${D.waiting.map(x => `<div class="crm-r three" data-key="${E(x.key)}"><div><b>${E(x.deal || x.business || "Deal")}</b><span>${[money(x.amount), x.who, day(x.date)].filter(Boolean).map(E).join(" · ")}</span><span>${E(x.note)}</span></div>
      <select aria-label="Who sold ${E(x.deal || "this")}">${opts((D.users.find(u => u.id === x.owner) || {}).rep || sure(x.who), `<option value="">Who sold it?</option>`)}</select><div class="crm-two"><button type="button" class="btn b-ink" data-do="add" ${dis}>Add</button><button type="button" class="btn b-soft" data-do="skip" ${dis}>Skip</button></div></div>`).join("")}</div></div>` : ""}
  ${other ? "" : `<div class="panel"><h2>Who's who</h2><p class="sub">${lost ? `${lost} ${lost === 1 ? "person isn't" : "people aren't"} matched to a rep yet. Set anyone who doesn't sell to Ignore.` : "Everyone is matched to a rep."}${D.reps.length ? "" : " Add your reps in Operations first."}</p><div class="crm-l">${D.users.map(u => `<div class="crm-r"><div><b>${E(u.name)}</b><span>${E(u.email)}</span></div><select data-user="${E(u.id)}" aria-label="Rep for ${E(u.name)}" ${dis}>${opts(u.rep, `<option value="">Pick a rep</option><option value="-" ${u.rep === "-" ? "selected" : ""}>Ignore</option>`)}</select></div>`).join("") || `<p class="sub">No people found.</p>`}</div></div>`}
  <div class="panel"><h2>How sales come in</h2><div class="crm-l"><div class="crm-r"><div><b>Product</b><span>We read it from the deal's name. This one is used when the name doesn't say.</span></div><select id="crmProduct" aria-label="Product" ${dis}><option value="">Amount only</option>${D.products.map(p => `<option value="${E(p.code)}" ${p.code === D.product ? "selected" : ""}>${E(p.name)}</option>`).join("")}</select></div>
    <label class="crm-r"><div><b>Celebrate on the TV</b><span>Each new sale plays the rep's pop-up and song.</span></div><input type="checkbox" role="switch" id="crmParty" ${D.party ? "checked" : ""} ${dis}></label></div></div>
  <div class="panel"><h2>Came in lately</h2><p class="sub">${D.recent.length ? "You can fix or remove any of these in Operations. A deal you remove won't come back." : "Nothing yet. Mark a deal won to try it."}</p><div class="crm-l">${D.recent.map(x => `<div class="crm-r"><div><b>${E(x.deal || x.business)}</b><span>${[x.who, day(x.date)].filter(Boolean).map(E).join(" · ")}</span></div><b>${money(x.amount)}</b></div>`).join("")}</div>${foot}</div>`;
}
document.addEventListener("input", e => {
  if (e.target.id !== "crmFind" || !root) return; const q = e.target.value.toLowerCase().replace(/[^a-z0-9]/g, ""), [a] = root.querySelectorAll(".crm-g"); let n = 0;
  a.querySelectorAll(".crm-t").forEach(t => { t.hidden = !!q && !(t.textContent + t.dataset.pick).toLowerCase().replace(/[^a-z0-9]/g, "").includes(q); n += !t.hidden; }); root.querySelector("#crmNone").hidden = n > 0;
});
document.addEventListener("submit", e => { if (root && root.contains(e.target)) { e.preventDefault(); if (!busy || busy === "quiet") connect(); } });
document.addEventListener("click", async e => {
  if (!root || !root.contains(e.target)) return; const p = e.target.closest("[data-pick]"), b = e.target.closest("[data-do]");
  if (p) { pick = p.dataset.pick; byLink = false; err = ""; draw(true); root.scrollIntoView({ block: "nearest" }); return; } if (!b) return; const x = b.dataset.do, row = b.closest("[data-key]");
  if (x === "bylink") { byLink = true; err = ""; draw(true); }
  if (x === "back") { pick = ""; byLink = false; err = ""; draw(true); }
  if (x === "retry") { state = "load"; draw(true); op({ op: "list" }, "", true); }
  if (x === "key") { pick = D.kind; byLink = false; err = ""; draw(true); }
  if (x === "sync") { const r = await op({ op: "sync" }); if (r) toast(r.added ? r.added + " new" : "Nothing new"); }
  if (x === "pause") op({ op: "save", on: !D.on });
  if (x === "copy") { const i = root.querySelector(".crm-link input"); i.select(); navigator.clipboard.writeText(i.value).then(() => toast("Link copied"), () => toast("Press and hold the link to copy it")); }
  if (x === "hook" && await ask({ title: "Make a new link?", text: "The old one stops working right away.", ok: "Make a new link" })) op({ op: "hook" }, "New link made");
  if (x === "off" && await ask({ title: "Disconnect your CRM?", text: "New deals stop coming in and the key is deleted. Sales already on the board stay.", ok: "Disconnect", danger: true })) op({ op: "off" }, "Disconnected");
  if (x === "add" || x === "skip") { const rep = row.querySelector("select").value; if (x === "add" && !rep) return toast("Pick who sold it", true); op({ op: x, key: row.dataset.key, rep }, x === "add" ? "On the board" : "Skipped"); }
});
document.addEventListener("change", e => {
  const s = e.target; if (!root || !root.contains(s)) return;
  if (s.dataset.user) op({ op: "save", map: { [s.dataset.user]: s.value } }, "Saved"); if (s.id === "crmProduct") op({ op: "save", product: s.value }, "Saved"); if (s.id === "crmParty") op({ op: "save", party: s.checked }, "Saved");
});
