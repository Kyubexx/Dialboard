import * as fb from "./fb.js";
const $ = id => document.getElementById(id), q = new URLSearchParams(location.search), mode = q.get("mode"), code = q.get("oobCode") || "";
const show = v => ["wait", "done", "reset", "bad"].forEach(x => { $("v-" + x).hidden = x !== v; });
function done(title, text, go, href) { $("dTitle").textContent = title; $("dText").textContent = text; $("dGo").textContent = go; $("dGo").href = href; show("done"); $("dTitle").focus(); document.title = title + " · Dialboard"; }
function bad(text, go, href) { $("bText").textContent = text; if (go) { $("bGo").textContent = go; $("bGo").href = href; } show("bad"); $("bTitle").focus(); }
history.replaceState(null, "", "/verify");
let started = false;
fb.onUser(async u => {
  if (started) return; started = true;
  if (mode === "verifyEmail" || mode === "recoverEmail" || mode === "verifyAndChangeEmail") {
    try { await fb.confirmEmail(code); if (u) await fb.refreshUser().catch(() => {}); done(mode === "recoverEmail" ? "Your email is back" : "You're confirmed!", mode === "recoverEmail" ? "Your sign-in email was changed back. If you didn't ask for the change, reset your password too." : "Your email address is confirmed. Let's finish setting up.", "Continue", "/login"); }
    catch (e) {
      if (u && await fb.refreshUser().then(x => x.emailVerified, () => false)) return done("You're already confirmed", "This email address was confirmed before. You're good to go.", "Continue", "/login");
      bad(e.code === "auth/network-request-failed" ? fb.nice(e) : "Confirmation links work once. If you already confirmed, just sign in. Otherwise sign in and we'll send a new one.", "Sign in", "/login");
    }
  } else if (mode === "resetPassword") {
    try { $("rWho").textContent = await fb.resetFor(code); show("reset"); $("v-reset").pass.focus(); } catch (e) { bad("Password links work once, for an hour. Ask for a fresh one.", "Send me a new link", "/login#reset"); }
  } else bad("Open the link from your email again, or sign in.", "Sign in", "/login");
});
$("peek").onclick = () => { const i = $("v-reset").pass; i.type = i.type === "password" ? "text" : "password"; $("peek").textContent = i.type === "password" ? "Show" : "Hide"; };
$("v-reset").addEventListener("submit", async e => {
  e.preventDefault(); const p = e.target.pass.value, b = e.target.querySelector("[type=submit]"); $("rErr").textContent = "";
  if (p.length < 10) return $("rErr").textContent = "Use at least 10 characters."; if (!/[\dA-Z]/.test(p)) return $("rErr").textContent = "Add a number or a capital letter.";
  b.disabled = true; try { await fb.finishReset(code, p); done("Password saved", "Sign in with your new password.", "Sign in", "/login"); } catch (x) { $("rErr").textContent = fb.nice(x); b.disabled = false; }
});
