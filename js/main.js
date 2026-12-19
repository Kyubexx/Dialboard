{
  const $ = id => document.getElementById(id), esc = s => String(s).replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const STEPS = [
    { tag:"Live boards", c:"#10c4b0", h:"Know where the day stands.", p:"Today's sales and what's left to sell, on every TV, without asking anyone.", li:["Sales by rep and product","Inventory and targets at a glance","Any page on any screen"], img:"board" },
    { tag:"Every sale", c:"#2f6bff", h:"Every sale is a moment.", p:"Paste the sale message, or connect your CRM and skip that too. Dialboard matches the rep and products, updates your boards and reports, and throws a party on the TV with the rep's own song.", li:["Sale celebrations with each rep's song","Today's sales by rep and product, live","Targets that count themselves down"], img:"sale" },
    { tag:"Product bingo", c:"#ff3d8b", h:"Steer what gets sold.", p:"Pick the products you need moving. They land on every rep's bingo card with a star, and squares mark themselves from real sales.", li:["Focus products on every card","Marked automatically from sales","The TV calls every BINGO"], img:"pushtv" },
    { add:"Sideboard add-on", tag:"Sideboard", c:"#ff7a1a", h:"Faster, cleaner calls.", p:"A sidebar next to the dialer: a branching script that knows who's on the line, one-click callbacks on a calendar, and preset floor chat.", li:["Scripts with objection handling","Callbacks booked in one click","Preset requests only"], img:"script" },
    { add:"Sideboard add-on", tag:"Macros", c:"#8ac400", h:"One key instead of six clicks.", p:"Hotkeys and voice commands handle the repetitive clicks: log the outcome, book the callback, dial the next lead.", li:["Hotkeys and spoken commands","Switched on per rep","One rep enters sales at a time"], img:"macro" },
    { tag:"Trivia", c:"#7a5cff", h:"Training that sticks.", p:"Push a product or objection question to the floor. With Sideboard, reps answer in one tap. Right answers earn points, streaks and power-up cards.", li:["Your own questions","50/50, Steal, Guard and the Spinner","You set the pace"], img:"trivia" }
  ];
  const CARDS = window.DIALBOARD_FEATURES || [];
  const FAQ = [
    ["Won't this distract my reps?","It's built not to. Celebrations and bingo only react to real sales, so the way to 'play' is to close. Reps never leave their dialer, trivia takes one tap, chat is limited to messages you approve, and nothing appears on the TV unless you push it. Most of Dialboard is plain floor tooling: scripts, callbacks, targets and reports."],
    ["Do I need any new hardware?","No. Dialboard runs in a web browser, so any TV that can show a browser works: a smart TV, a streaming stick or a small PC. Managers run it from any browser. Sideboard for reps and Dialboard Companion for Android phones are optional add-ons."],
    ["Does it connect to our CRM?","Yes. HubSpot, Pipedrive, HighLevel and Close connect directly, and won deals show up on the board by themselves. Salesforce, Zoho, monday.com, Zapier, Make and most others can send sales to a private link. No CRM? Paste your sales or type them in."],
    ["Does it work with our dialer?","Dialboard runs beside the one you already use. Sideboard, an optional add-on, opens in Chrome right next to it, so there's nothing to switch."],
    ["Where does our sales data live?","In Dialboard's secure database on Google Cloud. It's encrypted, each company can only ever see its own data, and we never sell or share it. Want your data exported or deleted? Just ask."],
    ["Is it only for call centers?","No. Any sales team with a floor and a TV can use it: phone sales, inside sales, retail and showroom teams."],
    ["What does it cost?","The first 7 days are free. After that, pick one: $399 one time, with setup and 2 years of support included, or $49 a month, with setup and support included for as long as you're on it. You can cancel monthly anytime. There's no charge per rep either way, and tax is extra where it applies."],
    ["Can I buy just Sideboard or Companion?","No. Sideboard ($99 one time, or $19 a month) and Dialboard Companion ($49 one time, or $9 a month) are add-ons. They plug into Dialboard, so you need a Dialboard plan first, and they stop working without it. Dialboard works fine without either one."],
    ["What's Dialboard Complete?","Dialboard, Sideboard and Dialboard Companion together: $77 a month, or $547 one time."],
    ["Can I switch or cancel?","Yes. Add Sideboard or Companion any time from your account. Monthly plans can be canceled anytime, and stay on until the end of the month you've paid for. You can also switch from monthly to owning it."]
  ];

  const nav = $("nav"); const solid = () => nav.classList.toggle("solid", scrollY > 20);

  const say = $("say"), words = say.dataset.text.split(" ");
  const accent = { "dry.": "c1", "stale.": "c1", "Dialboard": "c2", "momentum": "c3", "next": "c2", "call.": "c2" };
  say.innerHTML = words.map(w => `<i class="${accent[w] || ""}">${esc(w)}</i> `).join("");
  const wordEls = [...say.querySelectorAll("i")];

  $("steps").innerHTML = STEPS.map((s, i) => `<div class="step" data-i="${i}" style="--c:${s.c}"><div class="tags"><span class="tag" style="background:${s.c}">${esc(s.tag)}</span>${s.add ? `<span class="addon">${esc(s.add)}</span>` : ""}</div><h3>${esc(s.h)}</h3><p>${esc(s.p)}</p><ul>${s.li.map(l => `<li>${esc(l)}</li>`).join("")}</ul><div class="mob"><img src="assets/${s.img}.jpg" alt="" loading="lazy"></div></div>`).join("");
  $("frame").insertAdjacentHTML("afterbegin", STEPS.map((s, i) => `<img src="assets/${s.img}.jpg" alt="${esc(s.h)}" class="${i ? "" : "on"}">`).join(""));
  $("dots").innerHTML = STEPS.map((s, i) => `<b class="${i ? "" : "on"}"></b>`).join("");
  const stepEls = [...document.querySelectorAll(".step")], frameImgs = [...$("frame").querySelectorAll("img")], dotEls = [...$("dots").children];
  let cur = -1;
  const setStep = i => { if (i === cur) return; cur = i;
    stepEls.forEach((e, k) => e.classList.toggle("on", k === i)); frameImgs.forEach((e, k) => e.classList.toggle("on", k === i));
    dotEls.forEach((e, k) => e.classList.toggle("on", k === i)); $("frame").style.setProperty("--bgc", STEPS[i].c); };
  setStep(0);

  const GROUPS = [["", "All"], ["=", "✓ In every plan"], ["=extension", "🧭 Needs Sideboard"], ["=android", "📱 Needs Companion"], ["crm", "🔌 CRM"], ["tv", "📺 On the TV"], ["games", "🎯 Games"], ["reps", "🎧 For reps"], ["boss", "📋 For managers"], ["start", "👋 Getting started"]];
  const inG = g => f => !g || (g[0] === "=" ? f[4] === g.slice(1) : f[3] === g);
  const dark = f => f[2] === "#fff", need = f => f[4] === "extension" ? "Sideboard" : f[4] === "android" ? "Companion" : "";
  const rail = $("rail"), puck = $("puck"), stepW = () => slots.length > 1 ? slots[1].offsetLeft - slots[0].offsetLeft : rail.clientWidth;
  let slots = [], shown = CARDS, live = null;
  $("chips").innerHTML = GROUPS.map(([k, t], i) => `<button type="button" data-g="${k}" aria-pressed="${!i}">${t} <i>${CARDS.filter(inG(k)).length}</i></button>`).join("");
  function deal(g) {
    shown = CARDS.filter(inG(g)); live = null;
    rail.innerHTML = shown.map(f => `<div class="card"><button type="button" class="card-in${dark(f) ? " lt" : ""}" data-f="${f[0]}" style="--c:${f[1]}"><span class="pic"><img src="assets/f/${f[0]}.jpg" alt="" loading="lazy" draggable="false" width="720" height="786"></span><b>${esc(f[5])}</b><span class="line">${esc(f[7])}</span><span class="foot"><span class="go">▶ Watch</span>${need(f) ? `<span class="nd plus">+ ${need(f)} $${f[4] === "android" ? "49 or $9/mo" : "99 or $19/mo"}</span>` : `<span class="nd">✓ In the plan</span>`}</span></button></div>`).join("");
    slots = [...rail.children];
  }
  deal("");
  let lean = 0, speed = 0, lastLeft = 0, busy = false, inside = false, mx = 0, my = 0, px = 0, py = 0, grab = null, glide = 0;
  function turn() {
    const mid = rail.scrollLeft + rail.clientWidth / 2, w = stepW();
    slots.forEach(s => { const d = Math.max(-3, Math.min(3, (s.offsetLeft + s.offsetWidth / 2 - mid) / w)); s.firstElementChild.style.transform = reduce ? "" : `translateY(${(d * d * 20).toFixed(1)}px) rotate(${(d * 6 + lean).toFixed(2)}deg)`; });
  }
  function frame() {
    const left = rail.scrollLeft; speed += (left - lastLeft - speed) * .25; lastLeft = left;
    lean += (Math.max(-7, Math.min(7, -speed * .16)) - lean) * .18; turn();
    px += (mx - px) * .24; py += (my - py) * .24; puck.style.transform = `translate(${px.toFixed(1)}px,${py.toFixed(1)}px)`; puck.style.setProperty("--v", Math.min(1, Math.abs(speed) / 26).toFixed(2));
    if (inside || grab || Math.abs(speed) > .05 || Math.abs(lean) > .02) requestAnimationFrame(frame); else { busy = false; lean = 0; turn(); }
  }
  const wake = () => { if (busy || reduce) return; busy = true; lastLeft = rail.scrollLeft; requestAnimationFrame(frame); };
  rail.scrollLeft = stepW() * 2; turn(); addEventListener("resize", turn);
  const clip = Object.assign(document.createElement("video"), { muted: true, loop: true, playsInline: true, preload: "auto" }); clip.setAttribute("aria-hidden", "true");
  let near = false, rest = 0;
  const middle = () => Math.max(0, Math.min(slots.length - 1, Math.round(rail.scrollLeft / stepW())));
  function settleClip() {
    const i = middle(), id = shown[i][0]; $("count").textContent = `${i + 1} of ${shown.length}`;
    if (reduce || !near || $("fx").open) { clip.pause(); return; }
    if (live !== id) { live = id; clip.classList.remove("on"); clip.src = `assets/f/${id}-card.mp4`; slots[i].querySelector(".pic").append(clip); }
    clip.play().then(() => clip.classList.add("on"), () => {});
  }
  const later = () => { clearTimeout(rest); rest = setTimeout(settleClip, 180); $("count").textContent = `${middle() + 1} of ${shown.length}`; };
  rail.addEventListener("scroll", () => { wake(); later(); }, { passive: true }); later();
  new IntersectionObserver(es => { near = es[0].isIntersecting; settleClip(); }, { threshold: .3 }).observe(rail);
  $("chips").addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    [...$("chips").children].forEach(x => x.setAttribute("aria-pressed", x === b)); deal(b.dataset.g);
    rail.scrollTo({ left: 0, behavior: "instant" }); lastLeft = rail.scrollLeft; turn(); later(); b.scrollIntoView({ block: "nearest", inline: "center", behavior: reduce ? "auto" : "smooth" });
  });
  let moved = false;
  const show = on => { inside = on; puck.classList.toggle("on", on || !!grab); if (on) wake(); };
  rail.addEventListener("pointerenter", e => { if (e.pointerType !== "mouse" || reduce) return; if (!grab) { px = mx = e.clientX; py = my = e.clientY; } show(true); });
  rail.addEventListener("pointerleave", () => show(false));
  rail.addEventListener("pointerdown", e => { if (e.pointerType !== "mouse" || e.button) return; cancelAnimationFrame(glide); rail.classList.add("drag"); puck.classList.add("held"); grab = { x: e.clientX, left: rail.scrollLeft, last: e.clientX, t: performance.now(), v: 0 }; moved = false; wake(); });
  addEventListener("pointermove", e => {
    mx = e.clientX; my = e.clientY; if (!grab) return; if (Math.abs(e.clientX - grab.x) > 6) moved = true; const t = performance.now();
    grab.v = .7 * (e.clientX - grab.last) / Math.max(1, t - grab.t) + .3 * grab.v; grab.last = e.clientX; grab.t = t; rail.scrollLeft = grab.left - (e.clientX - grab.x);
  });
  const drop = () => {
    if (!grab) return; let v = performance.now() - grab.t > 80 ? 0 : -grab.v * 16; grab = null; puck.classList.remove("held"); puck.classList.toggle("on", inside);
    const settle = () => { const w = stepW(); rail.scrollTo({ left: Math.round(rail.scrollLeft / w) * w, behavior: reduce ? "auto" : "smooth" }); setTimeout(() => { if (!grab) rail.classList.remove("drag"); }, 520); };
    const slide = () => { if (Math.abs(v) < 1) return settle(); rail.scrollLeft += v; v *= .93; glide = requestAnimationFrame(slide); };
    reduce ? settle() : slide();
  };
  addEventListener("pointerup", drop); addEventListener("pointercancel", drop); rail.addEventListener("dragstart", e => e.preventDefault());
  const go = n => rail.scrollTo({ left: (Math.round(rail.scrollLeft / stepW()) + n) * stepW(), behavior: reduce ? "auto" : "smooth" });
  $("prev").addEventListener("click", () => go(-1)); $("next").addEventListener("click", () => go(1));
  rail.addEventListener("keydown", e => { const n = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (n) { e.preventDefault(); go(n); } });

  const fx = $("fx"), byId = id => CARDS.find(f => f[0] === id), clamp = v => Math.max(0, Math.min(1, v)), out = t => 1 - Math.pow(1 - clamp(t), 3);
  const SWOOSH = "cubic-bezier(.3,.9,.2,1)";
  let ours = false, cameFrom = null, sound = false, muteAll = false, S = null, closing = null;
  const PLAN = { price: 399, mo: 49 }, ADD = { extension: { name: "Sideboard", price: 99, mo: 19 }, android: { name: "Companion", price: 49, mo: 9 } }, orMo = (n, plus) => `One time, or <b>${plus ? "+" : ""}$${n} a month</b>. Plus tax.`;
  const buysFor = needs => needs ? ["plan", "p+" + needs, "complete"] : ["plan", "complete"];
  const buyOf = k => k === "plan" ? ["Dialboard", PLAN.price, PLAN.mo] : k === "complete" ? ["Dialboard Complete", PLAN.price + ADD.extension.price + ADD.android.price, PLAN.mo + ADD.extension.mo + ADD.android.mo]
    : k.startsWith("p+") ? ["Dialboard + " + ADD[k.slice(2)].name, PLAN.price + ADD[k.slice(2)].price, PLAN.mo + ADD[k.slice(2)].mo] : ["Just " + ADD[k].name, ADD[k].price, ADD[k].mo];
  let TL = {}; fetch("assets/f/colors.json?v=1").then(r => r.ok ? r.json() : {}).then(j => { TL = j || {}; }, () => {});
  const lum = h => { const n = parseInt(h.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * (n >> 8 & 255) + 0.114 * (n & 255)) / 255; };
  function syncC(me) {
    if (S !== me) return; const tl = TL[fx.dataset.id], v = me.v;
    if (tl && me.landed && !v.paused) { const t = v.currentTime; let c = tl[0][1]; for (const [at, col] of tl) { if (at <= t + .05) c = col; else break; } if (c !== me.col) { me.col = c; me.P.style.setProperty("--c", c); me.P.classList.toggle("lt", lum(c) < .55); } }
    if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(() => syncC(me)); else requestAnimationFrame(() => syncC(me));
  }
  function paintFx(f) {
    const [id, c, , , needs, name, , p, li, qa, shot] = f, add = ADD[needs], from = add ? PLAN.price + add.price : PLAN.price, fromMo = PLAN.mo + (add ? add.mo : 0);
    const n = CARDS[(CARDS.indexOf(f) + 1) % CARDS.length];
    const opt = (v, t, d, n, mo, on, tag) => `<label class="opt${tag ? " best" : ""}"><input type="radio" name="fxbuy" value="${v}"${on ? " checked" : ""}><span><b>${t}${tag ? ` <i>${tag}</i>` : ""}</b><small>${d}</small></span><strong>$${n}<em>or $${mo}/mo</em></strong></label>`;
    const why = {
      plan: needs ? `Doesn't include this feature. It needs ${add.name}` : "Includes this feature. Everything on the floor",
      "p+extension": needs === "extension" ? "Includes this feature" : "Adds scripts, callbacks and floor chat for reps",
      "p+android": needs === "android" ? "Includes this feature" : "Adds Operations and alerts on your phone",
      complete: "All three products, including this feature",
      extension: needs === "extension" ? "Already have Dialboard? Add this feature" : "Already have Dialboard? Add it for your reps",
      android: needs === "android" ? "Already have Dialboard? Add this feature" : "Already have Dialboard? Add it for managers" };
    const pick0 = needs ? "p+" + needs : "plan";
    fx.innerHTML = `<div class="fx-p${dark(f) ? " lt" : ""}${reduce ? " still" : ""}" id="fxP" tabindex="-1" style="--c:${c}">
      <div class="fx-bar"><b>${esc(name)}</b><button type="button" data-x="sound" class="snd"></button><button type="button" data-x="demo">Demo</button><button type="button" data-x="price" class="pr-go">Buy</button><button type="button" data-x="close" class="x" aria-label="Close">✕</button></div>
      <section class="fx-hero${id === "onesale" ? " wide" : ""}"><div class="fx-vid"><video id="fxV" src="assets/f/${id}.mp4?v=4" loop playsinline muted preload="auto" aria-label="${esc(name)} video"></video></div>
        <div class="fx-name"><h2 id="fxT">${esc(name)}</h2><span class="inc${add ? " plus" : ""}">${add ? `+ Needs ${add.name}, $${add.price} or $${add.mo}/mo` : "✓ Included with Dialboard"}</span></div>
        <button type="button" class="cue" data-x="down">Scroll to see how it works <i><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M8 2.5v11M3.5 9 8 13.5 12.5 9" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></i></button></section>
      <section class="fx-say"><p>${esc(p).split(" ").map(w => `<span>${w}</span>`).join(" ")}</p></section>
      <section class="fx-demo"><div class="stage2"><div class="flood"></div><div class="tile"><img src="assets/f/${id}.jpg" alt=""><video id="fxD" src="assets/f/${id}-card.mp4" muted playsinline preload="auto" aria-hidden="true"></video></div>
        <div class="lines"><div class="bars">${li.map(() => "<i><u></u></i>").join("")}</div><ul>${li.map(x => `<li>${esc(x)}</li>`).join("")}</ul></div></div></section>
      ${shot ? `<section class="fx-shot"><h3>This is the real screen.</h3><div><img src="assets/${shot}.jpg" alt="${esc(name)} in Dialboard"></div></section>` : ""}
      <section class="fx-price" id="fxBuy"><div class="rise"><p class="k">${add ? "Dialboard + " + add.name : "Included with Dialboard"}</p><div class="bigw"><div class="big">$${from}</div><span class="more on${add ? "" : " calm2"}" role="status">${add ? `$${PLAN.price} + $${add.price} for ${add.name}` : "✓ No add-on needed"}</span></div><p class="k2">${orMo(fromMo)}</p></div>
        <div class="fx-buy"><div class="l">${buysFor(needs).map(k => { const [t, n, mo] = buyOf(k); return opt(k, t, why[k], n, mo, k === pick0, k === pick0 && needs ? "Has this feature" : !needs && k === "plan" ? "Has this feature" : ""); }).join("")}</div>
          <div class="r"><button type="button" class="btn b-ink" data-x="buy">Buy now →</button><button type="button" class="btn b-line" data-x="demo">Book a free demo</button><small>You'll make an account first, and your first 7 days are free. Pick monthly or one time when you pay.</small></div></div>
        <div class="qa rise"><h3>${esc(qa[0])}</h3><p>${esc(qa[1])}</p></div></section>
      <section class="fx-next"><button type="button" data-see="${n[0]}" class="${dark(n) ? "lt" : ""}" style="--c:${n[1]}"><span class="pic"><img src="assets/f/${n[0]}.jpg" alt="" width="720" height="786"></span><span class="t"><small>Up next</small><b>${esc(n[5])}</b><span class="go">▶ Watch</span></span></button></section></div>`;
    fx.dataset.id = id;
    const P = $("fxP"), q = s => P.querySelector(s), qq = s => [...P.querySelectorAll(s)];
    S = { P, v: $("fxV"), d: $("fxD"), hero: q(".fx-hero"), vid: q(".fx-vid"), nm: q(".fx-name"), cue: q(".cue"), say: q(".fx-say"), words: qq(".fx-say span"), demo: q(".fx-demo"), flood: q(".flood"), tile: q(".tile"), bars: qq(".bars u"), lis: qq(".lines li"), lines: q(".lines"),
      shot: q(".fx-shot"), shotIn: q(".fx-shot>div"), price: q(".fx-price"), big: q(".big"), n: from, k: q(".k"), k2: q(".k2"), more: q(".more"), rise: qq(".rise"), opts: qq(".opt"), next: q(".fx-next"), nextIn: q(".fx-next button"), bar: q(".fx-bar b"), t: 0, w: 0, hit: 0 };
    sizeFx(); { const me = S; me.v.addEventListener("play", () => { if (!me.syncing) { me.syncing = 1; syncC(me); } }); } S.v.muted = !sound; paintSound(); P.addEventListener("scroll", tickFx, { passive: true });
    S.d.play().then(() => { if (!reduce) S.d.pause(); else S.d.loop = true; S.d.classList.add("on"); }, () => S.d.addEventListener("seeked", () => S.d.classList.add("on"), { once: true }));
  }
  fx.addEventListener("change", e => {
    if (!S || e.target.name !== "fxbuy") return; const me = S, f = byId(fx.dataset.id), pick = e.target.value, need = f[4], [title, to, mo] = buyOf(pick), was = me.n, up = to > was;
    const has = !need || pick === "complete" || pick === need || pick === "p+" + need, just = pick === "extension" || pick === "android";
    me.k.textContent = pick === "plan" && !need ? "Included with Dialboard" : title;
    me.k2.innerHTML = orMo(mo, just); me.more.classList.remove("on");
    const say = just ? "Needs Dialboard to work" : !has ? `This feature needs ${ADD[need].name}` : pick === "complete" ? "Dialboard, Sideboard and Companion" : pick === "plan" ? "✓ No add-on needed" : need ? `$${PLAN.price} + $${ADD[need].price} for ${ADD[need].name}` : `${ADD[pick.slice(2)].name} is optional`;
    void me.more.offsetWidth; me.more.textContent = say; me.more.classList.toggle("calm2", has && pick !== "p+" + need); me.more.classList.toggle("warn", !has); me.more.classList.add("on");
    if (reduce) { me.n = to; me.big.textContent = "$" + to; return; }
    me.big.animate([{ scale: 1 }, { scale: up ? 1.13 : .92, offset: .45 }, { scale: 1 }], { duration: 620, easing: "cubic-bezier(.3,1.4,.4,1)" }); me.k.animate([{ opacity: 0, translate: "0 12px" }, { opacity: 1, translate: "0 0" }], { duration: 320, easing: SWOOSH });
    const run = me.run = {}, t0 = performance.now(); (function roll(t) { if (me.run !== run || S !== me) return; const k = clamp((t - t0) / 560); me.n = Math.round(was + (to - was) * out(k)); me.big.textContent = "$" + me.n; if (k < 1) requestAnimationFrame(roll); })(t0);
  });
  function sizeFx() { if (!S) return; const w = S.P.clientWidth; if (w === S.w && matchMedia("(pointer:coarse)").matches) return; S.w = w; S.P.style.setProperty("--h", S.P.clientHeight + "px"); drawFx(); }
  addEventListener("resize", sizeFx);
  let going = 0;
  const tickFx = () => { if (!going) going = requestAnimationFrame(loopFx); };
  function loopFx() { going = 0; if (!S) return; if (drawFx()) tickFx(); }
  function drawFx() {
    const { P } = S, y = P.scrollTop, H = P.clientHeight, at = (el, a, b) => clamp((y - el.offsetTop - a * H) / ((b - a) * H));
    const h = clamp(y / (H * .8)), heroOn = y < H * .75;
    S.v.volume = clamp(1.25 - h * 1.6); if (S.landed) { if (heroOn && S.v.paused) playV(); else if (!heroOn && !S.v.paused) S.v.pause(); }
    S.bar.classList.toggle("on", y > H * .55); P.querySelector(".snd").classList.toggle("off", !heroOn);
    if (reduce) return false;
    S.vid.style.transform = `translateY(${(y * .35).toFixed(1)}px) scale(${(1 - h * .16).toFixed(3)})`; S.vid.style.opacity = clamp(1.7 - h * 1.7);
    S.nm.style.transform = `translateY(${(y * .18).toFixed(1)}px)`; S.nm.style.opacity = clamp(1.8 - h * 2); S.cue.style.opacity = clamp(1 - h * 5);
    const sp = at(S.say, -.7, .7) * (S.words.length + 2); S.words.forEach((w, i) => { const o = clamp(sp - i); w.style.opacity = .16 + .84 * o; w.style.transform = `translateY(${((1 - o) * 14).toFixed(1)}px)`; });
    const n = S.lis.length, zoom = out(at(S.demo, -.15, .55)), full = S.demo.offsetHeight / H - 1, run = at(S.demo, .35, full - .25), T = S.tile, W = P.clientWidth;
    S.flood.style.clipPath = `inset(${(T.offsetTop * zoom).toFixed(1)}px ${((W - T.offsetLeft - T.offsetWidth) * zoom).toFixed(1)}px ${((H - T.offsetTop - T.offsetHeight) * zoom).toFixed(1)}px ${(T.offsetLeft * zoom).toFixed(1)}px round ${(zoom * 40).toFixed(1)}px)`;
    T.style.transform = `scale(${(.8 + zoom * .2).toFixed(3)})`; T.style.opacity = clamp(zoom * 2.4 - .3);
    S.lines.style.opacity = clamp(zoom * 10 - 9);
    S.lis.forEach((l, i) => { const k = run * n - i, a = i ? clamp(k / .22) : 1, b = i < n - 1 ? clamp((k - .86) / .14) : 0; l.style.opacity = a * (1 - b); l.style.transform = `translateY(${((1 - out(a)) * 60 - b * 60).toFixed(1)}px)`; S.bars[i].style.transform = `scaleX(${clamp(k).toFixed(3)})`; });
    const D = S.d, want = run * Math.max(0, (D.duration || 0) - .08); S.t += (want - S.t) * .28; const moving = Math.abs(want - S.t) > .01;
    if (D.readyState > 0 && !D.seeking && Math.abs(D.currentTime - S.t) > .02) D.currentTime = S.t;
    if (S.shot) { const k = out(at(S.shot, -.9, -.05)); S.shotIn.style.transform = `perspective(1400px) rotateX(${((1 - k) * 38).toFixed(2)}deg) scale(${(.74 + k * .26).toFixed(3)})`; S.shotIn.style.opacity = clamp(k * 1.6); }
    const pp = at(S.price, -.85, -.4), N = S.n; S.big.textContent = "$" + Math.round(N * out(pp)); S.big.style.transform = `scale(${(.6 + out(pp) * .4).toFixed(3)})`;
    S.opts.forEach((o, i) => { const k = out(at(S.price, -.55 + i * .06, -.12 + i * .06)); o.style.transform = `translateX(${((1 - k) * (i ? 90 : -90)).toFixed(1)}px)`; o.style.opacity = k; });
    const nk = out(at(S.next, -.95, -.35)); S.nextIn.style.transform = `translateY(${((1 - nk) * 120).toFixed(1)}px) rotate(${((1 - nk) * -7).toFixed(2)}deg)`;
    return moving;
  }
  function playV() { const v = S.v; v.play().catch(() => { v.muted = true; paintSound(); v.play().catch(() => {}); }); }
  const bless = () => { if (!S) return; if (!muteAll) sound = true; const v = S.v; v.muted = !sound; paintSound(); const go = v.play(); if (go) go.catch(() => {}); if (!S.landed) v.pause(); };
  const paintSound = () => { const b = fx.querySelector(".snd"); if (b) b.textContent = S.v.muted ? "🔊 Sound" : "🔇 Mute"; };
  const hole = (r, box, rad) => `inset(${r.top - box.top}px ${box.right - r.right}px ${box.bottom - r.bottom}px ${r.left - box.left}px round ${rad}px)`;
  const cardOf = id => { const b = rail.querySelector(`[data-f="${id}"]`), r = b && b.getBoundingClientRect(); return r && r.right > 40 && r.left < innerWidth - 40 && r.bottom > 40 && r.top < innerHeight - 40 ? b : null; };
  function landed(me) { if (S !== me) return; me.landed = true; playV(); if (!reduce) setTimeout(() => { if (S === me && me.P.scrollTop < 4) me.P.classList.add("nudge"); }, 1800); }
  function openFx(id, push, src) {
    const f = byId(id); if (!f) return; if (closing) closing();
    const was = fx.open, r = src && src.getBoundingClientRect(), pic = src && src.querySelector(".pic").getBoundingClientRect();
    let ghost = null;
    if (was) { const y = S.P.scrollTop; ghost = S.P; ghost.querySelectorAll("video").forEach(v => { v.pause(); v.removeAttribute("src"); v.load(); }); ghost.removeAttribute("id"); ghost.querySelectorAll("[id]").forEach(e => e.removeAttribute("id")); ghost.inert = true; ghost.dataset.y = y; }
    else { cameFrom = document.activeElement; fx.showModal(); document.documentElement.classList.add("fx-on"); clip.pause(); }
    if (push) { history[was ? "replaceState" : "pushState"](null, "", "#see-" + id); if (!was) ours = true; }
    paintFx(f); const me = S; me.P.focus({ preventScroll: true });
    if (reduce) return landed(me);
    if (ghost) { ghost.classList.add("ghost"); fx.prepend(ghost); ghost.scrollTop = +ghost.dataset.y; }
    const box = me.P.getBoundingClientRect(), o = { duration: 720, easing: SWOOSH };
    if (!was) fx.animate([{ backgroundColor: "rgba(8,8,14,0)" }, { backgroundColor: "rgba(8,8,14,.72)" }], { duration: 400 });
    if (!r) { me.P.animate([{ transform: "translateY(60%)", opacity: 0 }, { transform: "none", opacity: 1 }], o).finished.then(() => landed(me), () => {}); return; }
    const V = me.v.getBoundingClientRect(), wide = id === "onesale", to = wide ? { left: V.left, width: V.width, top: V.top - V.width * .264, height: V.width * 1.0917 } : { left: V.left, width: V.width, top: V.top + V.height * (f[3] === "start" && id === "closed" ? .198 : ["floor", "whiteboard"].includes(id) ? .26 : .281), height: V.height * .6146 };
    const fly = new Image(); fly.src = `assets/f/${id}.jpg`; fly.className = "fly"; Object.assign(fly.style, { left: to.left + "px", top: to.top + "px", width: to.width + "px", height: to.height + "px" }); fx.append(fly);
    const dx = pic.left + pic.width / 2 - to.left - to.width / 2, dy = pic.top + pic.height / 2 - to.top - to.height / 2, k = pic.width / to.width;
    me.v.style.opacity = 0; const tilt = dx > 5 ? 5 : -5;
    fly.animate([{ transform: `translate(${dx}px,${dy}px) scale(${k})` }, { transform: `translate(${dx * .3}px,${dy * .3 - 26}px) scale(${(k + 1) / 2 + .07}) rotate(${tilt}deg)`, offset: .4 }, { transform: "none" }], { duration: 760, easing: "cubic-bezier(.35,.7,.25,1)" });
    [me.nm, me.cue, me.P.querySelector(".fx-bar")].forEach((e, i) => e.animate([{ opacity: 0, translate: "0 40px" }, { opacity: 1, translate: "0 0" }], { duration: 520, delay: 380 + i * 90, easing: SWOOSH, fill: "backwards" }));
    const burst = document.createElement("div"); burst.className = "burst"; burst.style.background = f[1]; fx.prepend(burst);
    burst.animate([{ left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px", borderRadius: "34px" }, { left: box.left + "px", top: box.top + "px", width: box.width + "px", height: box.height + "px", borderRadius: "36px" }], { duration: o.duration, easing: o.easing, fill: "forwards" });
    me.P.animate([{ opacity: 0 }, { opacity: 0, offset: .3 }, { opacity: 1 }], o).finished.then(() => {
      burst.remove(); if (ghost) ghost.remove(); if (S !== me) return fly.remove();
      landed(me); me.v.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260 }); me.v.style.opacity = ""; fly.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, fill: "forwards" }).finished.then(() => fly.remove(), () => {});
    }, () => burst.remove());
  }
  function shutFx(now) {
    if (!fx.open || closing) return; const id = fx.dataset.id, P = S.P, back = !reduce && !now && cardOf(id);
    S.v.pause(); S.v.muted = true;
    const done = () => { closing = null; if (fx.open) fx.close(); fx.innerHTML = ""; fx.dataset.id = ""; S = null; ours = false; document.documentElement.classList.remove("fx-on"); if (cameFrom && cameFrom.isConnected) cameFrom.focus({ preventScroll: true }); settleClip(); };
    if (reduce || now) return done();
    const box = P.getBoundingClientRect(), o = { duration: 460, easing: "cubic-bezier(.5,0,.15,1)", fill: "forwards" }; closing = done;
    fx.animate([{ backgroundColor: "rgba(8,8,14,.72)" }, { backgroundColor: "rgba(8,8,14,0)" }], o);
    let a;
    if (back) {
      const f = byId(id), copy = back.cloneNode(true), r = back.getBoundingClientRect(); copy.className += " fold"; copy.style.setProperty("--c", f[1]); copy.querySelectorAll("video").forEach(v => v.remove()); Object.assign(copy.style, { left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px" }); fx.append(copy);
      copy.animate([{ opacity: 0, transform: "scale(1.5)" }, { opacity: 1, transform: "none" }], o); const burst = document.createElement("div"); burst.className = "burst"; burst.style.background = f[1]; fx.prepend(burst);
      burst.animate([{ left: box.left + "px", top: box.top + "px", width: box.width + "px", height: box.height + "px", borderRadius: "36px" }, { left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px", borderRadius: "34px" }], o);
      a = P.animate([{ opacity: 1 }, { opacity: 0, offset: .25 }, { opacity: 0 }], o);
    } else a = P.animate([{ transform: "none", opacity: 1 }, { transform: "translateY(50%)", opacity: 0 }], o);
    a.finished.then(() => { if (closing === done) done(); }, () => {});
  }
  document.addEventListener("visibilitychange", () => { if (S && document.hidden) S.v.pause(); else if (S && S.landed && S.P.scrollTop < S.P.clientHeight * .6) playV(); });
  const leaveFx = () => { if (ours) history.back(); else { history.replaceState(null, "", location.pathname + location.search); shutFx(); } };
  const route = () => { const m = /^#see-([a-z]+)$/.exec(location.hash); if (m && byId(m[1])) { if (fx.dataset.id !== m[1] || !fx.open) openFx(m[1]); } else if (fx.open) shutFx(); };
  addEventListener("popstate", route); addEventListener("hashchange", route); route();
  rail.addEventListener("click", e => { const b = e.target.closest("[data-f]"); if (!b) return; if (moved) { moved = false; return; } openFx(b.dataset.f, true, b); bless(); });
  fx.addEventListener("cancel", e => { e.preventDefault(); leaveFx(); });
  fx.addEventListener("click", e => {
    if (e.target === fx) return leaveFx();
    const see = e.target.closest("[data-see]"), b = e.target.closest("[data-x]"); if (see) { openFx(see.dataset.see, true, see); return bless(); } if (!b || !S) return;
    const x = b.dataset.x, f = byId(fx.dataset.id), v = S.v, slide = t => S.P.scrollTo({ top: t, behavior: reduce ? "auto" : "smooth" });
    if (x === "close") leaveFx();
    else if (x === "down") slide(S.say.offsetTop + (reduce ? 0 : S.P.clientHeight * .5));
    else if (x === "price") slide(S.price.offsetTop);
    else if (x === "sound") { sound = v.muted; muteAll = !sound; v.muted = !sound; if (sound) v.currentTime = 0; playV(); paintSound(); }
    else if (x === "buy") {
      const pick = fx.querySelector("[name=fxbuy]:checked").value, want = pick.startsWith("p+") ? pick.slice(2) : pick;
      try { localStorage.setItem("dialboard-want", JSON.stringify({ want, t: Date.now() })); } catch (e) {}
      location.href = "/login" + (pick === "extension" || pick === "android" ? "" : "#signup");
    } else if (x === "demo") {
      const m = $("f"), box = m.elements.message; if (!box.value.trim() || box.value.startsWith("I'd like to see: ")) box.value = "I'd like to see: " + f[5];
      history.replaceState(null, "", location.pathname + location.search); cameFrom = null; shutFx(true);
      $("contact").scrollIntoView({ behavior: "instant" }); m.elements.name.focus({ preventScroll: true });
    }
  });

  $("faqs").innerHTML = FAQ.map(([q, a]) => `<details class="in-view"><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join("");
  document.querySelectorAll("#faqs details").forEach(d => {
    const sum = d.querySelector("summary"), body = d.querySelector("p"); let anim = null;
    sum.addEventListener("click", e => {
      e.preventDefault();
      if (reduce) { d.open = !d.open; return; }
      if (anim) anim.cancel();
      const from = d.offsetHeight, opts = { duration: 420, easing: "cubic-bezier(.2,.75,.2,1)" };
      if (d.open) {
        d.classList.add("closing");
        anim = d.animate([{ height: from + "px" }, { height: sum.offsetHeight + "px" }], opts);
        body.animate([{ opacity: 1 }, { opacity: 0, transform: "translateY(-10px)" }], { duration: 250, fill: "forwards" });
        anim.onfinish = () => { d.open = false; d.classList.remove("closing"); body.getAnimations().forEach(a => a.cancel()); anim = null; };
      } else {
        d.open = true; const to = d.offsetHeight;
        anim = d.animate([{ height: from + "px" }, { height: to + "px" }], opts);
        body.animate([{ opacity: 0, transform: "translateY(-10px)" }, { opacity: 1, transform: "none" }], { duration: 420, easing: "ease-out" });
        anim.onfinish = () => { anim = null; };
      }
    });
  });

  const track = $("track"), fill = $("fill");
  const onScroll = () => {
    solid();
    const vh = innerHeight;
    const sr = say.getBoundingClientRect(), sp = Math.min(1, Math.max(0, (vh * .85 - sr.top) / (sr.height + vh * .35)));
    const n = Math.round(sp * wordEls.length); wordEls.forEach((w, k) => w.classList.toggle("lit", k < n));
    let best = 0, bd = 1e9; stepEls.forEach((e, k) => { const b = e.getBoundingClientRect(), d = Math.abs(b.top + b.height / 2 - vh / 2); if (d < bd) { bd = d; best = k; } }); setStep(best);
    const tr = track.getBoundingClientRect(), tp = Math.min(1, Math.max(0, (vh * .8 - tr.top) / (vh * .5))); fill.style.width = (tp * 84) + "%";
  };
  let ticking = false;
  addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(() => { ticking = false; onScroll(); }); } }, { passive: true });
  addEventListener("resize", onScroll); onScroll();

  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add("on"); io.unobserve(e.target); } }), { threshold: .15 });
  document.querySelectorAll(".in-view").forEach(e => io.observe(e));

  const team = [
    { n:"Alex Rivera", c:"#b8ee2c", s:1450, st:3 }, { n:"Jordan Lee", c:"#8fb0ff", s:1300, st:1 }, { n:"Sam Patel", c:"#ff8fbd", s:1150, st:0 },
    { n:"Taylor Brooks", c:"#ffd23f", s:900, st:0 }, { n:"Morgan Diaz", c:"#b9a8ff", s:750, st:2 }
  ];
  const rowsEl = $("rows");
  const draw = hot => {
    const first = {}; rowsEl.querySelectorAll(".row").forEach(r => first[r.dataset.n] = r.getBoundingClientRect().top);
    team.sort((a, b) => b.s - a.s);
    rowsEl.innerHTML = team.map((t, i) => `<div class="row ${t.n === hot ? "hot" : ""}" data-n="${esc(t.n)}"><span class="n">#${i + 1}</span><span class="av" style="background:${t.c}">${esc(t.n[0])}</span><div><b>${esc(t.n)}</b><small>${t.st ? "🔥 " + t.st + " streak" : "Warming up"}</small></div><span class="pts">${t.s.toLocaleString()}</span><button type="button" data-n="${esc(t.n)}">+ Sale</button></div>`).join("");
    if (reduce) return;
    rowsEl.querySelectorAll(".row").forEach(r => { const f = first[r.dataset.n]; if (f === undefined) return; const d = f - r.getBoundingClientRect().top;
      if (d) r.animate([{ transform: `translateY(${d}px)` }, { transform: "none" }], { duration: 600, easing: "cubic-bezier(.2,.8,.2,1)" }); });
  };
  draw();
  let tt = 0;
  rowsEl.addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    const t = team.find(x => x.n === b.dataset.n); t.s += 150 + Math.round(Math.random() * 4) * 50; t.st += 1;
    draw(t.n);
    const toast = $("toast"); toast.textContent = `🔔 ${t.n.split(" ")[0]} closed a sale!`; toast.classList.add("on"); clearTimeout(tt); tt = setTimeout(() => toast.classList.remove("on"), 1800);
    const r = b.getBoundingClientRect(); confetti(r.left + r.width / 2, r.top + r.height / 2);
  });

  const cv = $("cf"), cx = cv.getContext("2d"); let bits = [], raf = 0;
  const size = () => { cv.width = innerWidth * devicePixelRatio; cv.height = innerHeight * devicePixelRatio; }; size(); addEventListener("resize", size);
  const COLS = ["#2f6bff", "#ff3d8b", "#b8ee2c", "#ffd23f", "#7a5cff", "#ff7a1a", "#10c4b0"];
  function confetti(x, y) {
    if (reduce) return;
    for (let i = 0; i < 70; i++) { const a = Math.random() * Math.PI * 2, sp = 4 + Math.random() * 9;
      bits.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 6, r: Math.random() * 6.28, vr: (Math.random() - .5) * .4, c: COLS[i % COLS.length], w: 6 + Math.random() * 6, life: 90 + Math.random() * 40 }); }
    if (!raf) raf = requestAnimationFrame(tick);
  }
  function tick() {
    const d = devicePixelRatio; cx.clearRect(0, 0, cv.width, cv.height);
    bits = bits.filter(b => b.life-- > 0);
    bits.forEach(b => { b.vy += .32; b.vx *= .985; b.x += b.vx; b.y += b.vy; b.r += b.vr;
      cx.save(); cx.translate(b.x * d, b.y * d); cx.rotate(b.r); cx.globalAlpha = Math.min(1, b.life / 30); cx.fillStyle = b.c; cx.fillRect(-b.w * d / 2, -b.w * d / 4, b.w * d, b.w * d / 2); cx.restore(); });
    raf = bits.length ? requestAnimationFrame(tick) : 0;
  }

  const pw = $("pw"), hx = $("hx"), salt = [...crypto.getRandomValues(new Uint8Array(8))].map(b => b.toString(16).padStart(2, "0")).join("");
  const hash = async () => {
    try { const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(salt + "|" + pw.value));
      hx.textContent = [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join(""); }
    catch (e) { hx.textContent = "a5c95e887dbf1c0a49fd01bced847d64a1a134ec2a7d09332c85d361aeb0f9b8"; }
  };
  pw.addEventListener("input", hash); hash();

  const LEADS_URL = (window.DIALBOARD_CONFIG && window.DIALBOARD_CONFIG.leadsUrl) || "";
  const shownAt = Date.now(), form = $("f");
  const params = new URLSearchParams(location.search);
  const source = ["utm_source", "utm_medium", "utm_campaign"].map(k => params.get(k)).filter(Boolean).join(" / ") || (document.referrer ? "Referred by " + document.referrer.split("/")[2] : "Website");
  async function sendLead(data) {
    const body = JSON.stringify(data), opts = { method: "POST", body, headers: { "Content-Type": "text/plain;charset=utf-8" } };
    try { const r = await fetch(LEADS_URL, opts); return await r.json(); }
    catch (e) { await fetch(LEADS_URL, Object.assign({ mode: "no-cors" }, opts)); return { ok: true }; }
  }
  form.addEventListener("submit", async e => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(form)), err = $("ferr");
    const bad = [];
    if (!d.name.trim()) bad.push("name"); if (!d.company.trim()) bad.push("company");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(d.email.trim())) bad.push("email");
    if (d.phone.replace(/\D/g, "").length < 10) bad.push("phone");
    form.querySelectorAll("input").forEach(i => i.classList.toggle("bad", bad.includes(i.name)));
    if (bad.length) { err.textContent = "Please add your " + bad.join(", ").replace(/, ([^,]*)$/, " and $1") + "."; form.querySelector("input.bad").focus(); return; }
    err.textContent = "";
    d.ms = Date.now() - shownAt; d.source = source;
    const btn = $("fbtn"); btn.disabled = true; btn.textContent = "Sending…";
    try {
      if (!LEADS_URL) throw new Error("not connected");
      const r = await sendLead(d);
      if (!r.ok) throw new Error(r.error || "failed");
      const how = { Call: "give you a call", Text: "send you a text", Email: "email you" }[d.contact_pref] || "reach out";
      $("doneT").textContent = "Thanks, " + d.name.trim().split(/\s+/)[0] + "!";
      $("doneP").textContent = "We'll " + how + (d.best_time && d.best_time !== "Anytime" ? " in the " + (d.best_time === "Midday" ? "middle of the day" : d.best_time.toLowerCase()) : " soon") + " to set up your demo.";
      form.hidden = true; const done = $("done"); done.hidden = false; done.classList.add("on");
      if (typeof confetti === "function") { const r2 = done.getBoundingClientRect(); confetti(r2.left + r2.width / 2, r2.top + 60); }
    } catch (x) {
      err.textContent = x.message && !/not connected|failed|fetch/i.test(x.message) ? x.message : "That didn't go through. Please try again, or email hello@getdialboard.com.";
      btn.disabled = false; btn.textContent = "Book my free demo →";
    }
  });
  document.querySelectorAll("[data-demo]").forEach(a => a.addEventListener("click", e => {
    e.preventDefault(); $("contact").scrollIntoView({ behavior: "instant" }); form.animate([{ transform: "translateY(60px)", opacity: .2 }, { transform: "none", opacity: 1 }], { duration: reduce ? 0 : 500, easing: "cubic-bezier(.2,.8,.2,1)" }); form.elements.name.focus({ preventScroll: true });
  }));
  $("yr").textContent = new Date().getFullYear();

  const beacon = window.DIALBOARD_CONFIG && window.DIALBOARD_CONFIG.cloudflareAnalytics;
  if (beacon) { const s = document.createElement("script"); s.defer = true; s.src = "https://static.cloudflareinsights.com/beacon.min.js"; s.dataset.cfBeacon = JSON.stringify({ token: beacon }); document.body.append(s); }
}
