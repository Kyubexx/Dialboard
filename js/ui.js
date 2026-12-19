const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const CHEV = '<svg viewBox="0 0 12 8" width="12" height="8" aria-hidden="true"><path d="M1 1.5l5 5 5-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
let pop = null, seq = 0;
function closePop(back) { if (!pop) return; const p = pop; pop = null; p.el.classList.add("bye"); p.btn.setAttribute("aria-expanded", "false"); setTimeout(() => p.el.remove(), 130); if (back) p.btn.focus(); }
function openPop(btn, el, width) {
  closePop(); (btn.closest("dialog") || document.body).append(el); pop = { el, btn }; btn.setAttribute("aria-expanded", "true");
  const r = btn.getBoundingClientRect(), w = Math.max(r.width, width || 0); el.style.minWidth = w + "px"; const h = el.offsetHeight, up = r.bottom + h + 12 > innerHeight && r.top > h + 12;
  el.style.left = Math.max(8, Math.min(r.left, innerWidth - el.offsetWidth - 8)) + "px"; el.style.top = (up ? r.top - h - 6 : r.bottom + 6) + "px"; el.classList.toggle("up", up); el.classList.add("hi");
}
document.addEventListener("pointerdown", e => { if (pop && !pop.el.contains(e.target) && !pop.btn.contains(e.target)) closePop(); }, true);
addEventListener("scroll", e => { if (pop && !pop.el.contains(e.target)) closePop(); }, true); addEventListener("resize", () => closePop());

