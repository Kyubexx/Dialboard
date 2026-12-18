import * as fb from "./fb.js";
const $ = id => document.getElementById(id), CFG = window.DIALBOARD_CONFIG || {};
let q = new URLSearchParams(location.search), slug = String(q.get("w") || "").toLowerCase(), side = q.get("to") === "sidebar", phone = q.get("to") === "app";
const here = "/sso?w=" + encodeURIComponent(slug) + (side ? "&to=sidebar" : phone ? "&to=app" : "");
const login = () => location.replace("/login?next=" + encodeURIComponent(here));
function card(title, text, showGo) { $("spin").hidden = true; $("card").hidden = false; $("title").textContent = title; $("text").textContent = text || ""; $("text").hidden = !text; $("go").hidden = !showGo; }

let started = false;
fb.onUser(async u => {
  if (started) return; started = true;
  if (!slug && side) {
    if (!u || !u.emailVerified) return login();
    const to = await fb.whereTo().catch(() => ({})); if (to.kind === "home") slug = to.slug;
    else { $("who").hidden = $("other").hidden = true; return card("Reload Sideboard first", "Open chrome://extensions, press the reload arrow on Dialboard, then try again."); }
  }
  if (!fb.okSlug(slug)) { $("who").hidden = $("other").hidden = true; card("That link isn't right", "Open Operations from your Dialboard page instead."); const a = document.createElement("a"); a.className = "btn b-ink b-wide"; a.href = "/login"; a.textContent = "Go to my Dialboard"; return $("go").after(a); }
  if (!side && !phone) return location.replace("/operations?w=" + encodeURIComponent(slug));
  if (!u || !u.emailVerified) return login();
  $("name").textContent = u.displayName || u.email.split("@")[0]; $("email").textContent = u.email; $("av").textContent = (u.displayName || u.email)[0].toUpperCase();
  card("Continue as", "", true);
  $("go").textContent = side ? "Unlock Host tools" : phone ? "Sign in to the app" : "Open Operations";
  if (side && fb.hasPassword()) { $("passBox").hidden = false; $("pass").focus(); } else $("go").focus();
});
const WHY = {
  "not-member": ["You're not on this team", "Ask an admin to invite the email below, or use a different account."],
  "not-set-up": ["Almost ready", "We're still setting up this Dialboard. We'll email you when it's done."],
  "ended": ["This Dialboard is paused", "The trial or plan has ended. An admin can sort it out on the Billing page."]
};
$("go").addEventListener("click", async () => {
  $("err").textContent = ""; if (side && fb.hasPassword() && !$("pass").value) { $("err").textContent = "Type your password."; return $("pass").focus(); }
  $("go").disabled = true;
  try {
    if (side) await fb.reauth($("pass").value);
    slug = await fb.realSlug(slug); const w = await fb.loadWorkspace(slug);
    if (!w.access) throw Object.assign(new Error(), { code: "not-member" });
    if (phone) {
      if (!w.links.code) throw Object.assign(new Error(), { code: "not-set-up" });
      const to = `intent://signin?grant=${await fb.makeGrant(slug)}&k=${w.links.code}&w=${slug}#Intent;scheme=dialboard;package=com.getdialboard.ops;end`;
      $("go").hidden = $("other").hidden = true; const a = document.createElement("a"); a.className = "btn b-ink b-wide"; a.id = "openApp"; a.href = to; a.textContent = "Open the Dialboard app"; $("go").after(a);
      $("title").textContent = "You're signed in"; location.href = to; return;
    }
    let to;
    if (side) to = new URL("https://" + CFG.extensionId + ".chromiumapp.org/");
    else { if (!/^https:\/\//.test(w.links.ops || "")) throw Object.assign(new Error(), { code: "not-set-up" }); to = new URL(w.links.ops); }
    to.searchParams.set("grant", await fb.makeGrant(slug));
    location.replace(to.toString());
  } catch (e) { $("go").disabled = false; if (WHY[e.code]) card(WHY[e.code][0], WHY[e.code][1], false); else $("err").textContent = fb.nice(e); }
});
$("pass").addEventListener("keydown", e => { if (e.key === "Enter") $("go").click(); });
$("other").addEventListener("click", () => fb.signOut().then(login));
