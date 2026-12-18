import * as fb from "./fb.js";
export async function stepBox(el, toast) {
  if (!fb.stepState) return; let on = false, sent = false, busy = false;
  const q = s => el.querySelector(s), state = await fb.stepState().catch(() => ({ off: true })); if (state.off || !await fb.stepReady()) return;
  on = !!state.on;
  function draw() {
    q("[data-st]").innerHTML = `<p class="${el.dataset.hint || "sub"}">${on ? "On. Each time you sign in, we email you 6 numbers to type." : "Off. Turn this on and nobody gets in with just your password: we email you 6 numbers each time you sign in."}</p>
      ${sent ? '<label class="field" style="margin-top:14px">Type the 6 numbers we emailed you<input class="inp" name="stepcode" inputmode="numeric" autocomplete="one-time-code" maxlength="9"></label>' : ""}
      <div class="err" role="alert" style="margin-top:8px"></div>
      <div class="row-btns"><button class="btn ${on && !sent ? "b-soft" : "b-ink"}" type="button" data-step="${sent ? "check" : "send"}">${sent ? "Confirm" : on ? "Turn off" : "Turn on"}</button>${sent ? '<button class="btn b-soft" type="button" data-step="no">Cancel</button>' : ""}</div>`;
  }
  async function act(what) {
    if (busy) return; if (what === "no") { sent = false; return draw(); }
    const b = q("[data-step]"), bad = t => { q(".err").textContent = t; }, code = sent ? q("input").value.replace(/\D/g, "") : ""; bad("");
    if (what === "check" && code.length !== 6) return bad("Type the 6 numbers from the email.");
    busy = true; b.disabled = true;
    try {
      if (what === "send") { const r = await fb.sendCode(on ? "off" : "on"); if (r.done) { on = !on; draw(); } else { sent = true; draw(); q("input").focus(); } }
      else { await fb.checkCode(on ? "off" : "on", code); on = !on; sent = false; draw(); toast(on ? "Email codes are on" : "Email codes are off"); }
    } catch (x) { bad(fb.nice(x)); } finally { busy = false; b.disabled = false; }
  }
  el.addEventListener("click", e => { const b = e.target.closest("[data-step]"); if (b) act(b.dataset.step); });
  el.addEventListener("keydown", e => { if (e.key === "Enter" && e.target.name === "stepcode") { e.preventDefault(); act("check"); } });
  draw(); el.hidden = false;
}