function watch(el, draw) {
  const d = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value"); Object.defineProperty(el, "value", { configurable: true, get() { return d.get.call(el); }, set(v) { d.set.call(el, v); draw(); } });
  new MutationObserver(draw).observe(el, { childList: true, subtree: true, attributes: true, attributeFilter: ["disabled", "selected"] }); el.form?.addEventListener("reset", () => setTimeout(draw)); el.addEventListener("change", draw);
}
function shell(el, cls) {
  const b = document.createElement("button"); b.type = "button"; b.className = cls; b.id = "ui" + ++seq; b.setAttribute("aria-haspopup", cls === "ui-sel" ? "listbox" : "dialog"); b.setAttribute("aria-expanded", "false"); b.style.cssText = el.style.cssText;
  const lab = el.getAttribute("aria-label") || [...(el.closest("label")?.childNodes || [])].filter(n => n.nodeType === 3).map(n => n.textContent.trim()).join(" "); b.dataset.label = lab;
  el.classList.add("ui-native"); el.tabIndex = -1; el.setAttribute("aria-hidden", "true"); el.after(b); return b;
}
const fire = el => { el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true })); };
function select(s) {
  const b = shell(s, "ui-sel"); if (s.classList.contains("small") || s.closest(".ovr")) b.classList.add("small");
  const draw = () => { const o = s.options[s.selectedIndex]; b.innerHTML = `<span>${esc(o ? o.textContent : "")}</span>${CHEV}`; b.disabled = s.disabled; b.setAttribute("aria-label", b.dataset.label + ": " + (o ? o.textContent : "")); };
  draw(); watch(s, draw);
  const open = () => {
    const el = document.createElement("div"); el.className = "ui-pop ui-list"; el.setAttribute("role", "listbox"); el.tabIndex = -1; let i = Math.max(0, s.selectedIndex);
    el.innerHTML = [...s.options].map((o, n) => `<div role="option" id="${b.id}o${n}" data-n="${n}" aria-selected="${n === s.selectedIndex}">${esc(o.textContent)}</div>`).join(""); openPop(b, el);
    const go = n => { i = Math.max(0, Math.min(s.options.length - 1, n)); el.querySelectorAll(".at").forEach(x => x.classList.remove("at")); const x = el.children[i]; if (x) { x.classList.add("at"); x.scrollIntoView({ block: "nearest" }); el.setAttribute("aria-activedescendant", x.id); } };
    const pick = n => { closePop(true); if (n !== s.selectedIndex) { s.selectedIndex = n; draw(); fire(s); } };
    let typed = "", tt = 0; go(i); el.focus();
    el.onpointermove = e => { const o = e.target.closest("[data-n]"); if (o) go(+o.dataset.n); }; el.onclick = e => { const o = e.target.closest("[data-n]"); if (o) pick(+o.dataset.n); };
    el.onkeydown = e => {
      const k = e.key; if (k === "Tab") return closePop(true); if (k === "Escape") { e.preventDefault(); e.stopPropagation(); return closePop(true); } if (k === "Enter" || k === " ") { e.preventDefault(); return pick(i); }
      const to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: s.options.length - 1 }[k]; if (to !== undefined) { e.preventDefault(); return go(to); }
      if (k.length === 1) { clearTimeout(tt); typed += k.toLowerCase(); tt = setTimeout(() => { typed = ""; }, 600); const n = [...s.options].findIndex(o => o.textContent.toLowerCase().startsWith(typed)); if (n >= 0) go(n); }
    };
  };
  b.onclick = e => { e.preventDefault(); pop && pop.btn === b ? closePop() : open(); }; b.onkeydown = e => { if (["ArrowDown", "ArrowUp"].includes(e.key)) { e.preventDefault(); open(); } };
}
const p2 = n => String(n).padStart(2, "0"), key = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`, from = v => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v || ""); return m ? new Date(+m[1], m[2] - 1, +m[3]) : null; };
function date(inp) {
  const b = shell(inp, "ui-sel ui-date"), draw = () => { const d = from(inp.value), t = d ? d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric" }) : "No date"; b.innerHTML = `<span class="${d ? "" : "none"}">${t}</span><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><rect x="1.5" y="3" width="13" height="11.5" rx="3" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M1.5 7h13M5 1v3.4M11 1v3.4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>`; b.setAttribute("aria-label", b.dataset.label + ": " + t); };
  draw(); watch(inp, draw);
  b.onclick = e => {
    e.preventDefault(); if (pop && pop.btn === b) return closePop(); const el = document.createElement("div"); el.className = "ui-pop ui-cal"; el.setAttribute("role", "dialog"); el.setAttribute("aria-label", "Pick a date"); let at = from(inp.value) || new Date(), m = new Date(at.getFullYear(), at.getMonth(), 1);
    const set = v => { closePop(true); if (v !== inp.value) { inp.value = v; fire(inp); } };
    const paint = focus => {
      const first = new Date(m), today = key(new Date()); first.setDate(1 - first.getDay()); let cells = "";
      for (let i = 0; i < 42; i++) { const d = new Date(first); d.setDate(first.getDate() + i); const k = key(d); cells += `<button type="button" data-d="${k}" tabindex="${k === key(at) ? 0 : -1}" class="${d.getMonth() === m.getMonth() ? "" : "dim"} ${k === inp.value ? "on" : ""} ${k === today ? "now" : ""}" aria-label="${d.toDateString()}">${d.getDate()}</button>`; }
      el.innerHTML = `<div class="cal-h"><button type="button" data-m="-1" aria-label="Earlier">‹</button><b>${m.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</b><button type="button" data-m="1" aria-label="Later">›</button></div><div class="cal-w">${["S", "M", "T", "W", "T", "F", "S"].map(x => `<i>${x}</i>`).join("")}</div><div class="cal-g">${cells}</div><div class="cal-f">${[["Today", 0], ["Tomorrow", 1], ["In a week", 7]].map(([l, n]) => `<button type="button" data-in="${n}">${l}</button>`).join("")}${inp.required ? "" : '<button type="button" data-clear>Clear</button>'}</div>`;
      if (focus) el.querySelector(`[data-d="${key(at)}"]`)?.focus();
    };
    paint(); openPop(b, el, 296); el.querySelector('[tabindex="0"]')?.focus();
    el.onclick = e => { const t = e.target.closest("button"); if (!t) return; if (t.dataset.d) return set(t.dataset.d); if ("clear" in t.dataset) return set(""); if (t.dataset.in) { const d = new Date(); d.setDate(d.getDate() + +t.dataset.in); return set(key(d)); } m.setMonth(m.getMonth() + +t.dataset.m); paint(); };
    el.onkeydown = e => { const n = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key]; if (n && e.target.dataset.d) { e.preventDefault(); at.setDate(at.getDate() + n); m = new Date(at.getFullYear(), at.getMonth(), 1); paint(true); } if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closePop(true); } };
  };
}
export function enhance(root = document) { root.querySelectorAll("select:not(.ui-native)").forEach(select); root.querySelectorAll("input[type=date]:not(.ui-native)").forEach(date); }
new MutationObserver(l => { if (l.some(x => [...x.addedNodes].some(n => n.nodeType === 1 && (n.matches("select,input[type=date]") || n.querySelector?.("select,input[type=date]"))))) enhance(); }).observe(document.documentElement, { childList: true, subtree: true });
enhance();

export function ask(o) {
  return new Promise(res => {
    const d = document.createElement("dialog"), id = "dlg" + ++seq; d.className = "ui-dlg " + (o.wide ? "wide" : ""); d.setAttribute("aria-labelledby", id);
    d.innerHTML = `<form method="dialog" novalidate>${o.icon ? `<div class="ui-dlg-ic ${o.danger ? "bad" : ""}">${o.icon}</div>` : ""}<h2 id="${id}">${esc(o.title)}</h2>${o.text ? `<p class="sub">${esc(o.text)}</p>` : ""}${o.html || ""}<div class="err" role="alert"></div><div class="ui-dlg-go">${o.cancel === null ? "" : `<button type="button" class="btn b-soft" data-no>${esc(o.cancel || "Cancel")}</button>`}<button type="submit" class="btn ${o.danger ? "b-red" : "b-ink"}">${esc(o.ok || "OK")}</button></div></form>`;
    let out = false; const close = v => { out = v; d.classList.add("bye"); setTimeout(() => { d.close(); d.remove(); res(out); }, 170); };
    document.body.append(d); d.showModal(); d.addEventListener("cancel", e => { e.preventDefault(); if (!d.dataset.busy) close(false); }); d.addEventListener("pointerdown", e => { if (e.target === d && !d.dataset.busy && !o.sticky) close(false); });
    d.querySelector("[data-no]")?.addEventListener("click", () => close(false)); if (o.setup) o.setup(d, close);
    d.querySelector("form").addEventListener("submit", async e => {
      e.preventDefault(); if (d.dataset.busy) return; if (!o.onOk) return close(true); const b = d.querySelector("[type=submit]"), t = b.textContent, err = d.querySelector(".err"); err.textContent = ""; d.dataset.busy = "1"; b.disabled = true; b.innerHTML = '<i class="ui-spin"></i>' + esc(t);
      try { const r = await o.onOk(d); if (r !== false) { close(true); return; } } catch (x) { err.textContent = x.say || x.message || "That didn't work. Try again."; } finally { delete d.dataset.busy; b.disabled = false; b.textContent = t; }
    });
    (d.querySelector("[autofocus]") || (o.danger ? d.querySelector("[data-no]") : d.querySelector("[type=submit]")))?.focus();
  });
}
export function toast(t, bad) {
  let box = document.querySelector(".ui-toasts"); if (!box) { box = document.createElement("div"); box.className = "ui-toasts"; box.setAttribute("role", "status"); if (box.showPopover) box.popover = "manual"; document.body.append(box); }
  if (box.showPopover) { try { box.hidePopover(); } catch (e) {} box.showPopover(); }
  const el = document.createElement("div"); el.className = "ui-toast" + (bad ? " bad" : ""); el.innerHTML = `<i>${bad ? "!" : "✓"}</i><span>${esc(t)}</span>`; box.append(el); while (box.children.length > 3) box.firstChild.remove();
  setTimeout(() => { el.classList.add("bye"); setTimeout(() => el.remove(), 220); }, bad ? 5200 : 3200);
}
export function film({ title, text, src, poster, button, onButton, portrait }) {
  return ask({ title, text, wide: true, ok: button || "Got it", cancel: button ? "Close" : null, html: `<div class="ui-filmw"><video class="ui-film${portrait ? " pt" : ""}" src="${esc(src)}" poster="${esc(poster)}" loop playsinline disablepictureinpicture aria-label="${esc(title)}"></video><button type="button" class="ui-snd" hidden>🔊 Turn on sound</button></div>`, onOk: onButton,
    setup: d => {
      const v = d.querySelector("video"), b = d.querySelector(".ui-snd"); v.play().catch(() => { v.muted = true; b.hidden = false; v.play().catch(() => {}); });
      b.addEventListener("click", () => { v.muted = false; v.currentTime = 0; v.play(); b.hidden = true; }); d.addEventListener("close", () => { v.pause(); v.removeAttribute("src"); v.load(); });
    } });
}
