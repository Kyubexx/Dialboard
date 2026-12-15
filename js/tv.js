// getdialboard.com/tv?k=<setup code>: the one link a floor TV ever needs.
// It asks Dialboard where that client's app is right now, shows it full screen, and asks again every 5 minutes,
// so moving a client to a new script never means walking round the TVs.
(() => {
  const $ = id => document.getElementById(id), CFG = window.DIALBOARD_CONFIG, GOOD = /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{20,200}\/exec$/, CODE = /^[a-z0-9]{24}$/;
  const mem = { get(k) { try { return localStorage.getItem(k) || ""; } catch (e) { return ""; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} } };
  let code = (new URLSearchParams(location.search).get("k") || mem.get("tvCode")).trim().toLowerCase(), now = "", frame = null;
  function say(t, p, form) { if (frame) { frame.remove(); frame = null; now = ""; } $("msg").hidden = false; $("t").textContent = t; $("p").textContent = p; $("f").hidden = !form; if (form) $("code").focus(); }
  function show(url) {
    if (url === now) return; now = url; const f = document.createElement("iframe"); f.allow = "autoplay; fullscreen; screen-wake-lock; clipboard-write"; f.title = "Dialboard TV";
    f.src = url + "?page=display"; if (frame) frame.remove(); frame = f; document.body.append(f); $("msg").hidden = true;
  }
  async function look() {
    if (!CODE.test(code)) return say("Set up this TV", "Type the setup code for your floor. Your Dialboard admin has it on their Overview page, in the TV link.", true);
    let r; try { r = await fetch(`https://firestore.googleapis.com/v1/projects/${CFG.firebase.projectId}/databases/(default)/documents/routes/${code}`, { cache: "no-store" }); } catch (e) {}
    const url = r && r.ok ? (((await r.json().catch(() => ({}))).fields || {}).url || {}).stringValue || "" : "";
    if (GOOD.test(url)) { mem.set("tvCode", code); mem.set("tvUrl:" + code, url); return show(url); }
    if (r && r.status === 404) { mem.set("tvUrl:" + code, ""); return say("That setup code isn't in use", "Ask your Dialboard admin for the current TV link.", true); }
    const last = mem.get("tvUrl:" + code); if (GOOD.test(last)) return show(last);   // can't ask right now: keep going with the last address
    say("Can't reach Dialboard", "Check this TV's internet. It will try again by itself."); setTimeout(look, 15000);
  }
  $("f").addEventListener("submit", e => { e.preventDefault(); const v = $("code").value.trim(); code = (v.split("k=")[1] || v).toLowerCase(); look(); });
  setInterval(() => { if (CODE.test(code)) look(); }, 300000);
  look();
})();
