const hex = b => Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, "0")).join("");
const sha = async t => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)));
const safe = f => { try { return f(); } catch (e) { return ""; } };
function browserId() {
  const K = "dialboard_device", ok = v => /^[a-f0-9]{32}$/.test(v || ""); let v = safe(() => localStorage.getItem(K));
  if (!ok(v)) v = safe(() => (document.cookie.match(/(?:^|; )dialboard_device=([a-f0-9]{32})/) || [])[1]);
  if (!ok(v)) v = hex(crypto.getRandomValues(new Uint8Array(16)));
  safe(() => localStorage.setItem(K, v)); safe(() => { document.cookie = `${K}=${v}; path=/; max-age=63072000; SameSite=Lax; Secure`; }); return v;
}
function drawing() {
  const c = document.createElement("canvas"); c.width = 260; c.height = 60; const g = c.getContext("2d"); g.textBaseline = "top"; g.font = "17px Arial"; g.fillStyle = "#f60"; g.fillRect(90, 4, 80, 30);
  g.fillStyle = "#069"; g.fillText("Dialboard \u{1F4DE} 0123", 4, 12); g.fillStyle = "rgba(90,200,0,.7)"; g.font = "19px Georgia"; g.fillText("Dialboard \u{1F4DE} 0123", 7, 26); return c.toDataURL();
}
function graphics() { const g = document.createElement("canvas").getContext("webgl"), x = g && g.getExtension("WEBGL_debug_renderer_info"); return g ? [g.getParameter(x ? x.UNMASKED_VENDOR_WEBGL : g.VENDOR), g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER), g.getParameter(g.MAX_TEXTURE_SIZE)].join(" ") : ""; }
function fonts() {
  const g = document.createElement("canvas").getContext("2d"), w = f => { g.font = "40px " + f; return g.measureText("mmwwii10lI@").width; }, base = w("monospace");
  return ["Arial Black", "Bahnschrift", "Calibri", "Cambria", "Candara", "Century Gothic", "Comic Sans MS", "Consolas", "Franklin Gothic Medium", "Futura", "Gill Sans", "Helvetica Neue", "Impact", "Menlo", "Optima", "Palatino", "Roboto", "Segoe UI", "Tahoma", "Ubuntu"].filter(f => w(`"${f}",monospace`) !== base).join(",");
}
export async function device() {
  const n = navigator, s = screen, tz = safe(() => Intl.DateTimeFormat().resolvedOptions().timeZone), gpu = safe(graphics), ua = n.userAgent;
  const info = { browser: (/(Edg|OPR|Firefox|Chrome|Version)\/(\d+)/.exec(ua) || ["", "Other", ""]).slice(1).join(" ").replace("Version", "Safari"), system: (/Windows NT [\d.]+|Mac OS X [\d_]+|Android \d+|iPhone OS \d+|CrOS|Linux/.exec(ua) || ["Other"])[0], screen: `${s.width}x${s.height}@${devicePixelRatio}`, timezone: tz, language: n.language, graphics: gpu.slice(0, 110), cores: n.hardwareConcurrency || "", memory: n.deviceMemory || "", touch: n.maxTouchPoints || 0 };
  const id = safe(browserId);
  const alike = /iPhone|iPad|Android/.test(ua) || (/Macintosh/.test(ua) && n.maxTouchPoints > 1);
  const fp = alike ? "" : await sha([info.system, info.screen, s.colorDepth, tz, (n.languages || []).join(), gpu, info.cores, info.memory, safe(fonts), safe(drawing)].join("|")).catch(() => "");
  return { id, fp, info: JSON.stringify(info) };
}
