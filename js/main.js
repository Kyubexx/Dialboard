// Dialboard landing page: scroll animations, leaderboard demo, password demo, lead form.
{
  const $ = id => document.getElementById(id), esc = s => String(s).replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---- content ----
  const STEPS = [
    { tag:"Live boards", c:"#10c4b0", h:"Know where the day stands.", p:"Today's sales and what's left to sell, on every TV, without asking anyone.", li:["Sales by rep and product","Inventory and targets at a glance","Any page on any screen"], img:"board" },
    { tag:"Every sale", c:"#2f6bff", h:"Every sale is a moment.", p:"Paste the sale message once. Dialboard matches the rep and products, updates your boards and reports, and throws a party on the TV with the rep's own song.", li:["Sale celebrations with each rep's song","Today's sales by rep and product, live","Targets that count themselves down"], img:"sale" },
    { tag:"Product bingo", c:"#ff3d8b", h:"Steer what gets sold.", p:"Pick the products you need moving. They land on every rep's bingo card with a star, and squares mark themselves from real sales.", li:["Pushed products on every card","Marked automatically from sales","The TV calls every BINGO"], img:"pushtv" },
    { tag:"Rep sidebar", c:"#ff7a1a", h:"Faster, cleaner calls.", p:"A sidebar next to the dialer: a branching script that knows who's on the line, one-click callbacks on a calendar, and preset floor chat.", li:["Scripts with objection handling","Callbacks booked in one click","Preset requests only"], img:"script" },
    { tag:"Macros", c:"#8ac400", h:"One key instead of six clicks.", p:"Hotkeys and voice commands handle the repetitive clicks: log the outcome, book the callback, dial the next lead.", li:["Hotkeys and spoken commands","Switched on per rep","One rep enters sales at a time"], img:"macro" },
    { tag:"Trivia", c:"#7a5cff", h:"Training that sticks.", p:"Push a product or objection question to the floor. Reps answer in one tap from their sidebar. Right answers earn points, streaks and power-up cards.", li:["Your own questions","50/50, Hijack, Shield and the Wheel","You set the pace"], img:"trivia" }
  ];
  const CARDS = [
    ["requests","#ff3d8b","Every request lands with you","Approve, decline or reply in one click."],
    ["callbacks","#2f6bff","Every rep's callbacks","One calendar: what's overdue and who owns it."],
    ["accounts","#b8ee2c","Who gets what","See who's signed in. Switch panels and macros on per rep."],
    ["inventory","#ffd23f","Reports in one click","Sales and inventory for today, this week or any range."],
    ["screens","#7a5cff","Every TV, one place","Name, number and point each screen at any page."],
    ["pushcards","#ff7a1a","Control every card","Swap or mark any bingo square, on one card or all."],
    ["approve","#10c4b0","Approve new screens","No passwords typed on the TV."],
    ["phone","#2f6bff","From anywhere","Android app, any browser, any TV."]
  ];
  const FAQ = [
    ["Won't this distract my reps?","It's built not to. Celebrations and bingo only react to real sales, so the way to 'play' is to close. Reps never leave their dialer, trivia takes one tap, chat is limited to messages you approve, and nothing appears on the TV unless you push it. Most of Dialboard is plain floor tooling: scripts, callbacks, targets and reports."],
    ["Do I need any new hardware?","No. Dialboard runs in a web browser, so any TV that can show a browser works: a smart TV, a streaming stick or a small PC. Reps use a Chrome sidebar, and managers use any browser or the Android app."],
    ["Does it work with our dialer or CRM?","Dialboard runs beside the tools your reps already use. The sidebar sits next to the dialer, and sales go in by pasting the sale message or entering it in seconds. We set it up around your workflow during the pilot."],
    ["Where does our sales data live?","In Dialboard's secure database on Google Cloud. It's encrypted, each company can only ever see its own data, and we never sell or share it. Want your data exported or deleted? Just ask."],
    ["Is it only for call centers?","No. Any sales team with a floor and a TV can use it: phone sales, inside sales, retail and showroom teams."],
    ["What does it cost?","The first 7 days are free. After that it's a one-time price of $399, with setup and support included. No monthly bill and no charge per rep."]
  ];

  // ---- nav ----
  const nav = $("nav"); const solid = () => nav.classList.toggle("solid", scrollY > 20);

  // ---- hero video sound ----
  const v = $("demo");
  const setSound = on => {
    v.muted = !on; $("sound").textContent = on ? "🔇 Mute" : "🔊 Watch with sound";
    if (on) { v.currentTime = 0; v.loop = false; } else v.loop = true;
    v.play().catch(() => {});
  };
  $("sound").addEventListener("click", () => setSound(v.muted));
  v.addEventListener("ended", () => setSound(false));
  // scrolling the video mostly out of view mutes it
  new IntersectionObserver(es => es.forEach(e => { if (!e.isIntersecting && !v.muted) setSound(false); }), { threshold: .35 }).observe($("tv"));

  // ---- word-by-word statement ----
  const say = $("say"), words = say.dataset.text.split(" ");
  const accent = { "dry.": "c1", "stale.": "c1", "Dialboard": "c2", "momentum": "c3", "next": "c2", "call.": "c2" };
  say.innerHTML = words.map(w => `<i class="${accent[w] || ""}">${esc(w)}</i> `).join("");
  const wordEls = [...say.querySelectorAll("i")];

  // ---- scrollytelling ----
  $("steps").innerHTML = STEPS.map((s, i) => `<div class="step" data-i="${i}" style="--c:${s.c}"><span class="tag" style="background:${s.c}">${esc(s.tag)}</span><h3>${esc(s.h)}</h3><p>${esc(s.p)}</p><ul>${s.li.map(l => `<li>${esc(l)}</li>`).join("")}</ul><div class="mob"><img src="assets/${s.img}.jpg" alt="" loading="lazy"></div></div>`).join("");
  $("frame").insertAdjacentHTML("afterbegin", STEPS.map((s, i) => `<img src="assets/${s.img}.jpg" alt="${esc(s.h)}" class="${i ? "" : "on"}">`).join(""));
  $("dots").innerHTML = STEPS.map((s, i) => `<b class="${i ? "" : "on"}"></b>`).join("");
  const stepEls = [...document.querySelectorAll(".step")], frameImgs = [...$("frame").querySelectorAll("img")], dotEls = [...$("dots").children];
  let cur = -1;
  const setStep = i => { if (i === cur) return; cur = i;
    stepEls.forEach((e, k) => e.classList.toggle("on", k === i)); frameImgs.forEach((e, k) => e.classList.toggle("on", k === i));
    dotEls.forEach((e, k) => e.classList.toggle("on", k === i)); $("frame").style.setProperty("--bgc", STEPS[i].c); };
  setStep(0);

  // ---- manager rail ----
  $("rail").innerHTML = CARDS.map(([img, c, t, d]) => `<div class="card" style="--c:${c}"><img src="assets/${img}.jpg" alt="${esc(t)}" loading="lazy"><div><b>${esc(t)}</b><p>${esc(d)}</p></div></div>`).join("");
  const rail = $("rail"), stepW = () => (rail.firstElementChild ? rail.firstElementChild.offsetWidth + 20 : 300);
  // Grab a card and drag: the row follows the mouse, keeps a little momentum, then settles on a card. Touch already scrolls by itself.
  let grab = null, glide = 0;
  rail.addEventListener("pointerdown", e => { if (e.pointerType !== "mouse" || e.button) return; cancelAnimationFrame(glide); grab = { x: e.clientX, left: rail.scrollLeft, last: e.clientX, t: performance.now(), v: 0 }; });
  addEventListener("pointermove", e => {
    if (!grab) return; const dx = e.clientX - grab.x; if (Math.abs(dx) > 4) rail.classList.add("drag");
    const t = performance.now(); grab.v = .7 * (e.clientX - grab.last) / Math.max(1, t - grab.t) + .3 * grab.v; grab.last = e.clientX; grab.t = t; rail.scrollLeft = grab.left - dx;
  });
  const drop = () => {
    if (!grab) return; let v = performance.now() - grab.t > 80 ? 0 : -grab.v * 16; grab = null;
    const settle = () => { const w = stepW(); rail.scrollTo({ left: Math.round(rail.scrollLeft / w) * w, behavior: reduce ? "auto" : "smooth" }); setTimeout(() => rail.classList.remove("drag"), 420); };
    const slide = () => { if (Math.abs(v) < 1) return settle(); rail.scrollLeft += v; v *= .93; glide = requestAnimationFrame(slide); };
    reduce ? settle() : slide();
  };
  addEventListener("pointerup", drop); addEventListener("pointercancel", drop); rail.addEventListener("dragstart", e => e.preventDefault());
  $("prev").addEventListener("click", () => rail.scrollBy({ left: -stepW(), behavior: "smooth" }));
  $("next").addEventListener("click", () => rail.scrollBy({ left: stepW(), behavior: "smooth" }));

  // ---- FAQ ----
  $("faqs").innerHTML = FAQ.map(([q, a]) => `<details class="in-view"><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join("");
  // FAQ answers slide open and closed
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

  // ---- one scroll loop ----
  const tv = $("tv"), track = $("track"), fill = $("fill");
  const onScroll = () => {
    solid();
    const vh = innerHeight;
    // hero TV: tilts back and grows in as you scroll
    const r = tv.getBoundingClientRect(), p = Math.min(1, Math.max(0, (vh - r.top) / (vh * .9)));
    if (!reduce) tv.style.transform = `rotateX(${(1 - p) * 22}deg) scale(${.84 + p * .16})`;
    // statement words light up
    const sr = say.getBoundingClientRect(), sp = Math.min(1, Math.max(0, (vh * .85 - sr.top) / (sr.height + vh * .35)));
    const n = Math.round(sp * wordEls.length); wordEls.forEach((w, k) => w.classList.toggle("lit", k < n));
    // which story step is centered
    let best = 0, bd = 1e9; stepEls.forEach((e, k) => { const b = e.getBoundingClientRect(), d = Math.abs(b.top + b.height / 2 - vh / 2); if (d < bd) { bd = d; best = k; } }); setStep(best);
    // pilot track fills as you scroll
    const tr = track.getBoundingClientRect(), tp = Math.min(1, Math.max(0, (vh * .8 - tr.top) / (vh * .5))); fill.style.width = (tp * 84) + "%";
  };
  let ticking = false;
  addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(() => { ticking = false; onScroll(); }); } }, { passive: true });
  addEventListener("resize", onScroll); onScroll();

  // ---- reveal on scroll ----
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add("on"); io.unobserve(e.target); } }), { threshold: .15 });
  document.querySelectorAll(".in-view").forEach(e => io.observe(e));

  // ---- playable leaderboard ----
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

  // ---- confetti ----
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

  // ---- live SHA-256 ----
  // Stored logins get their own random salt, so the same password never looks the same twice.
  const pw = $("pw"), hx = $("hx"), salt = [...crypto.getRandomValues(new Uint8Array(8))].map(b => b.toString(16).padStart(2, "0")).join("");
  const hash = async () => {
    try { const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(salt + "|" + pw.value));
      hx.textContent = [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join(""); }
    catch (e) { hx.textContent = "a5c95e887dbf1c0a49fd01bced847d64a1a134ec2a7d09332c85d361aeb0f9b8"; }
  };
  pw.addEventListener("input", hash); hash();

  // ---- form: saves the request straight to your Dialboard lead list ----
  // Set in js/config.js
  const LEADS_URL = (window.DIALBOARD_CONFIG && window.DIALBOARD_CONFIG.leadsUrl) || "";
  const shownAt = Date.now(), form = $("f");
  const params = new URLSearchParams(location.search);
  const source = ["utm_source", "utm_medium", "utm_campaign"].map(k => params.get(k)).filter(Boolean).join(" / ") || (document.referrer ? "Referred by " + document.referrer.split("/")[2] : "Website");
  async function sendLead(data) {
    const body = JSON.stringify(data), opts = { method: "POST", body, headers: { "Content-Type": "text/plain;charset=utf-8" } };
    try { const r = await fetch(LEADS_URL, opts); return await r.json(); }
    catch (e) { await fetch(LEADS_URL, Object.assign({ mode: "no-cors" }, opts)); return { ok: true }; } // reply unreadable, but it was delivered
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
  $("yr").textContent = new Date().getFullYear();

  // ---- visit counts: Cloudflare Web Analytics, no cookies. Off until there's a token in js/config.js ----
  const beacon = window.DIALBOARD_CONFIG && window.DIALBOARD_CONFIG.cloudflareAnalytics;
  if (beacon) { const s = document.createElement("script"); s.defer = true; s.src = "https://static.cloudflareinsights.com/beacon.min.js"; s.dataset.cfBeacon = JSON.stringify({ token: beacon }); document.body.append(s); }
}
