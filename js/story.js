(() => {
  const root = document.getElementById("story"); if (!root) return;
  const cv = root.querySelector("canvas"), cv3 = root.querySelector(".gl"), hud = root.querySelector(".hud"), c = cv.getContext("2d"), caps = [...root.querySelectorAll("[data-from]")];
  const calm = matchMedia("(prefers-reduced-motion:reduce)").matches;
  const INK = "#101018", BLUE = "#2f6bff", PINK = "#ff3d8b", LIME = "#b8ee2c", FONT = "'Plus Jakarta Sans',Inter,sans-serif";
  const cl = v => v < 0 ? 0 : v > 1 ? 1 : v, at = (p, a, b) => cl((p - a) / (b - a)), mix = (a, b, t) => a + (b - a) * t;
  const io = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2, out = t => 1 - Math.pow(1 - t, 3);
  const land = t => t < .62 ? Math.pow(t / .62, 2) : 1 - .07 * Math.sin((t - .62) / .38 * Math.PI) * (1 - t) * 2.6;
  const rnd = n => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), rgb = (a, b, t) => { a = hex(a); b = hex(b); return `rgb(${a.map((v, i) => Math.round(mix(v, b[i], t))).join()})`; };
  const keys = (K, t) => { let i = 0; while (i < K.length - 2 && t > K[i + 1][0]) i++; return rgb(K[i][1], K[i + 1][1], at(t, K[i][0], K[i + 1][0])); };
  const rr = (x, y, w, h, r) => { r = Math.max(0, Math.min(r, w / 2, h / 2)); c.beginPath(); if (c.roundRect) return c.roundRect(x, y, w, h, r); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); };
  const box = (x, y, w, h, r, f) => { rr(x, y, w, h, r); c.fillStyle = f; c.fill(); };
  const text = (s, x, y, size, f, w = 800, al = "center") => { c.font = `${w} ${size}px ${FONT}`; c.textAlign = al; c.textBaseline = "middle"; c.fillStyle = f; c.fillText(s, x, y); };
  let W = 0, H = 0;

  const REPS = ["Alex", "Jordan", "Sam", "Morgan", "Taylor"], HUE = ["#2f6bff", "#ff3d8b", "#b8ee2c", "#ffc23d", "#7a5cff", "#ff7a1a", "#10c4b0"], GOAL = 4000;
  const DAY = [[0, 2, 450], [.06, 0, 200], [.11, 1, 300], [.16, 3, 150], [.21, 0, 350], [.27, 4, 250], [.32, 2, 120], [.37, 1, 260], [.43, 0, 180], [.48, 3, 280], [.53, 4, 140], [.58, 1, 320], [.63, 2, 240], [.68, 0, 220], [.73, 3, 160], [.78, 1, 180], [.83, 4, 130], [.88, 0, 250]]
    .map(([t, r, amt], i) => ({ t, r, amt, hue: i ? HUE[i % HUE.length] : PINK }));
  const clock = t => { const m = Math.round((9 * 60 + t * 8.5 * 60) / 5) * 5, h = Math.floor(m / 60); return `${h % 12 || 12}:${String(m % 60).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`; };

  function day(w, h, t, hud) {
    const u = Math.min(w, h * 1.15), dusk = at(t, .62, 1), g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, keys([[0, "#8fc4ff"], [.35, "#3f93ff"], [.52, "#6f9ff5"], [.64, "#d58fb4"], [.73, "#ff8f5c"], [.86, "#3a2a7a"], [1, "#0d1038"]], t));
    g.addColorStop(1, keys([[0, "#ffe3c9"], [.35, "#d4edff"], [.52, "#ffeacf"], [.64, "#ffd2a6"], [.73, "#ffd79a"], [.86, "#ff7a8a"], [1, "#6a3f9c"]], t));
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) { c.globalAlpha = dusk * (.25 + .6 * rnd(i + 90)); c.fillStyle = "#fff"; c.fillRect(rnd(i) * w, rnd(i + 40) * h * .6, u * .0032, u * .0032); } c.globalAlpha = 1;
    const sx = mix(w * .08, w * .92, t), sy = h * .74 - Math.sin(Math.PI * cl(t * .93 + .07)) * h * .26, sun = c.createRadialGradient(sx, sy, 0, sx, sy, u * .3);
    sun.addColorStop(0, "rgba(255,255,255,.95)"); sun.addColorStop(.17, "rgba(255,244,214,.95)"); sun.addColorStop(.19, "rgba(255,236,190,.35)"); sun.addColorStop(1, "rgba(255,236,190,0)"); c.globalAlpha = 1 - at(t, .8, .95); c.fillStyle = sun; c.fillRect(0, 0, w, h); c.globalAlpha = 1;
    const base = h * .82;
    for (let k = 0; k < 2; k++) {
      c.fillStyle = rgb(k ? "#7fa9d8" : "#a9c8ea", k ? "#231f52" : "#37306e", cl(t * 1.15)); const n = k ? 13 : 17;
      for (let i = -1; i <= n; i++) { const bw = w / n, bh = h * (.05 + .13 * rnd(i + k * 31)) * (k ? .75 : 1.2); c.fillRect(i * bw - t * w * .02 * (k + 1) + bw * .5, base - bh, bw * (.72 + .4 * rnd(i + 7)), bh); }
    }
    c.fillStyle = rgb("#2a2f4a", "#0b0c1e", t); c.fillRect(0, base, w, h - base);
    const span = Math.min(w * .92, h * 1.25), step = span / 5, tw = step * .74, x0 = (w - span) / 2, unit = h * (H < 480 ? .33 : .47) / 1330, tops = REPS.map(() => base), roof = REPS.map(() => base); let total = 0;
    const sums = REPS.map((_, r) => DAY.filter(s => s.r === r && (!s.t || t >= s.t + .031)).reduce((a, s) => a + s.amt, 0)), lead = sums.indexOf(Math.max(...sums));
    DAY.forEach((s, i) => {
      const a = i ? at(t, s.t, s.t + .05) : 1, bh = s.amt * unit * (s.amt < 200 ? 1.15 : 1); if (!a) return; if (a > .62) total += s.amt;
      const x = x0 + step * s.r + (step - tw) / 2, y = tops[s.r] - bh - (1 - land(a)) * h * .55; tops[s.r] -= bh; if (a > .62) roof[s.r] = y;
      c.globalAlpha = cl(a * 4); box(x, y, tw, bh + 1, u * .009, s.hue); const sh = c.createLinearGradient(x, 0, x + tw, 0); sh.addColorStop(0, "rgba(255,255,255,.2)"); sh.addColorStop(.5, "rgba(255,255,255,0)"); sh.addColorStop(1, "rgba(0,0,30,.22)"); rr(x, y, tw, bh + 1, u * .009); c.fillStyle = sh; c.fill();
      c.fillStyle = "rgba(0,0,30,.2)"; c.fillRect(x, y + bh - Math.max(1, u * .003), tw, Math.max(1, u * .003));
      const cols = 4, gw = tw / (cols * 1.6 + .6), rows = Math.max(1, Math.floor(bh / (gw * 1.75))), gy = bh / rows;
      for (let q = 0; q < rows; q++) for (let z = 0; z < cols; z++) { const on = rnd(i * 50 + q * 7 + z) < dusk * 1.25; box(x + gw * (.6 + z * 1.6), y + gy * q + (gy - gw * 1.05) / 2, gw, gw * 1.05, gw * .18, on ? "#ffe9a3" : `rgba(255,255,255,${.34 - .2 * dusk})`); }
      c.globalAlpha = 1;
    });
    const hit = at(t, .9, .93);
    REPS.forEach((n, r) => {
      const x = x0 + step * (r + .5); if (roof[r] < base) { const fs = Math.max(11 * w / W, step * .145); text("$" + sums[r].toLocaleString("en-US"), x, roof[r] - fs * 1.1, fs, "#fff"); if (r === lead && t > .1) text("👑", x, roof[r] - fs * 2.5, fs * 1.35, "#fff"); }
      text(n, x, base + (h - base) * .27, Math.max(11.5 * w / W, step * .15), "#fff", 700);
    });
    if (hud) {
      const y = Math.max(h * .16, 108 * h / H), fs = Math.min(w * .15, h * .115);
      c.globalAlpha = hud; c.shadowColor = "rgba(10,14,50,.35)"; c.shadowBlur = u * .03; text(clock(Math.min(1, t)), w / 2, y, fs * .25, "#fff"); text("$" + total.toLocaleString("en-US"), w / 2, y + fs * .75, fs, "#fff"); c.shadowBlur = 0;
      const bw = Math.min(w * .5, u * .42), bx = (w - bw) / 2, by = y + fs * 1.42, bh = Math.max(6 * w / W, fs * .1); box(bx, by, bw, bh, 99, "rgba(255,255,255,.3)"); box(bx, by, Math.max(bh, bw * cl(total / GOAL)), bh, 99, hit ? LIME : "#fff");
      text(hit ? "Goal hit" : "Goal $" + GOAL.toLocaleString("en-US"), w / 2, by + bh + fs * .26, fs * .2, hit ? LIME : "rgba(255,255,255,.92)", 700); c.globalAlpha = 1;
    }
    const b = at(t, .9, 1.06);
    if (b > 0 && b < 1) for (let i = 0; i < 130; i++) {
      const side = i % 2 ? 1 : -1, v = .35 + .75 * rnd(i), ang = -Math.PI / 2 + side * (.1 + .75 * rnd(i + 200)), T = b * 1.5, px = w / 2 - side * w * .42 + Math.cos(ang) * -v * w * .8 * T * -1 * .7, py = h * .95 + Math.sin(ang) * v * h * 1.9 * T + h * 1.05 * T * T;
      c.save(); c.translate(px, py); c.rotate(b * 14 * (rnd(i + 5) - .5) + i); c.globalAlpha = 1 - at(b, .75, 1); c.fillStyle = HUE[i % HUE.length]; const z = u * (.009 + .011 * rnd(i + 3)); c.fillRect(-z, -z * .5 * Math.abs(Math.cos(b * 18 + i)), z * 2, z * Math.abs(Math.cos(b * 18 + i)) + 1); c.restore();
    }
  }

  const SKIN = ["#f2c6a0", "#8d5a3c", "#d99f74", "#5f3b28", "#f0b48c"], HAIR = ["#2b1a12", "#15110f", "#6b3f1f", "#1c1512", "#b9854a"], SHIRT = [BLUE, "#10c4b0", "#ff7a1a", "#7a5cff", "#ffc23d"];
  function person(x, y, s, i, up, look, night) {
    const sk = rgb(SKIN[i % 5], "#1a1440", night * .45), sh = rgb(SHIRT[i % 5], "#1a1440", night * .45), hop = up * s * .16, yy = y - hop; c.lineCap = "round";
    const arm = d => { c.strokeStyle = sh; c.lineWidth = s * .17; c.beginPath(); c.moveTo(x + d * s * .29, yy - s * .5); const ex = x + d * s * mix(.46, .6, up), ey = yy - s * mix(.16, .78, up), hx = x + d * s * mix(.2, .52, up), hy = mix(y - s * .04, yy - s * 1.22, up); c.quadraticCurveTo(ex, ey, hx, hy); c.stroke(); c.fillStyle = sk; c.beginPath(); c.arc(hx, hy, s * .085, 0, 7); c.fill(); };
    c.fillStyle = sh; c.beginPath(); c.moveTo(x - s * .36, y + s * .1); c.lineTo(x - s * .36, yy - s * .42); c.quadraticCurveTo(x - s * .34, yy - s * .66, x, yy - s * .66); c.quadraticCurveTo(x + s * .34, yy - s * .66, x + s * .36, yy - s * .42); c.lineTo(x + s * .36, y + s * .1); c.fill();
    arm(-1); arm(1); c.fillStyle = sk; c.fillRect(x - s * .08, yy - s * .76, s * .16, s * .16);
    const hx = x + look * s * .05, hy = yy - s * .93; c.fillStyle = rgb(HAIR[i % 5], "#0d0a24", night * .5); c.beginPath(); c.arc(hx, hy - s * .035, s * .235, 0, 7); c.fill(); if (i % 2) { c.beginPath(); c.ellipse(hx, hy + s * .1, s * .26, s * .24, 0, 0, 7); c.fill(); }
    c.fillStyle = sk; c.beginPath(); c.ellipse(hx + look * s * .03, hy + s * .03, s * .185, s * .2, 0, 0, 7); c.fill();
    c.fillStyle = "#1b1526"; [-1, 1].forEach(d => { c.beginPath(); c.arc(hx + look * s * .07 + d * s * .07, hy + s * .02 - up * s * .01, s * .02, 0, 7); c.fill(); }); c.strokeStyle = "#1b1526"; c.lineWidth = s * .022; c.beginPath(); c.arc(hx + look * s * .07, hy + s * .08, s * mix(.045, .07, up), .15, Math.PI - .15); c.stroke();
    c.strokeStyle = "#22253a"; c.lineWidth = s * .045; c.beginPath(); c.arc(hx, hy - s * .02, s * .25, Math.PI * 1.06, Math.PI * 1.94); c.stroke(); box(hx - s * .29, hy - s * .07, s * .09, s * .18, s * .04, "#22253a"); box(hx + s * .2, hy - s * .07, s * .09, s * .18, s * .04, "#22253a"); c.lineWidth = s * .025; c.beginPath(); c.moveTo(hx - s * .24, hy + s * .1); c.quadraticCurveTo(hx - s * .2, hy + s * .2, hx - s * .08, hy + s * .16); c.stroke();
  }
  function desk(x, y, s, night) {
    box(x - s * .95, y, s * 1.9, s * .1, s * .04, rgb("#ffffff", "#2b2858", night)); box(x - s * .8, y + s * .1, s * .08, s * .75, 0, rgb("#c9cfe2", "#1c1a40", night)); box(x + s * .72, y + s * .1, s * .08, s * .75, 0, rgb("#c9cfe2", "#1c1a40", night));
    box(x + s * .36, y - s * .46, s * .56, s * .37, s * .04, INK); box(x + s * .6, y - s * .1, s * .08, s * .1, 0, INK); if (night) { c.globalAlpha = night * .7; box(x + s * .39, y - s * .43, s * .5, s * .31, s * .02, "#4f7dff"); c.globalAlpha = 1; }
  }
  const tv = () => { const w = Math.min(W * (W > H ? .4 : .78), H * .62), h = w * 9 / 16; return { x: (W - w) / 2, y: Math.max(H * .17, 92) + (W > H ? 0 : H * .07), w, h }; };
  function floor(T, cam, up, look, night, k) {
    const cx = W / 2, cy = T.y + T.h / 2, zx = mix(cx, W / 2, 1), zy = cy; c.save(); c.translate(zx, mix(cy, H / 2, cl((k - 1) / 1.5))); c.scale(k, k); c.translate(-cx, -zy);
    const fy = H * .74, s = Math.min(W * .2, H * .155); c.fillStyle = rgb("#eef1fb", "#17153d", night); c.fillRect(-W * 3, -H, W * 7, H * 3); c.fillStyle = rgb("#dfe4f5", "#0f0e2b", night); c.fillRect(-W * 3, fy + s * .5, W * 7, H * 2);
    for (let i = -8; i < 12; i++) { const x = cx + i * W * .34 - cam * .45; if (Math.abs(i * W * .34 - cam * .45) < T.w * .72 && cam < W * .2) continue; box(x - W * .1, H * .2, W * .2, H * .24, 14, rgb("#ffffff", "#221f55", night)); box(x - W * .1 + 8, H * .2 + 8, W * .2 - 16, H * .24 - 16, 8, rgb("#cfe4ff", "#ff9d7a", night)); }
    const gap = s * 2.25; for (let i = -9; i <= 9; i++) { const x = cx + i * gap - cam * 1.0; if (x < -s * 2 || x > W + s * 2) continue; const j = ((i % 5) + 5) % 5, wave = cl(up * 1.6 - Math.abs(x - cx) / W * .6); person(x - s * .12, fy, s, j, wave, look(x), night); desk(x, fy, s, night); }
    c.restore();
  }
  function ticket(x, y, w, h, r, tilt, show) {
    c.save(); c.translate(x, y); c.rotate(tilt); c.shadowColor = "rgba(255,61,139,.45)"; c.shadowBlur = h * .35; c.shadowOffsetY = h * .12; box(-w / 2, -h / 2, w, h, r, PINK); c.shadowColor = "transparent";
    if (show) { c.globalAlpha = show; text("Sam sold Phones", -w * .42, -h * .18, h * .2, "rgba(255,255,255,.92)", 700, "left"); text("$450", -w * .42, h * .16, h * .4, "#fff", 800, "left"); text("🎉", w * .33, h * .04, h * .42, "#fff"); c.globalAlpha = 1; } c.restore();
  }
  function bars(cx, cy, s, g, hide) {
    [[-7, 9, BLUE], [0, 17, PINK], [7, 13, LIME]].forEach(([dx, h, f], i) => { if (hide === i) return; const v = s / 17, hh = h * v * g[i]; if (hh > .5) box(cx + (dx - 2) * v, cy + s / 2 - hh, 4 * v, hh, 2 * v, f); });
  }

  function draw(p) {
    c.clearRect(0, 0, W, H); const T = tv();
    if (p < .34) {
      const a = io(at(p, .035, .12)), enter = io(at(p, .07, .17)), ride = at(p, .1, .25), cam = (1 - io(ride)) * W * 1.5, z = io(at(p, .255, .33)), full = { x: 0, y: 0, w: W, h: H };
      c.fillStyle = "#fff"; c.fillRect(0, 0, W, H);
      const R = { x: mix(T.x, 0, z), y: mix(T.y, 0, z), w: mix(T.w, W, z), h: mix(T.h, H, z) }, k = R.w / T.w, s = Math.min(H * .34, W * .62), cy = H * .56;
      const tx = mix(W / 2, W / 2 - cam * .05, a), ty = mix(cy, H * .42 + Math.sin(ride * 7) * H * .025, a), gone = io(at(p, .215, .262)), tw = Math.min(W * .56, 330), th = tw * .36;
      if (enter > 0) {
        c.globalAlpha = enter; floor(T, cam, 0, x => cl((W / 2 - x) / W * 3 + .5) * 2 - 1, 0, k); c.globalAlpha = 1;
        const sl = R.x - cam, f = 10 * k * (1 - z) + 2; box(sl - f, R.y - f, R.w + f * 2, R.h + f * 2, 18 * (1 - z) + 4, INK); c.save(); rr(sl, R.y, R.w, R.h, 10 * (1 - z)); c.clip(); c.translate(sl, R.y);
        day(R.w, R.h, 0, at(p, .3, .34)); if (gone < 1) { c.fillStyle = `rgba(13,16,40,${.86 * (1 - gone)})`; c.fillRect(0, 0, R.w, R.h); } c.restore();
      }
      const drop = io(at(p, .03, .1)); c.save(); c.translate(0, drop * H * .7); bars(W / 2, cy, s, [1, 1, 1], 1); c.restore();
      if (gone < 1) { const w = mix(mix(s / 17 * 4, tw, a), T.w * .1, gone), h = mix(mix(s, th, a), T.w * .05, gone); ticket(mix(tx, T.x + T.w / 2 - cam, gone), mix(ty, T.y + T.h * .75, gone), w, h, mix(s / 17 * 2, 20, a), a * (1 - gone) * Math.sin(ride * 8) * .07, at(a, .75, 1) * (1 - at(gone, .5, .8))); }
      return;
    }
    const t = at(p, .34, .76) * 1.0, end = at(p, .76, .8), tt = t + end * .06;
    if (p < .8) return day(W, H, tt, 1);
    const z = 1 - io(at(p, .8, .87)), m = io(at(p, .895, .95));
    const s = Math.min(H * .3, W * .5), L = { x: W / 2 - s / 2, y: H * .25 + (W > H ? 0 : H * .04), w: s, h: s }, R = { x: mix(mix(T.x, 0, z), L.x, m), y: mix(mix(T.y, 0, z), L.y, m), w: mix(mix(T.w, W, z), L.w, m), h: mix(mix(T.h, H, z), L.h, m) }, k = mix(mix(T.w, W, z), L.w, m) / mix(T.w, L.w, m), f = 10 * k * (1 - z) * (1 - m);
    floor(T, 0, at(p, .81, .86), () => 0, 1, mix(T.w, W, z) / T.w); c.fillStyle = INK; c.globalAlpha = m; c.fillRect(0, 0, W, H); c.globalAlpha = 1;
    box(R.x - f, R.y - f, R.w + f * 2, R.h + f * 2, mix(18 * (1 - z) + 4, s * .28, m), m > .02 ? rgb("#101018", "#ffffff", m) : INK);
    if (m < .4) { c.save(); rr(R.x, R.y, R.w, R.h, mix(10 * (1 - z), s * .28, m)); c.clip(); c.globalAlpha = 1 - at(m, 0, .4); c.translate(R.x, R.y); day(R.w, R.h, 1.06, 1); c.restore(); }
    bars(R.x + R.w / 2, R.y + R.h / 2, s * .53, [0, 1, 2].map(i => { const a = at(p, .926 + i * .011, .968 + i * .011); return a ? 1 - Math.pow(1 - a, 3) * Math.cos(a * 5) : 0; }));
  }

  const skip = root.querySelector(".skip"); let dir = 1, want = 0, now = -1, seen = false, busy = false;
  const size = () => { const b = cv.parentElement, d = Math.min(devicePixelRatio || 1, 1.75), w = b.clientWidth, h = b.clientHeight; if (w === W && h === H) return; W = w; H = h; cv.width = w * d; cv.height = h * d; c.setTransform(d, 0, 0, d, 0, 0); now = -1; };
  const read = () => { if (inside) { want = pos; return; } const r = root.getBoundingClientRect(); want = calm ? 1 : cl(-r.top / Math.max(1, r.height - innerHeight)); };
  let three = null, asked = false, dpr = 1, lite = 0, q3 = "", told = "";
  const can = (() => { if (calm || !cv3 || (navigator.connection && navigator.connection.saveData)) return false; try { const t = document.createElement("canvas").getContext("webgl2", { failIfMajorPerformanceCaveat: !(root.dataset.any || /[?&]3d\b/.test(location.search)) }); if (!t) return false; const e = t.getExtension("WEBGL_lose_context"); if (e) e.loseContext(); return true; } catch (e) { return false; } })();
  if (can) { root.classList.add("wait"); const l = document.createElement("link"); l.rel = "modulepreload"; l.href = new URL("./story3d.js?v=5", document.currentScript ? document.currentScript.src : location.href); document.head.append(l); }
  async function load3d() {
    if (asked || !can) return; asked = true; setTimeout(() => root.classList.remove("wait"), 7000);
    try { if (document.fonts) await document.fonts.ready; const m = await import("./story3d.js?v=5"); dpr = Math.min(devicePixelRatio || 1, innerWidth < 800 ? 1.6 : 1.75); const s = m.create(cv3); cv3.addEventListener("webglcontextlost", () => { three = null; root.classList.remove("is3d", "wait"); now = -1; wake(); }); s.size(W || innerWidth, H || innerHeight, dpr); s.draw(now < 0 ? 0 : now); three = s; q3 = ""; root.classList.add("is3d"); now = -1; wake(); } catch (e) { root.classList.remove("wait"); console.warn("3D story: " + e.message); }
  }
  function paint(p) {
    if (!three) return draw(p);
    const k = W + "x" + H + "@" + dpr; if (k !== q3) { q3 = k; three.size(W, H, dpr); }
    three.draw(p);
    const s = Object.assign({}, three.stats(three.dayAt(p))), v = at(p, .335, .36) * (1 - at(p, .8, .815)), goal0 = s.total; if (live) { count += (goal0 - count) * .16; if (Math.abs(goal0 - count) < 6) count = goal0; s.total = Math.round(count / 10) * 10; if (goal0 === count) s.total = goal0; } const words = s.clock + s.total; hud.style.opacity = v; hud.style.visibility = v > .01 ? "visible" : "hidden";
    if (words !== told) { told = words; hud.children[0].textContent = s.clock; hud.children[1].textContent = "$" + s.total.toLocaleString("en-US"); hud.children[2].firstChild.style.width = Math.min(100, s.total / 40) + "%"; hud.children[3].textContent = s.hit ? "Goal hit 🎉" : "Goal $4,000"; hud.classList.toggle("hit", s.hit); }
  }
  let last = 0, lag = 0, live = false, count = 0, beat = 0, mx = 0, my = 0;
  function pace(t) { const d = t - last; last = t; if (!three || d > 200 || d < 5) return; lag = lag * .92 + d * .08; if (lag > 34 && lite < 3) { lite++; lag = 16; if (lite === 1) dpr = Math.min(dpr, 1.1); else if (lite === 2) { three.lite(1); dpr = 1; } else three.lite(2); } }
  const track = root.querySelector(".track"), nudge = root.querySelector(".nudge"), say = nudge && nudge.querySelector("span"); let still = 0;
  function guide(p) {
    if (!nudge || calm) return; track.style.setProperty("--p", p); track.classList.add("on"); const first = p < .015; nudge.classList.toggle("start", first); if (!first) nudge.classList.remove("show");
    clearTimeout(still); still = setTimeout(() => { track.classList.remove("on"); if (p >= .94) return; say.textContent = p < .015 ? "Scroll to move it" : "Keep scrolling"; nudge.classList.add("show"); }, p < .015 ? 60 : 900); track.classList.toggle("off", p > .985);
  }
  function show(p) {
    guide(p);
    paint(p); if (skip) { skip.classList.toggle("off", dir > 0 ? p > .94 : p < .02); skip.firstElementChild.textContent = dir > 0 ? "↓" : "↑"; } caps.forEach(e => { const a = +e.dataset.from, b = +e.dataset.to, o = a <= 0 ? 1 : at(p, a, a + .022), q = b >= 1 ? 1 : 1 - at(p, b - .022, b), v = calm ? (b >= 1 ? 1 : 0) : o * q; e.style.opacity = v; e.style.transform = `translateY(${(1 - out(o)) * 34 - (1 - q) * 34}px)`; e.style.visibility = v > .01 ? "visible" : "hidden"; });
  }
  function tick(t) { pace(t || 0); busy = false; size(); read(); live = !!three && !calm; if (live) { three.live = (t || performance.now()) / 1000; three.mx += (mx - three.mx) * .06; three.my += (my - three.my) * .06; } const d = want - now, p = now < 0 || calm || Math.abs(d) < .0004 ? want : now + d * .16; if (p !== now) { now = p; show(p); } else if (live && ++beat % 2) paint(p);
    if (seen && (live || Math.abs(want - now) > 0)) wake(); }
  const wake = () => { if (!busy) { busy = true; requestAnimationFrame(tick); } };
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) wake(); }, { rootMargin: "20% 0px" }).observe(root);
  new IntersectionObserver(([e], o) => { if (e.isIntersecting) { o.disconnect(); load3d(); } }, { rootMargin: "250% 0px" }).observe(root);
  let freeY = scrollY; addEventListener("scroll", () => { if (!inside && Math.abs(scrollY - freeY) > 2) dir = scrollY > freeY ? 1 : -1; freeY = scrollY; if (seen) wake(); }, { passive: true }); addEventListener("resize", () => { now = -1; wake(); });
  if (matchMedia("(hover:hover)").matches) addEventListener("pointermove", e => { mx = e.clientX / innerWidth - .5; my = e.clientY / innerHeight - .5; }, { passive: true });
  if (document.fonts) document.fonts.ready.then(() => { now = -1; wake(); });
  const SECONDS = 5, html = document.documentElement, touchy = matchMedia("(pointer:coarse)").matches;
  let pos = 0, goal = 0, inside = false, done = false, running = false, input = -1e9, seenY = 0, seenT = 0, speed = 0, finger = null, stamp = 0, parked = 0, dam = 0, wheelAt = 0;
  const y0 = () => root.getBoundingClientRect().top + scrollY, len = () => Math.max(1, root.offsetHeight - innerHeight), put = y => { scrollTo({ top: y, behavior: "instant" }); parked = scrollY; };
  const park = () => put(y0() + len() * (touchy ? .5 : pos));
  function hold(at, go) { inside = true; pos = goal = at; stamp = 0; root.classList.add("held"); if (touchy) html.style.overflow = "hidden"; park(); aim(go); }
  function free(y) { inside = running = false; finger = null; speed = 0; root.classList.remove("held"); html.style.overflow = ""; if (y !== undefined) put(y); seenY = scrollY; seenT = 0; wake(); }
  function aim(to) { const q = innerHeight * 1.1 / len(); goal = cl(Math.max(pos - q, Math.min(pos + q, to))); if (Math.abs(goal - pos) > 1e-4) dir = goal > pos ? 1 : -1; if (!running) { running = true; stamp = 0; requestAnimationFrame(walk); } }
  function walk(t) {
    if (!inside) return running = false;
    const dt = stamp ? Math.min(50, t - stamp) / 1000 : 1 / 60, max = dt / SECONDS, d = goal - pos; stamp = t; pos += Math.max(-max, Math.min(max, d * Math.min(1, dt * 7))); if (Math.abs(goal - pos) < 2e-4) pos = goal;
    if (!touchy) park(); wake();
    if (pos >= 1) { done = true; dam = performance.now(); return free(y0() + len()); }
    if (pos <= 0 && dir < 0) { dam = performance.now(); return free(y0()); }
    if (pos === goal && !finger) return running = false; requestAnimationFrame(walk);
  }
  function moved() {
    const y = scrollY, a = y0(), b = a + len(), t = performance.now(), user = t - input < 3000, from = seenY; if (seenT && t > seenT) speed = speed * .5 + (y - from) / Math.max(8, t - seenT) * .5; seenY = y; seenT = t;
    if (inside) {
      if (Math.abs(y - parked) < 2) return; if (!user) { if (y > b + 1) done = true; return free(); }
      if (!touchy || y <= a + 1 || y >= b - 1) park(); return;
    }
    if (done || y <= a + 1) return;
    if (!user) { if (y > b + 1) done = true; return; }
    if (from > b) { done = true; return; }
    if (y > b && from > a + 1) { done = true; return; }
    const at = from <= a + 1 ? 0 : cl((from - a) / (b - a)); hold(at, at + Math.sign(y - from) * Math.max(innerHeight * .12, Math.min(innerHeight, Math.abs(speed) * 320)) / len());
  }
  if (!calm) {
    root.classList.add("paced"); seenY = scrollY;
    const grab = T => ({ x: T.clientX, y: T.clientY, from: pos, v: 0, t: performance.now(), last: 0, on: 0 });
    addEventListener("scroll", moved, { passive: true });
    addEventListener("wheel", e => {
      if (e.ctrlKey) return; const t = performance.now(), gap = t - wheelAt; input = wheelAt = t;
      if (!inside) { if (dam && gap < 140 && t - dam < 900) { if (e.cancelable) e.preventDefault(); } else dam = 0; return; }
      if (e.cancelable) { e.preventDefault(); aim(goal + e.deltaY * (e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? innerHeight : 1) / len()); }
    }, { passive: false });
    addEventListener("touchstart", e => { finger = inside && e.touches.length === 1 ? grab(e.touches[0]) : null; if (finger) goal = pos; }, { passive: true });
    addEventListener("touchmove", e => {
      input = performance.now(); if (!inside || e.touches.length !== 1) return; const T = e.touches[0]; if (!finger) { finger = grab(T); finger.on = 1; return; }
      const f = finger, dy = f.y - T.clientY, dx = f.x - T.clientX; if (!f.on) { if (Math.hypot(dx, dy) < 6) return; f.on = Math.abs(dy) > Math.abs(dx) ? 1 : -1; } if (f.on < 0) return; if (e.cancelable) e.preventDefault();
      const n = performance.now(); f.v = f.v * .6 + (dy - f.last) / Math.max(8, n - f.t) * .4; f.last = dy; f.t = n; aim(f.from + dy * 1.15 / len());
    }, { passive: false });
    const lift = () => { const f = finger; finger = null; input = performance.now(); if (f && f.on > 0 && inside) aim(goal + (performance.now() - f.t < 90 ? f.v * 320 / len() : 0)); }; addEventListener("touchend", lift, { passive: true }); addEventListener("touchcancel", lift, { passive: true });
    addEventListener("keydown", e => { if (e.altKey || e.metaKey || e.ctrlKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return; const k = { ArrowDown: 80, ArrowUp: -80, PageDown: innerHeight * .7, PageUp: -innerHeight * .7, " ": innerHeight * (e.shiftKey ? -.7 : .7) }[e.key]; if (!k || (e.key === " " && /^(BUTTON|A|SUMMARY)$/.test(e.target.tagName))) { input = -1e9; if (inside && /^(Home|End)$/.test(e.key)) free(y0() + len() * pos); return; } input = performance.now(); if (inside) { e.preventDefault(); aim(goal + k / len()); } });
    addEventListener("click", () => { input = -1e9; }, true); addEventListener("mousedown", e => { if (e.clientX >= html.clientWidth) input = -1e9; }, true);
    addEventListener("resize", () => { if (inside) park(); });
    skip.addEventListener("click", () => { const down = dir > 0; input = -1e9; if (down) done = true; root.classList.add("leaving"); setTimeout(() => { free(down ? y0() + root.offsetHeight - 72 : y0() - innerHeight); root.classList.remove("leaving"); }, 220); });
  }

  window.dialboardStory = p => { size(); show(p); };
})();
