/*
 * Qualytiq — logo animasyonları: açılış (5 sn) ve kapanış (6,2 sn).
 *
 * Tam logo: açık gri zeminde (#F7F7F7) siyah "Qualytiq" yazısı; Q'nun çapraz çubuğu mor.
 * Harfler logo-vektor.js'teki vektörlerden, Q ölçülmüş geometriden çizilir. Her kare zamanın
 * saf fonksiyonudur (render(t)); çıktı hattı film.js ile aynıdır (render.js).
 *
 * Açılış: mor bir ışık noktası tutuşur → kuyruklu yıldız siyah halkayı çizerek döner →
 *         mor çubuk ışık bıçağı gibi çaprazdan çakar → şok dalgası ve kıvılcımlar →
 *         Q küçülüp yerine geçerken "ualytiq" harfleri Q'nun içinden kayarak çıkar →
 *         kelimenin üzerinden mor bir parıltı geçer.
 * Kapanış: mor yörünge çizgileri → halka dokuz parçadan saat yönünde kilitlenir → harfler
 *          tabandan yükselir → çubuk karşı çaprazdan oturur → slogan → parıltı → bekleme →
 *          harfler Q'ya geri çekilir, çubuk çıkar, halka geriye sarılıp tek bir mor ışığa iner.
 */
(function (root, factory) {
  const api = factory(typeof module === 'object' && module.exports ? require('./logo-vektor.js') : root.QualytiqLogoVektor);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.QualytiqLogo = api;
})(typeof self !== 'undefined' ? self : this, function (V) {
  'use strict';

  const W = 1920, H = 1080, CX = W / 2, CY = H / 2, TAU = Math.PI * 2, FPS = 60;
  const MODES = { acilis: 5.0, kapanis: 6.2 };
  const COL = { bg: '#F7F7F7', ink: '#0C0F14', bar: '#5A2DD0', soft: '139,102,224', lav: '185,162,240', deep: '59,17,128' };
  const FT = '"Q Text"';

  const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
  const lerp = (a, b, t) => a + (b - a) * t;
  const ramp = (t, a, b) => clamp((t - a) / (b - a));
  const E = {
    inCubic: (p) => p * p * p,
    outCubic: (p) => 1 - Math.pow(1 - p, 3),
    inOutCubic: (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2),
    inOutQuart: (p) => (p < 0.5 ? 8 * p ** 4 : 1 - Math.pow(-2 * p + 2, 4) / 2),
    outQuint: (p) => 1 - Math.pow(1 - p, 5),
    inOutQuint: (p) => (p < 0.5 ? 16 * p ** 5 : 1 - Math.pow(-2 * p + 2, 5) / 2),
    outExpo: (p) => (p >= 1 ? 1 : 1 - Math.pow(2, -10 * p)),
    inExpo: (p) => (p <= 0 ? 0 : Math.pow(2, 10 * p - 10)),
  };
  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  let canvas, ctx, S = 1, mode = 'acilis';
  function makeCanvas(w, h) { const c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = Math.ceil(h); return c; }

  // ---------------------------------------------------------------- logo geometrisi
  // Q (birim: dış yarıçap = 1, merkez = halka merkezi); kaynak logodan ölçüldü.
  const QL = { r: 202 / 295, cut: 94 / 295, bar: [[0, -58 / 295], [353 / 295, 1], [225 / 295, 1], [0, 68 / 295]] };
  const MID = (1 + QL.r) / 2;
  const A0 = Math.PI / 2;
  const A_END = (389.5 * Math.PI) / 180;
  const ringAngle = (p) => A0 + (A_END + 0.06 - A0) * p;
  // harfler: kaynak koordinatlarından Path2D
  let LETTERS = null;
  function letters() {
    if (!LETTERS) LETTERS = V.harfler.map((h) => ({ c: h.c, x0: h.x0, x1: h.x1, p: new Path2D(h.d) }));
    return LETTERS;
  }
  // kelime yerleşimi: kaynak → ekran. k ölçek; (wx, wy) halka merkezinin ekran konumu
  const SRC = V.ring, WORD = V.kelime;
  const K_WORD = 1300 / (WORD.x1 - WORD.x0);                 // kelime genişliği 1300 px
  const WORD_CX = (WORD.x0 + WORD.x1) / 2;
  const finalQ = (cy = CY) => ({ x: CX + (SRC.cx - WORD_CX) * K_WORD, y: cy, R: SRC.R * K_WORD });

  function clipCut(g) {
    const L = 4;
    g.beginPath();
    g.moveTo(-L, -L); g.lineTo(L, -L); g.lineTo(L, L - QL.cut); g.lineTo(0, -QL.cut); g.lineTo(0, L); g.lineTo(-L, L); g.closePath();
    g.clip();
  }
  function ringSector(g, a0, a1, f = 1, rot = 0) {
    g.beginPath();
    g.arc(0, 0, f, a0 + rot, a1 + rot, false);
    g.arc(0, 0, QL.r * f, a1 + rot, a0 + rot, true);
    g.closePath();
  }
  function barPath(g, dx = 0, dy = 0) {
    g.beginPath();
    QL.bar.forEach(([u, v], i) => (i ? g.lineTo(u + dx, v + dy) : g.moveTo(u + dx, v + dy)));
    g.closePath();
  }
  // Q: st = {ringA, ringA0, segs, bar:{dx,dy,gx,gy,ghost}}
  function drawQ(q, st, ink = COL.ink, barCol = COL.bar) {
    ctx.save();
    ctx.translate(q.x, q.y); ctx.scale(q.R, q.R);
    ctx.save();
    clipCut(ctx);
    ctx.fillStyle = ink;
    if (st.ringA !== undefined && Math.abs(st.ringA - (st.ringA0 ?? A0)) > 0.002) {
      const a0 = st.ringA0 ?? A0;
      ringSector(ctx, Math.min(a0, st.ringA), Math.max(a0, st.ringA)); ctx.fill();
    }
    if (st.segs) for (const s of st.segs) {
      if (s.al <= 0.003) continue;
      ctx.globalAlpha = s.al;
      ringSector(ctx, s.a0, s.a1, s.f, s.rot); ctx.fill();
    }
    ctx.restore();
    if (st.bar) {
      const b = st.bar;
      ctx.fillStyle = barCol;
      if (b.ghost) for (let k = 1; k <= 6; k++) {
        ctx.globalAlpha = 0.14 * (1 - k / 7) * b.ghost;
        barPath(ctx, b.dx + b.gx * k, b.dy + b.gy * k); ctx.fill();
      }
      ctx.globalAlpha = 1;
      barPath(ctx, b.dx, b.dy); ctx.fill();
    }
    ctx.restore();
  }
  // "ualytiq": q = Q'nun ekran konumu/ölçeği; fx(harf, i) → {dx, dy, a}
  function drawLetters(q, fx, ink = COL.ink) {
    const k = q.R / SRC.R;
    letters().forEach((L, i) => {
      const f = fx ? fx(L, i) : {};
      if (f.a !== undefined && f.a <= 0.003) return;
      ctx.save();
      ctx.globalAlpha = f.a ?? 1;
      ctx.translate(q.x + (f.dx || 0), q.y + (f.dy || 0)); ctx.scale(k, k); ctx.translate(-SRC.cx, -SRC.cy);
      ctx.fillStyle = ink;
      ctx.fill(L.p, 'evenodd');
      ctx.restore();
    });
  }
  // harfin, sağ kenarı halkanın dış kenarına değene kadar sola kayması gereken mesafe (ekran px)
  const hideOffset = (L, q) => (L.x1 - (SRC.cx + SRC.R)) * (q.R / SRC.R);
  const ringEdge = (q) => q.x + q.R * 0.98;

  // ---------------------------------------------------------------- efektler
  function glow(x, y, r, rgb, a) {
    if (a <= 0.003 || r <= 0) return;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${rgb},${a})`);
    g.addColorStop(0.35, `rgba(${rgb},${a * 0.35})`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  function flare(x, y, len, a) {
    if (a <= 0.003) return;
    ctx.save(); ctx.translate(x, y); ctx.scale(1, 0.016);
    glow(0, 0, len, COL.soft, a * 0.55);
    ctx.restore();
    glow(x, y, len * 0.07, COL.soft, a * 0.8);
  }
  function background() {
    ctx.save(); ctx.setTransform(S, 0, 0, S, 0, 0);
    ctx.fillStyle = COL.bg; ctx.fillRect(-10, -10, W + 20, H + 20);
    const g = ctx.createRadialGradient(CX, CY, 0, CX, CY, W * 0.6);
    g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(-10, -10, W + 20, H + 20);
    for (const [x, y, r, a] of [[-160, H + 120, 820, 0.07], [W + 180, -140, 760, 0.05]]) glow(x, y, r, COL.soft, a);
    ctx.restore();
  }
  let DUST = null;
  function dust(t, a, push) {
    if (a <= 0.003) return;
    if (!DUST) { const r = rng(9); DUST = Array.from({ length: 110 }, () => ({ x: r() * W, y: r() * H, z: r(), vx: (r() - 0.5) * 10, vy: -4 - r() * 9, ph: r() * TAU })); }
    ctx.save();
    for (const d of DUST) {
      let x = (d.x + d.vx * t + W) % W, y = ((d.y + d.vy * t) % H + H) % H;
      if (push) {
        const dx = x - push.x, dy = y - push.y, dist = Math.hypot(dx, dy) + 1;
        const k = push.k * Math.exp(-Math.pow((dist - push.r) / 170, 2));
        x += (dx / dist) * k * 110; y += (dy / dist) * k * 110;
      }
      ctx.globalAlpha = a * (0.06 + 0.22 * d.z) * (0.55 + 0.45 * Math.sin(t * 1.7 + d.ph));
      ctx.fillStyle = d.z > 0.6 ? '#8B66E0' : '#B9A2F0';
      ctx.beginPath(); ctx.arc(x, y, 0.8 + d.z * 2, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }
  function makeSparks(seed, n, speed, origin) {
    const r = rng(seed);
    return Array.from({ length: n }, () => {
      const ang = r() * TAU, v = speed * (0.25 + Math.pow(r(), 0.6));
      const [x0, y0] = origin(r);
      return { x0, y0, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v, life: 0.5 + r() * 0.8, w: 1 + r() * 2.6, dark: r() < 0.3 };
    });
  }
  function sparks(list, t0, t, ox, oy, sc = 1, a = 1) {
    const dt = t - t0;
    if (dt <= 0) return;
    ctx.save(); ctx.lineCap = 'round';
    for (const p of list) {
      if (dt > p.life) continue;
      const k = 3.2, tr = (1 - Math.exp(-k * dt)) / k, tr0 = (1 - Math.exp(-k * Math.max(0, dt - 0.04))) / k;
      const x = ox + (p.x0 + p.vx * tr) * sc, y = oy + (p.y0 + p.vy * tr) * sc + 50 * dt * dt;
      const xb = ox + (p.x0 + p.vx * tr0) * sc, yb = oy + (p.y0 + p.vy * tr0) * sc + 50 * Math.max(0, dt - 0.04) ** 2;
      const fade = Math.pow(1 - dt / p.life, 1.4);
      ctx.strokeStyle = p.dark ? `rgba(12,15,20,${(0.5 * a * fade).toFixed(3)})` : `rgba(90,45,208,${(a * fade).toFixed(3)})`;
      ctx.lineWidth = p.w * (0.4 + 0.6 * fade);
      ctx.beginPath(); ctx.moveTo(xb, yb); ctx.lineTo(x, y); ctx.stroke();
    }
    ctx.restore();
  }
  function shockwave(x, y, t0, t, r0, r1, dur, a = 1) {
    const p = ramp(t, t0, t0 + dur);
    if (p <= 0 || p >= 1) return;
    const e = E.outCubic(p);
    ctx.save();
    ctx.beginPath(); ctx.arc(x, y, lerp(r0, r1, e), 0, TAU);
    ctx.strokeStyle = `rgba(90,45,208,${(a * 0.5 * Math.pow(1 - p, 1.6)).toFixed(3)})`;
    ctx.lineWidth = lerp(8, 1, e); ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, lerp(r0, r1, e) * 0.93, 0, TAU);
    ctx.strokeStyle = `rgba(185,162,240,${(a * 0.4 * Math.pow(1 - p, 2)).toFixed(3)})`;
    ctx.lineWidth = lerp(26, 3, e); ctx.stroke();
    ctx.restore();
  }
  // halka üzerinde kuyruklu yıldız (mor enerji)
  function comet(q, aHead, aTail, a = 1) {
    if (a <= 0.003) return;
    ctx.save(); ctx.lineCap = 'round';
    const N = 40;
    for (let i = 0; i < N; i++) {
      const f1 = (i + 1) / N;
      const b0 = lerp(aTail, aHead, i / N), b1 = lerp(aTail, aHead, f1);
      ctx.beginPath(); ctx.arc(q.x, q.y, q.R * MID, Math.min(b0, b1), Math.max(b0, b1));
      ctx.strokeStyle = `rgba(139,102,224,${(a * Math.pow(f1, 2.2) * 0.85).toFixed(3)})`;
      ctx.lineWidth = q.R * (1 - QL.r) * lerp(0.12, 1.2, Math.pow(f1, 1.5));
      ctx.stroke();
    }
    ctx.restore();
    const hx = q.x + Math.cos(aHead) * q.R * MID, hy = q.y + Math.sin(aHead) * q.R * MID;
    glow(hx, hy, q.R * 1.1, COL.soft, 0.5 * a);
    glow(hx, hy, q.R * 0.22, '255,255,255', 0.95 * a);
    flare(hx, hy, q.R * 3, 0.7 * a);
  }
  // logonun altında yumuşak gölge + morumsu ışıma (derinlik)
  function shadowOf(fn, a) {
    if (a <= 0.003) return;
    const lc = layer(0), lg = lc.getContext('2d');
    lg.setTransform(1, 0, 0, 1, 0, 0); lg.clearRect(0, 0, lc.width, lc.height);
    lg.setTransform(S, 0, 0, S, 0, 0);
    const prev = ctx; ctx = lg; fn(); ctx = prev;
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 0.1 * a; ctx.filter = `blur(${(36 * S).toFixed(1)}px)`;
    ctx.drawImage(lc, 0, 26 * S);
    ctx.restore();
  }
  const layers = [];
  function layer(i) {
    if (!layers[i] || layers[i].width !== canvas.width) layers[i] = makeCanvas(canvas.width, canvas.height);
    return layers[i];
  }
  // kelimenin üzerinden geçen mor parıltı (yalnız şeklin içinde)
  function sheen(fn, x0, x1, p) {
    if (p <= 0 || p >= 1) return;
    const lc = layer(1), lg = lc.getContext('2d');
    lg.setTransform(1, 0, 0, 1, 0, 0); lg.clearRect(0, 0, lc.width, lc.height);
    lg.setTransform(S, 0, 0, S, 0, 0);
    const prev = ctx; ctx = lg; fn();
    ctx.globalCompositeOperation = 'source-in';
    const bx = lerp(x0 - 260, x1 + 260, E.inOutCubic(p));
    const g = ctx.createLinearGradient(bx - 180, 0, bx + 180, 0);
    g.addColorStop(0, 'rgba(139,102,224,0)'); g.addColorStop(0.5, 'rgba(160,130,240,0.95)'); g.addColorStop(1, 'rgba(139,102,224,0)');
    ctx.save(); ctx.setTransform(S, 0.0, -0.35 * S, S, 0, 0); ctx.fillStyle = g; ctx.fillRect(-400, 0, W + 800, H); ctx.restore();
    ctx = prev;
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(lc, 0, 0); ctx.restore();
  }
  function text(str, cx, y, o) {
    ctx.save();
    ctx.font = `${o.weight} ${o.size}px ${FT}`;
    ctx.letterSpacing = (o.track * o.size) + 'px';
    const w = ctx.measureText(str).width - o.track * o.size;
    ctx.globalAlpha = o.alpha ?? 1; ctx.fillStyle = o.color;
    ctx.fillText(str, cx - w / 2, y);
    ctx.restore();
  }
  function punchCam(t, t0, amp, sh) {
    const pun = t >= t0 ? amp * Math.exp(-(t - t0) * 7) : 0;
    const s = t >= t0 ? sh * Math.exp(-(t - t0) * 9) : 0;
    ctx.translate(CX + Math.sin(t * 91) * s, CY + Math.cos(t * 77) * s); ctx.scale(1 + pun, 1 + pun); ctx.translate(-CX, -CY);
  }

  // ================================================================ AÇILIŞ (5 sn)
  const I = { ignite: 0.25, ring0: 0.45, ring1: 1.3, bar0: 1.28, hit: 1.55, move0: 1.95, move1: 2.65, sheen0: 2.85, sheen1: 3.7 };
  const I_SPARK_CUT = makeSparks(11, 36, 700, () => [0, 0]);
  const I_SPARK_HIT = makeSparks(12, 130, 1300, (r) => { const u = r(); return [u * 230, lerp(-0.2, 1, u) * 230]; });
  function renderIntro(t) {
    const fq = finalQ(CY);
    const mv = E.inOutQuint(ramp(t, I.move0, I.move1));
    const big = { x: CX - 0.1 * 230, y: CY, R: 230 };
    const q = { x: lerp(big.x, fq.x, mv), y: lerp(big.y, fq.y, mv), R: lerp(big.R, fq.R, mv) };
    background();
    ctx.save();
    punchCam(t, I.hit, 0.035, 5);
    dust(t, ramp(t, 0, 0.8), t >= I.hit ? { x: q.x + q.R * 0.4, y: q.y + q.R * 0.4, r: (t - I.hit) * 1300, k: Math.exp(-(t - I.hit) * 1.5) } : null);
    glow(q.x + q.R * 0.2, q.y + q.R * 0.2, q.R * 3.4, COL.soft, 0.16 * ramp(t, I.ring0, I.ring1) + (t >= I.hit ? 0.28 * Math.exp(-(t - I.hit) * 2.2) : 0));
    // tutuşma
    const sx = q.x, sy = q.y + q.R * MID;
    const ig = ramp(t, I.ignite, I.ignite + 0.22) * (1 - ramp(t, I.ring0 + 0.1, I.ring0 + 0.3));
    if (ig > 0) { glow(sx, sy, 150 * ig, COL.soft, 0.55 * ig); glow(sx, sy, 22 * ig, COL.deep, 0.9 * ig); flare(sx, sy, 560 * ig, ig); }
    // halka
    const rp = E.inOutQuart(ramp(t, I.ring0, I.ring1));
    const aHead = ringAngle(rp);
    const st = { ringA: rp > 0 ? Math.min(aHead, A_END + 0.06) : undefined };
    const bp = ramp(t, I.bar0, I.hit);
    if (t >= I.bar0) {
      const d = (1 - E.inCubic(bp)) * 9.5;
      st.bar = { dx: -d / Math.SQRT2, dy: -d / Math.SQRT2, gx: -0.22, gy: -0.22, ghost: bp < 1 ? 1 : 0 };
    }
    // harfler Q'nun içinden kayarak çıkar (Q'nun merkezinin sağında görünür)
    const showLetters = t >= I.move0;
    const drawAll = () => {
      if (showLetters) {
        ctx.save();
        ctx.beginPath(); ctx.rect(ringEdge(q), 0, W, H); ctx.clip();
        drawLetters(q, (L, i) => {
          const d = (6 - i) * 0.045;   // en sağdaki harf önden gider: aralar açılır, harfler çakışmaz
          const p = E.outExpo(ramp(t, I.move0 + 0.08 + d, I.move0 + 0.9 + d));
          return { dx: -hideOffset(L, q) * (1 - p) };
        });
        ctx.restore();
      }
      drawQ(q, st);
    };
    shadowOf(drawAll, ramp(t, I.ring0, I.ring1));
    drawAll();
    if (rp > 0 && rp < 1) comet(q, Math.min(aHead, A_END), Math.max(A0, aHead - 1.6), 1);
    const cutX = q.x + Math.cos(A_END) * q.R * MID, cutY = q.y + Math.sin(A_END) * q.R * MID;
    sparks(I_SPARK_CUT, I.ring1 - 0.03, t, cutX, cutY, 1, 0.9);
    if (t >= I.ring1 - 0.05 && t < I.ring1 + 0.35) flare(cutX, cutY, 640, 0.8 * (1 - ramp(t, I.ring1 - 0.05, I.ring1 + 0.35)));
    // ışık bıçağı izi
    if (t >= I.bar0 && bp < 1) {
      const d = (1 - E.inCubic(bp)) * 9.5 * q.R;
      const tipX = q.x + 0.95 * q.R - d / Math.SQRT2, tipY = q.y + 0.95 * q.R - d / Math.SQRT2;
      const g = ctx.createLinearGradient(tipX - 900, tipY - 900, tipX, tipY);
      g.addColorStop(0, 'rgba(139,102,224,0)'); g.addColorStop(1, 'rgba(90,45,208,0.9)');
      ctx.save(); ctx.strokeStyle = g; ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(tipX - 900, tipY - 900); ctx.lineTo(tipX, tipY); ctx.stroke(); ctx.restore();
    }
    if (t >= I.hit) {
      const hx = q.x + 0.55 * q.R, hy = q.y + 0.55 * q.R;
      glow(hx, hy, q.R * 2.6, COL.lav, 0.55 * Math.exp(-(t - I.hit) * 5));
      shockwave(hx, hy, I.hit, t, q.R * 0.6, q.R * 7, 1.2, 1);
      shockwave(hx, hy, I.hit + 0.08, t, q.R * 0.4, q.R * 4.2, 0.9, 0.6);
      sparks(I_SPARK_HIT, I.hit, t, q.x, q.y, q.R / 230, 1);
      flare(hx, hy, 1500, 0.9 * Math.exp(-(t - I.hit) * 4));
    }
    // parıltı
    const sp = ramp(t, I.sheen0, I.sheen1);
    if (sp > 0 && sp < 1) sheen(() => { drawLetters(fq); drawQ(fq, { ringA: A_END + 0.06, bar: { dx: 0, dy: 0 } }, COL.ink, '#FFFFFF'); }, CX - 650, CX + 650, sp);
    ctx.restore();
  }

  // ================================================================ KAPANIŞ (6,2 sn)
  const K = {
    orbit1: 0.7, seg0: 0.25, seg1: 1.2, letters0: 0.75, bar0: 1.1, lock: 1.42, tag0: 1.85,
    sheen0: 2.45, sheen1: 3.25, out0: 4.25, back0: 4.4, center0: 4.85, barOut: 5.0, unwind0: 5.2, unwind1: 5.8, end: 6.05,
  };
  const NSEG = 9;
  const SEGS = (() => {
    const r = rng(21), span = A_END + 0.06 - A0;
    return Array.from({ length: NSEG }, (_, k) => ({
      a0: A0 + (span * k) / NSEG - 0.004, a1: A0 + (span * (k + 1)) / NSEG + 0.004,
      f0: 1.8 + r() * 1.4, rot0: (r() < 0.5 ? -1 : 1) * (0.9 + r() * 1.6), d: K.seg0 + (k / NSEG) * (K.seg1 - K.seg0 - 0.32),
    }));
  })();
  const K_SPARK_LOCK = makeSparks(31, 100, 1100, (r) => { const u = r(); return [u * 120, lerp(-0.2, 1, u) * 120]; });
  function renderOutro(t) {
    const fq = finalQ(CY - 30);
    const cen = E.inOutQuint(ramp(t, K.center0, K.center0 + 0.45));
    const q = { x: lerp(fq.x, CX - 0.1 * 170, cen), y: lerp(fq.y, CY, cen), R: lerp(fq.R, 170, cen) };
    background();
    ctx.save();
    punchCam(t, K.lock, 0.025, 3);
    const endA = 1 - ramp(t, K.end - 0.15, K.end + 0.15);
    dust(t + 3, ramp(t, 0, 0.6) * endA, t >= K.lock ? { x: q.x, y: q.y, r: (t - K.lock) * 1200, k: Math.exp(-(t - K.lock) * 1.6) } : null);
    // yörünge çizgileri
    const ob = 1 - ramp(t, K.orbit1 - 0.25, K.orbit1 + 0.2);
    if (ob > 0) {
      ctx.save(); ctx.lineCap = 'round';
      for (let i = 0; i < 4; i++) {
        const rr = q.R * lerp(2.8 - i * 0.4, MID, E.inOutCubic(ramp(t, 0, K.orbit1))), a = t * (2.2 + i * 0.7) * (i % 2 ? -1 : 1) + i;
        ctx.beginPath(); ctx.arc(q.x, q.y, rr, a, a + 1.1 + i * 0.25);
        ctx.strokeStyle = `rgba(90,45,208,${(0.55 * ob * ramp(t, 0.05 + i * 0.05, 0.35 + i * 0.05)).toFixed(3)})`;
        ctx.lineWidth = 2.2; ctx.stroke();
      }
      ctx.restore();
    }
    const un = E.inOutCubic(ramp(t, K.unwind0, K.unwind1));
    const st = {};
    if (t < K.unwind0) st.segs = SEGS.map((s) => { const p = ramp(t, s.d, s.d + 0.38), e = E.outExpo(p); return { a0: s.a0, a1: s.a1, f: lerp(s.f0, 1, e), rot: lerp(s.rot0, 0, e), al: clamp(p * 3) }; });
    else st.ringA = lerp(A_END + 0.06, A0, un);
    if (t >= K.bar0) {
      const bp = ramp(t, K.bar0, K.lock);
      let d = (1 - E.inCubic(bp)) * 8;
      const op = E.inCubic(ramp(t, K.barOut, K.barOut + 0.28));
      d -= op * 9.5;
      st.bar = { dx: d / Math.SQRT2, dy: d / Math.SQRT2, gx: bp < 1 ? 0.2 : -0.2, gy: bp < 1 ? 0.2 : -0.2, ghost: bp < 1 || (op > 0 && op < 1) ? 1 : 0 };
    }
    const drawAll = () => {
      // harfler: tabandan yükselir; kapanışta Q'nun içine geri kayar
      if (t >= K.letters0 && t < K.center0 + 0.1) {
        ctx.save();
        if (t >= K.back0) { ctx.beginPath(); ctx.rect(ringEdge(q), 0, W, H); ctx.clip(); }
        drawLetters(q, (L, i) => {
          const p = E.outExpo(ramp(t, K.letters0 + i * 0.06, K.letters0 + 0.7 + i * 0.06));
          const b = E.inOutCubic(ramp(t, K.back0 + i * 0.035, K.back0 + 0.42 + i * 0.035));  // soldaki önce girer
          return { dy: (1 - p) * 70, dx: -hideOffset(L, q) * b, a: clamp(p * 2.5) };
        });
        ctx.restore();
      }
      drawQ(q, st);
    };
    shadowOf(drawAll, ramp(t, 0.3, 1.2) * (1 - un));
    drawAll();
    for (const s of SEGS) {
      const tl = s.d + 0.3;
      if (t >= tl && t < tl + 0.3) { const am = (s.a0 + s.a1) / 2; flare(q.x + Math.cos(am) * q.R * MID, q.y + Math.sin(am) * q.R * MID, 260, 0.5 * (1 - (t - tl) / 0.3)); }
    }
    if (t >= K.lock) {
      const hx = q.x + 0.5 * q.R, hy = q.y + 0.5 * q.R;
      glow(hx, hy, q.R * 2.8, COL.lav, 0.5 * Math.exp(-(t - K.lock) * 5));
      shockwave(hx, hy, K.lock, t, q.R * 0.5, q.R * 6.5, 1.1, 0.8);
      sparks(K_SPARK_LOCK, K.lock, t, q.x, q.y, q.R / 120, 0.9);
      flare(hx, hy, 1200, 0.8 * Math.exp(-(t - K.lock) * 4.5));
    }
    if (un > 0 && un < 1) { const ah = lerp(A_END, A0, un); comet(q, ah, Math.min(A_END, ah + 1.4), 1); }
    // son ışık noktası
    const ep = ramp(t, K.unwind1 - 0.05, K.end);
    if (ep > 0 && t < K.end + 0.2) {
      const px = q.x, py = q.y + q.R * MID;
      const a = Math.sin(clamp(ep * 1.15) * Math.PI) * (1 - ramp(t, K.end - 0.05, K.end + 0.2));
      glow(px, py, 160, COL.soft, 0.6 * a); glow(px, py, 20, COL.deep, a); flare(px, py, 900 * a, a);
    }
    // slogan
    const tp = E.outCubic(ramp(t, K.tag0, K.tag0 + 0.7)) * (1 - ramp(t, K.out0, K.out0 + 0.35));
    if (tp > 0) text('DAHA AKILLI YORUM YÖNETİMİ.', CX, fq.y + fq.R + 120 + (1 - tp) * 10, { weight: 500, size: 27, track: 0.3, color: '#6B6880', alpha: tp });
    const sp = ramp(t, K.sheen0, K.sheen1);
    if (sp > 0 && sp < 1) sheen(() => { drawLetters(fq); drawQ(fq, { ringA: A_END + 0.06, bar: { dx: 0, dy: 0 } }, COL.ink, '#FFFFFF'); }, CX - 650, CX + 650, sp);
    ctx.restore();
  }

  // ================================================================ API
  function init(cv, scale, m) {
    canvas = cv; ctx = cv.getContext('2d', { alpha: false }); S = scale || cv.width / W;
    mode = MODES[m] ? m : 'acilis';
  }
  function render(t) {
    t = clamp(t, 0, MODES[mode] - 1e-6);
    ctx.setTransform(S, 0, 0, S, 0, 0);
    ctx.globalAlpha = 1; ctx.filter = 'none'; ctx.globalCompositeOperation = 'source-over';
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    if (mode === 'kapanis') renderOutro(t); else renderIntro(t);
  }
  function cues() { return { acilis: { ...I }, kapanis: { ...K, segs: SEGS.map((s) => s.d + 0.3) } }; }
  return { W, H, FPS, MODES, init, render, cues, get DURATION() { return MODES[mode]; } };
});
