/*
 * Qualytiq — reklam filmi (43,5 sn, 16:9).
 *
 * Her kare zamanın saf bir fonksiyonudur: render(t) aynı t için her zaman aynı
 * kareyi çizer. Böylece tarayıcıda gerçek zamanlı önizleme ile 4K/60 kare kare
 * çıktı birebir aynıdır. Mantıksal tuval 1920×1080; çıktı ölçeği init() ile verilir.
 *
 * Sahneler: 1 Sorun (0–7) · 2 Sonuçlar (7–14) · 3 Dönüm noktası (14–16,7)
 *           4 Qualytiq: kaynaklar ve yanıt boru hattı (16,7–25) · 5 Dönüşüm (25–35,1)
 *           6 Marka (35,1–43,5)
 * Zamanlamalar müziğin vuruşlarına göre ayarlıdır (bkz. ses.js ve muzik-kaynak/).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.QualytiqFilm = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const W = 1920, H = 1080, CX = W / 2, CY = H / 2;
  const DURATION = 42, FPS = 60;
  const TAU = Math.PI * 2;

  // ---------------------------------------------------------------- palette
  const C = {
    white: '#FFFFFF', paper: '#F5F5F7', black: '#000000',
    label: '#1D1D1F', label2: '#6E6E73', label3: '#A1A1A6', hair: '#E8E8ED',
    p: '#3B1180',        // ana vurgu: koyu, dolgun mor
    pDeep: '#1E0646', pDark: '#2A0A5E', pMid: '#5A2DB0', pSoft: '#8B66E0',
    pTint: '#F3EFFB', pTint2: '#E6DCF7',
    red: '#E5484D',
    dCard: '#1C0B3D', dTile: '#2B1655', dText: '#F5F3FB', dText2: '#A79CC4',
  };

  // ---------------------------------------------------------------- math
  const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
  const lerp = (a, b, t) => a + (b - a) * t;
  const ramp = (t, a, b) => clamp((t - a) / (b - a));
  const E = {
    lin: (p) => p,
    inCubic: (p) => p * p * p,
    outCubic: (p) => 1 - Math.pow(1 - p, 3),
    inOutCubic: (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2),
    inQuart: (p) => p * p * p * p,
    outQuart: (p) => 1 - Math.pow(1 - p, 4),
    outQuint: (p) => 1 - Math.pow(1 - p, 5),
    inOutQuint: (p) => (p < 0.5 ? 16 * p * p * p * p * p : 1 - Math.pow(-2 * p + 2, 5) / 2),
    outExpo: (p) => (p >= 1 ? 1 : 1 - Math.pow(2, -10 * p)),
    inExpo: (p) => (p <= 0 ? 0 : Math.pow(2, 10 * p - 10)),
    inOutExpo: (p) => (p <= 0 ? 0 : p >= 1 ? 1 : p < 0.5 ? Math.pow(2, 20 * p - 10) / 2 : (2 - Math.pow(2, -20 * p + 10)) / 2),
    outBack: (p, s = 1.70158) => 1 + (s + 1) * Math.pow(p - 1, 3) + s * Math.pow(p - 1, 2),
    inBack: (p, s = 1.70158) => (s + 1) * p * p * p - s * p * p,
    outElastic: (p) => (p <= 0 ? 0 : p >= 1 ? 1 : Math.pow(2, -10 * p) * Math.sin((p * 10 - 0.75) * (TAU / 3)) + 1),
  };
  // sönümlü yay: dt saniye sonra 0→1 (aşma ile)
  function spring(dt, freq = 2.2, damp = 0.55) {
    if (dt <= 0) return 0;
    const w = TAU * freq, wd = w * Math.sqrt(1 - damp * damp);
    return 1 - Math.exp(-damp * w * dt) * (Math.cos(wd * dt) + ((damp * w) / wd) * Math.sin(wd * dt));
  }
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const hash = (n) => { const r = rng(n * 7919 + 13); r(); return r(); };
  // düzgün, belirlenimci gürültü (sallantı için)
  const wobble = (t, seed) => Math.sin(t * 13.1 + seed * 1.7) * 0.5 + Math.sin(t * 29.3 + seed * 4.1) * 0.3 + Math.sin(t * 47.9 + seed) * 0.2;

  // ---------------------------------------------------------------- state
  let canvas = null, ctx = null, S = 1;
  const FD = '"Q Display"', FT = '"Q Text"';
  const fnt = (w, s, fam) => `${w} ${s}px ${fam || FD}`;

  function makeCanvas(w, h) {
    if (typeof document !== 'undefined') {
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
      return c;
    }
    return new OffscreenCanvas(Math.max(1, Math.ceil(w)), Math.max(1, Math.ceil(h)));
  }

  // ---------------------------------------------------------------- text
  const layoutCache = new Map();
  // Harf harf yerleşim: önek genişlikleriyle ölçülür, böylece kerning korunur.
  function layout(text, weight, size, trackEm = 0, fam = FD) {
    const key = text + '|' + weight + '|' + size + '|' + trackEm + '|' + fam;
    let L = layoutCache.get(key);
    if (L) return L;
    const track = trackEm * size;
    ctx.save();
    ctx.font = fnt(weight, size, fam);
    ctx.letterSpacing = '0px';
    const chars = [];
    let prev = 0;
    for (let i = 0; i < text.length; i++) {
      const w = ctx.measureText(text.slice(0, i + 1)).width;
      chars.push({ c: text[i], x: prev + i * track, w: w - prev, i });
      prev = w;
    }
    ctx.restore();
    const width = prev + Math.max(0, text.length - 1) * track;
    const words = [];
    let cur = null;
    chars.forEach((ch) => {
      if (ch.c === ' ') { cur = null; return; }
      if (!cur) { cur = { chars: [], x0: ch.x, x1: 0 }; words.push(cur); }
      cur.chars.push(ch);
      cur.x1 = ch.x + ch.w;
    });
    L = { text, chars, words, width, weight, size, fam, track };
    layoutCache.set(key, L);
    return L;
  }
  function fitSize(text, weight, maxW, maxSize, trackEm = 0, fam = FD) {
    const L = layout(text, weight, 100, trackEm, fam);
    return Math.min(maxSize, Math.floor((maxW / L.width) * 100));
  }
  function measure(text, weight, size, fam = FT) {
    return layout(text, weight, size, 0, fam).width;
  }
  // tek satır, düz çizim
  function text(str, x, y, o) {
    ctx.font = fnt(o.weight || 400, o.size, o.fam || FT);
    ctx.letterSpacing = ((o.track || 0) * o.size) + 'px';
    ctx.fillStyle = o.color || C.label;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    let w = 0;
    if (o.align && o.align !== 'left') {
      w = layout(str, o.weight || 400, o.size, o.track || 0, o.fam || FT).width;
      x -= o.align === 'center' ? w / 2 : w;
    }
    ctx.fillText(str, x, y);
    ctx.letterSpacing = '0px';
  }
  function ellipsize(str, weight, size, maxW, fam = FT) {
    if (measure(str, weight, size, fam) <= maxW) return str;
    let s = str;
    while (s.length > 1 && measure(s + '…', weight, size, fam) > maxW) s = s.slice(0, -1);
    return s.trimEnd() + '…';
  }
  const wrapCache = new Map();
  function wrap(str, weight, size, maxW, fam = FT) {
    const key = str + '|' + weight + '|' + size + '|' + maxW;
    let r = wrapCache.get(key);
    if (r) return r;
    const words = str.split(' ');
    r = [];
    let line = '';
    for (const w of words) {
      const test = line ? line + ' ' + w : w;
      if (measure(test, weight, size, fam) > maxW && line) { r.push(line); line = w; }
      else line = test;
    }
    if (line) r.push(line);
    wrapCache.set(key, r);
    return r;
  }

  /*
   * Kinetik başlık çizimi. fx(ch, word, L) → {dx, dy, sx, sy, rot, a} ya da null.
   * mask: her kelime kendi taban çizgisi penceresinde kırpılır (maske ile yükselme).
   */
  function drawKinetic(L, cx, y, color, fx, o = {}) {
    const x0 = o.align === 'left' ? cx : cx - L.width / 2;
    ctx.font = fnt(L.weight, L.size, L.fam);
    ctx.letterSpacing = '0px';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = color;
    const baseA = ctx.globalAlpha;
    L.words.forEach((word, wi) => {
      if (o.mask) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(x0 + word.x0 - L.size * 0.3, y - L.size * 1.02, word.x1 - word.x0 + L.size * 0.6, L.size * 1.3);
        ctx.clip();
      }
      for (const ch of word.chars) {
        const f = fx ? fx(ch, wi, L) : null;
        if (f && f.a !== undefined && f.a <= 0.001) continue;
        const px = x0 + ch.x + ch.w / 2, py = y;
        ctx.globalAlpha = baseA * (f && f.a !== undefined ? f.a : 1);
        if (f && (f.rot || f.sx !== undefined || f.sy !== undefined || f.dx || f.dy)) {
          ctx.save();
          ctx.translate(px + (f.dx || 0), py + (f.dy || 0));
          if (f.rot) ctx.rotate(f.rot);
          ctx.scale(f.sx !== undefined ? f.sx : 1, f.sy !== undefined ? f.sy : 1);
          if (f.color) ctx.fillStyle = f.color;
          ctx.fillText(ch.c, -ch.w / 2, 0);
          ctx.restore();
          if (f.color) ctx.fillStyle = color;
        } else {
          if (f && f.color) ctx.fillStyle = f.color;
          ctx.fillText(ch.c, px - ch.w / 2, py);
          if (f && f.color) ctx.fillStyle = color;
        }
      }
      if (o.mask) ctx.restore();
    });
    ctx.globalAlpha = baseA;
  }
  // kelime kelime maskeli yükseliş (giriş) ve yukarı çıkış
  function maskRise(L, cx, y, color, tIn, tOut, opt = {}) {
    const stag = opt.stagger ?? 0.09, dur = opt.dur ?? 0.62;
    drawKinetic(L, cx, y, color, (ch, wi) => {
      const pin = E.outExpo(ramp(tIn, wi * stag, wi * stag + dur));
      const pout = tOut === undefined ? 0 : E.inOutQuint(ramp(tOut, wi * 0.05, wi * 0.05 + 0.42));
      if (pin <= 0) return { a: 0 };
      return { dy: (1 - pin) * L.size * 1.08 - pout * L.size * 1.15 };
    }, { mask: true, align: opt.align });
  }
  // büyükten sert iniş + bulanıklık
  function slam(L, cx, y, color, tIn, opt = {}) {
    const p = E.outExpo(ramp(tIn, 0, opt.dur ?? 0.5));
    if (p <= 0) return;
    const s = lerp(opt.from ?? 1.4, 1, p);
    ctx.save();
    ctx.globalAlpha *= clamp(p * 2.2);
    const blur = (1 - p) * (opt.blur ?? 16) * S;
    if (blur > 0.4) ctx.filter = `blur(${blur.toFixed(1)}px)`;
    ctx.translate(cx + (opt.dx || 0) * (1 - p), y - L.size * 0.36);
    ctx.scale(s, s);
    drawKinetic(L, 0, L.size * 0.36, color, null);
    ctx.restore();
  }

  // ---------------------------------------------------------------- shapes
  function rr(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
  function star(g, x, y, r, fill) {
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const rad = i % 2 ? r * 0.45 : r;
      const px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad;
      i ? g.lineTo(px, py) : g.moveTo(px, py);
    }
    g.closePath();
    g.fillStyle = fill;
    g.fill();
  }
  function stars(g, x, y, size, n, on, off) {
    for (let i = 0; i < 5; i++) star(g, x + size / 2 + i * size * 1.18, y, size / 2, i < n ? on : off);
  }
  // nötr platform simgeleri (marka adı yok)
  function glyph(g, kind, x, y, s, color, lw) {
    g.save();
    g.translate(x, y);
    g.scale(s / 24, s / 24);
    g.strokeStyle = color; g.fillStyle = color;
    g.lineWidth = lw || 2; g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath();
    switch (kind) {
      case 'pin':
        g.moveTo(12, 21.5);
        g.bezierCurveTo(12, 21.5, 4.5, 14.6, 4.5, 9.5);
        g.arc(12, 9.5, 7.5, Math.PI, 0);
        g.bezierCurveTo(19.5, 14.6, 12, 21.5, 12, 21.5);
        g.stroke();
        g.beginPath(); g.arc(12, 9.5, 2.6, 0, TAU); g.stroke();
        break;
      case 'bubble':
        g.roundRect(3.5, 4, 17, 12.5, 4.5);
        g.moveTo(8, 16.5); g.lineTo(7, 20.5); g.lineTo(12, 16.5);
        g.stroke();
        break;
      case 'bag':
        g.roundRect(4.5, 8, 15, 12.5, 2.5); g.stroke();
        g.beginPath(); g.moveTo(8.5, 10.5); g.lineTo(8.5, 7); g.arc(12, 7, 3.5, Math.PI, 0); g.lineTo(15.5, 10.5); g.stroke();
        break;
      case 'globe':
        g.arc(12, 12, 8.5, 0, TAU); g.stroke();
        g.beginPath(); g.ellipse(12, 12, 3.6, 8.5, 0, 0, TAU); g.stroke();
        g.beginPath(); g.moveTo(3.5, 12); g.lineTo(20.5, 12); g.stroke();
        break;
      case 'check':
        g.moveTo(6, 12.5); g.lineTo(10.2, 16.5); g.lineTo(18, 8); g.stroke();
        break;
      case 'spark':
        g.moveTo(12, 3); g.quadraticCurveTo(13, 11, 21, 12); g.quadraticCurveTo(13, 13, 12, 21);
        g.quadraticCurveTo(11, 13, 3, 12); g.quadraticCurveTo(11, 11, 12, 3); g.fill();
        break;
      case 'inbox':
        g.moveTo(4, 13); g.lineTo(8.5, 13); g.lineTo(10, 15.5); g.lineTo(14, 15.5); g.lineTo(15.5, 13); g.lineTo(20, 13);
        g.stroke(); g.beginPath(); g.roundRect(4, 5, 16, 14.5, 3); g.stroke();
        break;
      case 'clock':
        g.arc(12, 12, 8.5, 0, TAU); g.stroke(); g.beginPath(); g.moveTo(12, 7.5); g.lineTo(12, 12); g.lineTo(15, 14); g.stroke();
        break;
      case 'shield':
        g.moveTo(12, 3.5); g.lineTo(19.5, 6.5); g.lineTo(19.5, 11.5);
        g.bezierCurveTo(19.5, 16, 16, 19, 12, 20.5); g.bezierCurveTo(8, 19, 4.5, 16, 4.5, 11.5);
        g.lineTo(4.5, 6.5); g.closePath(); g.stroke();
        break;
      case 'done':
        g.arc(12, 12, 8.5, 0, TAU); g.stroke(); g.beginPath(); g.moveTo(8, 12.3); g.lineTo(10.8, 15); g.lineTo(16, 9.4); g.stroke();
        break;
      case 'lock':
        g.roundRect(5, 10.5, 14, 10, 2.5); g.stroke();
        g.beginPath(); g.moveTo(8.2, 10.5); g.lineTo(8.2, 7.8); g.arc(12, 7.8, 3.8, Math.PI, 0); g.lineTo(15.8, 10.5); g.stroke();
        break;
      case 'search':
        g.arc(10.5, 10.5, 6, 0, TAU); g.stroke(); g.beginPath(); g.moveTo(15, 15); g.lineTo(20, 20); g.stroke();
        break;
    }
    g.restore();
  }
  const GLYPHS = ['pin', 'bubble', 'bag', 'globe'];

  // ---------------------------------------------------------------- content
  const REV = [
    // olumlu
    { n: 'Zeynep A.', r: 5, s: 'Harika bir deneyimdi, kesinlikle tekrar geleceğiz.' },
    { n: 'Can D.', r: 5, s: 'Personel çok ilgiliydi, her şey kusursuzdu.' },
    { n: 'Elif S.', r: 5, s: 'Kahveleri şehirdeki en iyisi.' },
    { n: 'Burak T.', r: 5, s: 'Hızlı servis, sıcak karşılama. Teşekkürler!' },
    { n: 'Selin K.', r: 5, s: 'Temiz, ferah ve çok keyifli bir yer.' },
    { n: 'Emre Y.', r: 4, s: 'Fiyat performans açısından çok başarılı.' },
    { n: 'Deniz Ö.', r: 5, s: 'Ekibe her şey için teşekkürler.' },
    { n: 'Ece B.', r: 5, s: 'Tatlılar efsane, mutlaka deneyin.' },
    { n: 'Kaan M.', r: 4, s: 'Randevu saatine tam uydular.' },
    { n: 'Merve Ç.', r: 5, s: 'Çocuklarla gelmek için ideal.' },
    // olumsuz
    { n: 'Ahmet R.', r: 1, s: 'Siparişim bir saattir gelmedi.', neg: 1 },
    { n: 'Gizem E.', r: 2, s: 'Kimse telefonlara bakmıyor.', neg: 1 },
    { n: 'Okan Ş.', r: 2, s: 'Fiyatlar menüdekinden farklıydı.', neg: 1 },
    { n: 'Ceren L.', r: 1, s: 'Rezervasyonumuz olmasına rağmen masa hazır değildi.', neg: 1 },
    { n: 'Tolga N.', r: 1, s: 'Yemek soğuk geldi, büyük hayal kırıklığı.', neg: 1 },
    { n: 'Seda P.', r: 1, s: 'İade talebime hâlâ dönüş yapılmadı.', neg: 1 },
    { n: 'Hakan U.', r: 2, s: 'Garson çok ilgisizdi.', neg: 1 },
    { n: 'Pınar G.', r: 1, s: 'Uzun süre bekledik, kimse ilgilenmedi.', neg: 1 },
    // orta
    { n: 'Berk İ.', r: 3, s: 'Fena değil ama daha iyi olabilirdi.' },
    { n: 'Aslı V.', r: 3, s: 'Ortam güzel, servis biraz yavaştı.' },
    // yanıtsız mesajlar
    { n: 'Oğuz H.', r: 0, s: 'Merhaba, yarın akşam için yer var mı?', msg: 1 },
    { n: 'İrem T.', r: 0, s: 'Hâlâ bir yanıt bekliyorum.', msg: 1 },
    { n: 'Serkan B.', r: 0, s: 'Şikâyetime neden dönüş yapılmıyor?', msg: 1 },
    { n: 'Nazlı Y.', r: 0, s: 'Hafta sonu açık mısınız?', msg: 1 },
  ];
  const POS = REV.map((r, i) => i).filter((i) => !REV[i].neg && !REV[i].msg);
  const NEG = REV.map((r, i) => i).filter((i) => REV[i].neg);
  const MSG = REV.map((r, i) => i).filter((i) => REV[i].msg);
  // boru hattına giren yorum (rastgele seçimlere katılmaz)
  REV.push({ n: 'Elif K.', r: 2, s: 'Siparişimiz 40 dakika gecikti, yemekler de soğuktu.', neg: 1 });

  // ---------------------------------------------------------------- card sprites
  const CW = 440, CH = 128, CPAD = 50;
  function drawCard(g, rv, glyphKind, dark, answered) {
    g.save();
    g.shadowColor = dark ? 'rgba(8,0,24,0.6)' : 'rgba(59,17,128,0.13)';
    g.shadowBlur = 34; g.shadowOffsetY = 12;
    g.beginPath(); g.roundRect(0, 0, CW, CH, 22);
    g.fillStyle = dark ? C.dCard : C.white;
    g.fill();
    g.restore();
    g.save();
    g.beginPath(); g.roundRect(0.5, 0.5, CW - 1, CH - 1, 22);
    g.strokeStyle = dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.05)';
    g.lineWidth = 1; g.stroke();
    // simge karosu
    g.beginPath(); g.roundRect(20, 20, 44, 44, 12);
    g.fillStyle = dark ? C.dTile : '#F2F2F5'; g.fill();
    glyph(g, glyphKind, 30, 30, 24, dark ? '#E9E9EE' : C.label, 2);
    g.textBaseline = 'alphabetic';
    g.font = fnt(600, 17, FT); g.fillStyle = dark ? C.dText : C.label; g.textAlign = 'left';
    g.fillText(rv.n, 78, 42);
    g.font = fnt(500, 14, FT); g.fillStyle = dark ? '#6F6F78' : C.label3; g.textAlign = 'right';
    g.fillText('şimdi', CW - 22, 42);
    g.textAlign = 'left';
    if (rv.msg) {
      g.font = fnt(500, 14, FT); g.fillStyle = dark ? C.dText2 : C.label2;
      g.fillText('Mesaj', 78, 64);
    } else {
      stars(g, 78, 58, 15, rv.r, dark ? '#F2F2F5' : C.label, dark ? '#3A3A42' : '#D8D8DE');
    }
    if (answered) {
      const lbl = 'Yanıtlandı';
      g.font = fnt(600, 12, FT);
      const tw = g.measureText(lbl).width;
      g.beginPath(); g.roundRect(CW - 22 - tw - 20, 50, tw + 20, 22, 11);
      g.fillStyle = C.pTint; g.fill();
      g.fillStyle = C.p; g.textAlign = 'right'; g.fillText(lbl, CW - 32, 65.5); g.textAlign = 'left';
    } else if (rv.neg || rv.msg) {
      const lbl = rv.msg ? 'Yanıt bekliyor' : 'Yanıtlanmadı';
      g.font = fnt(600, 12, FT);
      const tw = g.measureText(lbl).width;
      g.beginPath(); g.roundRect(CW - 22 - tw - 20, 50, tw + 20, 22, 11);
      g.fillStyle = dark ? 'rgba(229,72,77,0.16)' : 'rgba(229,72,77,0.10)'; g.fill();
      g.fillStyle = C.red; g.textAlign = 'right'; g.fillText(lbl, CW - 32, 65.5); g.textAlign = 'left';
    }
    g.font = fnt(400, 16, FT); g.fillStyle = dark ? '#A3A3AC' : '#55555B';
    let s = rv.s;
    const maxW = CW - 78 - 22;
    if (g.measureText(s).width > maxW) {
      while (s.length > 1 && g.measureText(s + '…').width > maxW) s = s.slice(0, -1);
      s = s.trimEnd() + '…';
    }
    g.fillText(s, 78, 102);
    g.restore();
  }
  const spriteCache = new Map();
  function cardSprite(ri, gk, dark, blurred, answered = false) {
    const key = ri + '|' + gk + '|' + dark + '|' + blurred + '|' + answered;
    let sp = spriteCache.get(key);
    if (sp) return sp;
    const lw = CW + CPAD * 2, lh = CH + CPAD * 2;
    const ss = Math.max(1, S * 1.15);
    let c = makeCanvas(lw * ss, lh * ss);
    const g = c.getContext('2d');
    g.scale(ss, ss);
    g.translate(CPAD, CPAD);
    drawCard(g, REV[ri], GLYPHS[gk], dark, answered);
    if (blurred) {
      const bs = ss * 0.35;
      const b = makeCanvas(lw * bs, lh * bs);
      const bg = b.getContext('2d');
      bg.filter = `blur(${(5 * bs).toFixed(1)}px)`;
      bg.drawImage(c, 0, 0, b.width, b.height);
      c = b;
    }
    sp = { c, lw, lh };
    spriteCache.set(key, sp);
    return sp;
  }
  // kart: (x,y) merkez, s ölçek
  function drawCardAt(ri, gk, dark, x, y, s, rot, a, blurMix = 0, answered = false) {
    if (a <= 0.003 || s <= 0.01) return;
    ctx.save();
    ctx.translate(x, y);
    if (rot) ctx.rotate(rot);
    ctx.scale(s, s);
    const sp = cardSprite(ri, gk, dark, false, answered);
    if (blurMix < 0.99) {
      ctx.globalAlpha = a * (1 - blurMix);
      ctx.drawImage(sp.c, -sp.lw / 2, -sp.lh / 2, sp.lw, sp.lh);
    }
    if (blurMix > 0.01) {
      const sb = cardSprite(ri, gk, dark, true, answered);
      ctx.globalAlpha = a * blurMix;
      ctx.drawImage(sb.c, -sb.lw / 2, -sb.lh / 2, sb.lw, sb.lh);
    }
    ctx.restore();
  }
  function badge(x, y, r, n, a = 1) {
    if (a <= 0.01) return;
    ctx.save();
    ctx.globalAlpha *= a;
    const label = n > 99 ? '99+' : String(n);
    const w = Math.max(r * 2, r * 2 + (label.length - 1) * r * 0.72);
    rr(x - w / 2, y - r, w, r * 2, r);
    ctx.fillStyle = C.red; ctx.fill();
    ctx.font = fnt(700, r * 1.12, FT); ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, x, y + r * 0.04);
    ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
    ctx.restore();
  }

  // ---------------------------------------------------------------- layers (blur için)
  const layers = [];
  function layer(i) {
    if (!layers[i] || layers[i].width !== canvas.width || layers[i].height !== canvas.height) {
      layers[i] = makeCanvas(canvas.width, canvas.height);
    }
    return layers[i];
  }
  // fn'i ayrı bir katmana çiz, sonra bulanıklık/saydamlıkla birleştir
  function withLayer(i, fn, blurPx, alpha, comp) {
    if (alpha <= 0.002) return;
    if (blurPx < 0.3 && alpha >= 0.999 && !comp) { fn(); return; }
    const lc = layer(i);
    const lg = lc.getContext('2d');
    lg.setTransform(1, 0, 0, 1, 0, 0);
    lg.clearRect(0, 0, lc.width, lc.height);
    lg.setTransform(S, 0, 0, S, 0, 0);
    const prev = ctx;
    ctx = lg;
    fn();
    ctx = prev;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = alpha;
    if (comp) ctx.globalCompositeOperation = comp;
    if (blurPx >= 0.3) ctx.filter = `blur(${(blurPx * S).toFixed(1)}px)`;
    ctx.drawImage(lc, 0, 0);
    ctx.restore();
  }

  const DEEP = '#170638';
  // derin mor zemin (koyu sahneler)
  function bgDeep() {
    ctx.save(); ctx.setTransform(S, 0, 0, S, 0, 0);
    const g = ctx.createRadialGradient(CX, CY * 0.9, 0, CX, CY, W * 0.7);
    g.addColorStop(0, '#2A0B5C'); g.addColorStop(0.55, '#170638'); g.addColorStop(1, '#0C0222');
    ctx.fillStyle = g; ctx.fillRect(-10, -10, W + 20, H + 20); ctx.restore();
  }
  // lavanta-beyaz zemin, köşelerde yumuşak mor ışıltılar (referanstaki aydınlık hava)
  function bgLight() {
    ctx.save(); ctx.setTransform(S, 0, 0, S, 0, 0);
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#FFFFFF'); g.addColorStop(1, '#F5F2FC');
    ctx.fillStyle = g; ctx.fillRect(-10, -10, W + 20, H + 20);
    for (const [x, y, r, a] of [[-120, H + 80, 760, 0.10], [W + 160, -120, 700, 0.07]]) {
      const q = ctx.createRadialGradient(x, y, 0, x, y, r);
      q.addColorStop(0, `rgba(139,102,224,${a})`); q.addColorStop(1, 'rgba(139,102,224,0)');
      ctx.fillStyle = q; ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    ctx.restore();
  }
  // parlak, degrade dört köşeli yıldız (yapay zekâ işareti)
  function sparkle(x, y, size, a = 1, rot = 0) {
    if (a <= 0.003 || size <= 0.5) return;
    ctx.save(); ctx.globalAlpha *= a;
    glow(x, y, size * 2.4, 'rgba(139,102,224,A)', 0.45);
    ctx.translate(x, y); ctx.rotate(rot); ctx.scale(size / 2, size / 2);
    ctx.beginPath();
    ctx.moveTo(0, -1); ctx.quadraticCurveTo(0.12, -0.12, 1, 0); ctx.quadraticCurveTo(0.12, 0.12, 0, 1);
    ctx.quadraticCurveTo(-0.12, 0.12, -1, 0); ctx.quadraticCurveTo(-0.12, -0.12, 0, -1); ctx.closePath();
    const g = ctx.createLinearGradient(-0.8, -1, 0.8, 1);
    g.addColorStop(0, '#C9B6F5'); g.addColorStop(0.45, '#7B4FD8'); g.addColorStop(1, '#3B1180');
    ctx.fillStyle = g; ctx.fill();
    ctx.restore();
  }
  // imleç eli: işaret parmağı ucu (x, y)'de; press 0..1 tıklama
  function cursorHand(x, y, s = 1, press = 0, a = 1) {
    if (a <= 0.003) return;
    ctx.save(); ctx.globalAlpha *= a;
    if (press > 0) {
      ctx.beginPath(); ctx.arc(x, y, 14 + 26 * press, 0, TAU);
      ctx.strokeStyle = `rgba(59,17,128,${(0.45 * (1 - press)).toFixed(3)})`; ctx.lineWidth = 2.5; ctx.stroke();
    }
    const k = s * (1 - 0.12 * Math.sin(Math.min(press, 1) * Math.PI));
    ctx.translate(x, y); ctx.rotate(-0.28); ctx.scale(k * 2.1, k * 2.1); ctx.translate(-4.5, -1);
    ctx.shadowColor = 'rgba(59,17,128,0.25)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 3;
    ctx.beginPath();
    ctx.moveTo(3, 2.5); ctx.arcTo(3, 0, 6, 0, 2.6); ctx.arcTo(6, 0, 6, 9, 1.4);
    ctx.lineTo(6, 8.6); ctx.quadraticCurveTo(7.6, 7.4, 9.2, 8.8); ctx.quadraticCurveTo(10.8, 7.8, 12.3, 9.4);
    ctx.quadraticCurveTo(14, 8.6, 15.2, 10.4); ctx.lineTo(15.2, 16); ctx.quadraticCurveTo(15.2, 21.5, 10, 21.5);
    ctx.lineTo(8, 21.5); ctx.quadraticCurveTo(5, 21.5, 3.4, 18.5); ctx.lineTo(0.6, 13.4);
    ctx.quadraticCurveTo(-0.2, 11.6, 1.3, 11.2); ctx.quadraticCurveTo(2.4, 11, 3, 12.4); ctx.closePath();
    ctx.fillStyle = '#FFFFFF'; ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = C.p; ctx.lineWidth = 1.3; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(9.2, 9.6); ctx.lineTo(9.2, 13.4); ctx.moveTo(12.3, 10.2); ctx.lineTo(12.3, 13.6);
    ctx.lineWidth = 1.1; ctx.stroke();
    ctx.restore();
  }
  function fill(color) {
    ctx.save(); ctx.setTransform(S, 0, 0, S, 0, 0);
    ctx.fillStyle = color; ctx.fillRect(-10, -10, W + 20, H + 20); ctx.restore();
  }
  let grainTile = null;
  function grain(t, a) {
    if (a <= 0) return;
    if (!grainTile) {
      grainTile = makeCanvas(256, 256);
      const g = grainTile.getContext('2d');
      const id = g.createImageData(256, 256);
      const r = rng(77);
      for (let i = 0; i < id.data.length; i += 4) {
        const v = (r() * 255) | 0;
        id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 255;
      }
      g.putImageData(id, 0, 0);
    }
    const f = Math.floor(t * FPS);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = a;
    ctx.globalCompositeOperation = 'overlay';
    const pat = ctx.createPattern(grainTile, 'repeat');
    const ox = (hash(f) * 256) | 0, oy = (hash(f + 999) * 256) | 0;
    ctx.translate(-ox, -oy);
    ctx.fillStyle = pat;
    ctx.fillRect(0, 0, canvas.width + 256, canvas.height + 256);
    ctx.restore();
  }
  function vignette(a, color = '0,0,0') {
    const g = ctx.createRadialGradient(CX, CY, H * 0.35, CX, CY, W * 0.62);
    g.addColorStop(0, `rgba(${color},0)`);
    g.addColorStop(1, `rgba(${color},${a})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  function glow(x, y, r, color, a) {
    if (a <= 0.003) return;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color.replace('A', a.toFixed(3)));
    g.addColorStop(0.45, color.replace('A', (a * 0.35).toFixed(3)));
    g.addColorStop(1, color.replace('A', '0'));
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // sahne kamerası: merkez etrafında ölçek/döndürme/kayma
  function camera(s, rot = 0, dx = 0, dy = 0) {
    ctx.translate(CX + dx, CY + dy);
    if (rot) ctx.rotate(rot);
    ctx.scale(s, s);
    ctx.translate(-CX, -CY);
  }
  function punch(t, hits, amp = 0.02, k = 9) {
    let v = 0;
    for (const h of hits) if (t >= h) v += amp * Math.exp(-(t - h) * k);
    return v;
  }

  // ================================================================ SCENE 1
  // Bembeyaz ekran → tek bildirim → onlarca → kaos fırtınası (0–7)
  const S1_FREEZE = 6.9;
  let S1 = null;
  function buildS1() {
    const r = rng(2026);
    const cards = [];
    // anlatı kartları
    cards.push({ ri: 0, gk: 0, x: 0, y: 0, z: -260, t0: 0.5, rot: 0, vx: 0, vy: -2, vr: 0, hero: 1 });
    cards.push({ ri: 1, gk: 3, x: 640, y: -330, z: 260, t0: 2.25, rot: 0.02, vx: -6, vy: 4, vr: 0.004 });
    cards.push({ ri: 2, gk: 1, x: -650, y: 380, z: 180, t0: 3.95, rot: -0.025, vx: 8, vy: -3, vr: -0.004 });
    // uzakta ilk yankılar
    [[3.0, -900, -420, 1300], [3.35, 980, 420, 1500], [3.7, -1200, 60, 1700], [3.85, 1250, -40, 1400]].forEach((d, i) => {
      cards.push({ ri: POS[(i + 3) % POS.length], gk: i % 4, x: d[1], y: d[2], z: d[3], t0: d[0], rot: (r() - 0.5) * 0.08, vx: (r() - 0.5) * 30, vy: (r() - 0.5) * 20, vr: (r() - 0.5) * 0.02 });
    });
    // fırtına: zamanla sıklaşan varışlar, araya giren olumsuzlar.
    // Kartlar varış anındaki kameranın önüne yerleşir; böylece hızlanan kamera hep kartların içinden geçer.
    const N = 235;
    for (let k = 0; k < N; k++) {
      const u = k / (N - 1);
      const t0 = 4.35 + 2.5 * Math.pow(u, 0.6) + (r() - 0.5) * 0.03;
      const negP = lerp(0.2, 0.55, u);
      const roll = r();
      let ri;
      if (roll < negP) ri = NEG[(r() * NEG.length) | 0];
      else if (roll < negP + 0.14) ri = MSG[(r() * MSG.length) | 0];
      else ri = POS[(r() * POS.length) | 0];
      if (r() < 0.1) ri = 18 + ((r() * 2) | 0);
      const camZ = s1Camera(t0).z;
      let x, y, z;
      const early = t0 < 5.35;
      for (let tries = 0; tries < 30; tries++) {
        const d = early ? lerp(350, 2600, r()) : lerp(-80, 2600, Math.pow(r(), 1.1));
        z = camZ + d;
        const spread = 1 + d / 1000;
        x = (r() * 2 - 1) * 1150 * spread;
        y = (r() * 2 - 1) * 640 * spread;
        // ilk dalgada büyük yazı okunur kalsın
        const sx = x / spread, sy = y / spread;
        if (early && Math.abs(sy) < 170 && Math.abs(sx) < 700) continue;
        break;
      }
      cards.push({
        ri, gk: (r() * 4) | 0, x, y, z, t0,
        rot: (r() - 0.5) * 0.16, vx: (r() - 0.5) * 70, vy: (r() - 0.5) * 46, vr: (r() - 0.5) * 0.08,
        badge: r() < 0.32 ? 1 + ((r() * 9) | 0) : 0, badgeRate: 2 + r() * 10,
      });
    }
    S1 = { cards };
  }
  function s1Camera(tm) {
    const rush = E.inCubic(ramp(tm, 5.25, S1_FREEZE));
    return {
      x: Math.sin(tm * 0.6) * 12, y: Math.cos(tm * 0.45) * 8,
      z: 140 * E.inOutCubic(ramp(tm, 0, 5.3)) + 2100 * rush,
      F: 1000, rush,
    };
  }
  function s1CardWorld(c, tm) {
    const age = tm - c.t0;
    const acc = Math.max(0, tm - 4.6);
    const drift = age + acc * acc * 1.6;
    return { x: c.x + c.vx * drift, y: c.y + c.vy * drift, z: c.z, rot: c.rot + c.vr * drift };
  }
  function scene1(t) {
    bgLight();
    const tm = Math.min(t, S1_FREEZE);
    const cam = s1Camera(tm);
    ctx.save();
    const shk = 4 * cam.rush;
    camera(1 + punch(tm, [0.5, 2.25, 3.95], 0.012, 7), -0.045 * cam.rush, wobble(tm, 5) * shk, wobble(tm, 6) * shk);

    // görünür kartlar
    const list = [];
    for (const c of S1.cards) {
      if (tm < c.t0) continue;
      const w = s1CardWorld(c, tm);
      let wx = w.x, wy = w.y;
      if (c.hero) wy = lerp(0, -170, E.inOutCubic(ramp(tm, 0.95, 1.55)));
      const d = w.z - cam.z;
      if (d < -cam.F * 0.72) continue;
      const s = cam.F / (cam.F + d);
      list.push({ c, w, wx, wy, d, s });
    }
    list.sort((a, b) => b.d - a.d);

    const textDepth = 240 - cam.z; // yazı bu derinlikte: önündeki kartlar onu örtebilir
    let textDrawn = false;
    const drawText1 = () => { textDrawn = true; s1Text(t, tm, cam); };

    for (const it of list) {
      if (!textDrawn && it.d < textDepth) drawText1();
      drawS1Card(it, tm, cam);
    }
    if (!textDrawn) drawText1();
    ctx.restore();
  }
  function drawS1Card(it, tm, cam) {
    const { c, s } = it;
    const age = tm - c.t0;
    const pin = ramp(age, 0, 0.32);
    const pop = lerp(0.72, 1, E.outBack(pin, 2.2));
    const sx = CX + (it.wx - cam.x) * s, sy = CY + (it.wy - cam.y) * s + (1 - E.outCubic(pin)) * 24;
    const ss = s * pop;
    // derinlik: uzaktakiler beyaza karışır, yakındakiler mercek bulanıklığı
    let a = clamp(age / 0.18) * clamp((s - 0.12) / 0.28);
    let blur = clamp((0.62 - s) / 0.3) * 0.85 + clamp((s - 1.9) / 1.2);
    if (s > 2.2) a *= clamp(1 - (s - 2.2) / 1.4);
    // hızlı uçuşta iz
    if (cam.rush > 0.05) {
      const pc = s1Camera(Math.max(0, tm - 0.035));
      const d0 = c.z - pc.z;
      if (d0 > -pc.F * 0.9) {
        const s0 = pc.F / (pc.F + d0);
        const w0 = s1CardWorld(c, Math.max(c.t0, tm - 0.035));
        const x0 = CX + (w0.x - pc.x) * s0, y0 = CY + (w0.y - pc.y) * s0;
        for (let k = 3; k >= 1; k--) {
          const f = k / 4;
          drawCardAt(c.ri, c.gk, false, lerp(sx, x0, f), lerp(sy, y0, f), lerp(ss, s0 * pop, f), it.w.rot, a * 0.22, blur);
        }
      }
    }
    if (c.hero || (c.t0 < 4.0 && age < 1.2)) {
      // varış halkası
      const rp = ramp(age, 0, 1.0);
      if (rp < 1) {
        ctx.save();
        ctx.strokeStyle = `rgba(29,29,31,${(0.12 * (1 - rp)).toFixed(3)})`;
        ctx.lineWidth = 1.5;
        rr(sx - (CW / 2 + 30 * E.outCubic(rp)) * ss, sy - (CH / 2 + 30 * E.outCubic(rp)) * ss, (CW + 60 * E.outCubic(rp)) * ss, (CH + 60 * E.outCubic(rp)) * ss, 30 * ss);
        ctx.stroke();
        ctx.restore();
      }
    }
    drawCardAt(c.ri, c.gk, false, sx, sy, ss, it.w.rot, a, clamp(blur));
    if (c.badge && a > 0.05) {
      const n = c.badge + Math.floor(Math.max(0, tm - c.t0) * c.badgeRate * (1 + cam.rush * 4));
      const cr = Math.cos(it.w.rot), sr = Math.sin(it.w.rot);
      const bx = (CW / 2 - 6) * ss, by = (-CH / 2 + 4) * ss;
      badge(sx + bx * cr - by * sr, sy + bx * sr + by * cr, 15 * ss, n, a * E.outBack(ramp(age, 0.08, 0.3), 2.5));
    }
  }
  function s1Text(t, tm, cam) {
    // 1 — YENİ BİR YORUM.
    if (t >= 0.95 && t < 2.8) {
      const L = layout('YENİ BİR YORUM.', 700, 150, -0.025);
      maskRise(L, CX, 668, C.label, t - 1.0, t >= 2.22 ? t - 2.22 : undefined, { stagger: 0.1, dur: 0.7 });
    }
    // 2 — SONRA BİRİ DAHA.
    if (t >= 2.38 && t < 4.2) {
      const L = layout('SONRA BİRİ DAHA.', 700, 150, -0.025);
      const out = E.inCubic(ramp(t, 3.88, 4.04));
      ctx.save();
      ctx.globalAlpha = 1 - out;
      ctx.translate(CX, 600); ctx.scale(1 - out * 0.08, 1 - out * 0.08); ctx.translate(-CX, -600);
      slam(L, CX, 655, C.label, t - 2.4, { from: 1.55, dur: 0.55, blur: 22 });
      ctx.restore();
    }
    // 3 — VE BİRİ DAHA...  (harf harf, sonra kameraya doğru uçar)
    if (t >= 4.02) {
      const L = layout('VE BİRİ DAHA...', 700, 150, -0.025);
      const lt = t - 4.05;
      const fly = cam.rush;
      ctx.save();
      const sc = 1 + 2.6 * E.inCubic(fly);
      ctx.globalAlpha = clamp(1 - fly * 1.6);
      ctx.translate(CX, 600); ctx.scale(sc, sc); ctx.translate(-CX, -600);
      drawKinetic(L, CX, 655, C.label, (ch) => {
        const dots = ch.i >= 12;
        const d = dots ? 0.42 + (ch.i - 12) * 0.16 : ch.i * 0.032;
        const p = ramp(lt, d, d + 0.55);
        if (p <= 0) return { a: 0 };
        const e = E.outBack(p, 2.4);
        return { dy: (1 - e) * 120, rot: (1 - E.outCubic(p)) * (ch.i % 2 ? 0.35 : -0.35), a: clamp(p * 3), sx: lerp(0.6, 1, e), sy: lerp(0.6, 1, e) };
      });
      ctx.restore();
    }
  }

  // ================================================================ SCENE 2
  // Durma → siyah → tek olumsuz yorum → parçacıklar → dağınık pencereler (7–14)
  let S2 = null;
  function sampleText(lines, step, seed) {
    const c = makeCanvas(W, H);
    const g = c.getContext('2d');
    g.fillStyle = '#fff';
    g.textBaseline = 'alphabetic';
    for (const l of lines) {
      g.font = fnt(l.weight, l.size, FD);
      g.letterSpacing = (l.track * l.size) + 'px';
      const w = layout(l.text, l.weight, l.size, l.track).width;
      g.fillText(l.text, CX - w / 2, l.y);
    }
    const d = g.getImageData(0, 0, W, H).data;
    const r = rng(seed);
    const pts = [];
    for (let y = 0; y < H; y += step) {
      for (let x = 0; x < W; x += step) {
        if (d[(y * W + x) * 4 + 3] > 120) pts.push({ x: x + (r() - 0.5) * step * 0.6, y: y + (r() - 0.5) * step * 0.6 });
      }
    }
    // karıştır
    for (let i = pts.length - 1; i > 0; i--) { const j = (r() * (i + 1)) | 0; [pts[i], pts[j]] = [pts[j], pts[i]]; }
    return pts;
  }
  const S2L = {
    l1: { text: 'AMA CEVAPLANMAYAN', weight: 700, size: 116, track: -0.022, y: 712 },
    l2: { text: 'HER YORUM...', weight: 700, size: 116, track: -0.022, y: 846 },
    l3: { text: 'KAÇIRILAN BİR FIRSAT.', weight: 700, size: 124, track: -0.022, y: 618 },
  };
  function buildS2() {
    const A = sampleText([S2L.l1, S2L.l2], 4, 11);
    const B = sampleText([S2L.l3], 4, 12);
    const r = rng(404);
    const n = Math.max(A.length, B.length);
    const parts = [];
    for (let i = 0; i < n; i++) {
      const a = A[i % A.length], b = B[i % B.length];
      const ang = Math.atan2(a.y - 640, a.x - CX) + (r() - 0.5) * 1.6;
      const dist = 60 + Math.pow(r(), 1.6) * 520;
      parts.push({ a, b, dx: Math.cos(ang) * dist, dy: Math.sin(ang) * dist - 40 * r(), d0: r() * 0.12, d1: r() * 0.16, sz: 1.6 + r() * 1.6, tw: r() * TAU });
    }
    // karanlıkta süzülen yanıtsız yorumlar
    const field = [];
    for (let i = 0; i < 46; i++) {
      let x, y, z;
      for (let k = 0; k < 40; k++) {
        z = lerp(0, 1800, r());
        x = (r() * 2 - 1) * 1250 * (1 + z / 1000);
        y = (r() * 2 - 1) * 700 * (1 + z / 1000);
        const sx = x / (1 + z / 1000), sy = y / (1 + z / 1000);
        if (Math.abs(sy - 30) < 150 && Math.abs(sx) < 860) continue; // yazı bandı
        if (Math.abs(sy + 300) < 110 && Math.abs(sx) < 320) continue; // kahraman kart
        break;
      }
      const ri = r() < 0.75 ? NEG[(r() * NEG.length) | 0] : MSG[(r() * MSG.length) | 0];
      field.push({ ri, gk: (r() * 4) | 0, x, y, z, rot: (r() - 0.5) * 0.1, d: r() * 0.5, vx: (r() - 0.5) * 16, vy: (r() - 0.5) * 12, win: i % 4 });
    }
    S2 = { parts, field };
  }
  const HERO_REVIEW = { n: 'Mert A.', r: 1, s: 'Üç gündür yanıt bekliyorum. Siparişimle ilgili hiçbir açıklama yapılmadı.' };
  function drawHeroCard(x, y, s, mix, redK, t) {
    const w = 640, h = 200;
    ctx.save();
    ctx.translate(x, y); ctx.scale(s, s); ctx.translate(-w / 2, -h / 2);
    // kırmızı ışıltı
    if (redK > 0) {
      glow(w / 2, h / 2, 520, 'rgba(229,72,77,A)', 0.16 * redK);
    }
    ctx.save();
    ctx.shadowColor = `rgba(0,0,0,${lerp(0.12, 0.6, mix)})`;
    ctx.shadowBlur = 50; ctx.shadowOffsetY = 18;
    rr(0, 0, w, h, 28);
    ctx.fillStyle = mix > 0.5 ? C.dCard : C.white;
    ctx.fill();
    ctx.restore();
    if (mix > 0 && mix < 1) { rr(0, 0, w, h, 28); ctx.fillStyle = `rgba(28,11,61,${mix})`; ctx.fill(); }
    rr(0.75, 0.75, w - 1.5, h - 1.5, 28);
    ctx.strokeStyle = mix > 0.5 ? `rgba(229,72,77,${(0.10 + 0.38 * redK).toFixed(3)})` : 'rgba(0,0,0,0.06)';
    ctx.lineWidth = 1.5; ctx.stroke();
    const fg = mix > 0.5 ? C.dText : C.label, fg2 = mix > 0.5 ? '#A6A6AF' : '#55555B';
    // avatar
    ctx.beginPath(); ctx.arc(64, 64, 30, 0, TAU);
    ctx.fillStyle = mix > 0.5 ? C.dTile : '#F2F2F5'; ctx.fill();
    text('M', 64, 73, { size: 24, weight: 600, color: fg, align: 'center' });
    text(HERO_REVIEW.n, 112, 58, { size: 22, weight: 600, color: fg });
    stars(ctx, 112, 80, 17, 1, fg, mix > 0.5 ? '#3A3A42' : '#D8D8DE');
    // durum
    const lbl = 'Yanıtlanmadı · 3 gün';
    ctx.font = fnt(600, 15, FT);
    const tw = measure(lbl, 600, 15);
    rr(w - 32 - tw - 40, 42, tw + 40, 32, 16);
    ctx.fillStyle = `rgba(229,72,77,${(0.10 + 0.08 * redK).toFixed(3)})`; ctx.fill();
    const pulse = 0.55 + 0.45 * Math.cos((t - 7.6) * 3.2);
    ctx.beginPath(); ctx.arc(w - 32 - tw - 22, 58, 4.5, 0, TAU);
    ctx.fillStyle = C.red; ctx.globalAlpha *= lerp(1, pulse, redK); ctx.fill(); ctx.globalAlpha = 1;
    text(lbl, w - 46 - tw + 6, 63.5, { size: 15, weight: 600, color: C.red });
    const lines = wrap(HERO_REVIEW.s, 400, 21, w - 64 - 48);
    lines.forEach((ln, i) => text(ln, 34, 136 + i * 31, { size: 21, weight: 400, color: fg2 }));
    ctx.restore();
  }
  function heroState(t) {
    // konum/ölçek zaman çizelgesi
    let y = CY, s = 1.5;
    s = lerp(1.62, 1.78, E.outCubic(ramp(t, 7.0, 7.6)));
    const up = E.inOutCubic(ramp(t, 7.82, 8.4));
    y = lerp(CY, 345, up); s = lerp(s, 1.08, up);
    const back = E.outCubic(ramp(t, 9.35, 10.4));
    y = lerp(y, 262, back); s = lerp(s, 0.5, back);
    const a = 1 - E.inCubic(ramp(t, 10.95, 11.3));
    return { y, s, a };
  }
  function s2Zoom(t) {
    return lerp(2.3, 1.0, E.outCubic(ramp(t, 9.35, 10.45))) * lerp(1, 0.94, ramp(t, 10.45, 11.4));
  }
  function s2WindowPos(i, t) {
    const sx = i % 2 ? 1 : -1, sy = i < 2 ? -1 : 1;
    const spread = 1 + 0.42 * E.inOutCubic(ramp(t, 11.3, 14.0)) + 0.05 * E.outExpo(ramp(t, 12.25, 12.6));
    return { x: CX + sx * 520 * spread, y: CY + sy * 265 * spread, rot: sx * sy * (0.015 + 0.035 * (spread - 1)) };
  }
  function drawPlatformWindow(x, y, s, rot, gk, dark, cnt, a, cntA = 1) {
    if (a <= 0.003) return;
    const w = 440, h = 300;
    ctx.save();
    ctx.globalAlpha *= a;
    ctx.translate(x, y); ctx.rotate(rot); ctx.scale(s, s); ctx.translate(-w / 2, -h / 2);
    ctx.save();
    ctx.shadowColor = dark ? 'rgba(0,0,0,0.6)' : 'rgba(30,12,60,0.14)'; ctx.shadowBlur = 40; ctx.shadowOffsetY = 16;
    rr(0, 0, w, h, 24); ctx.fillStyle = dark ? '#1A0A38' : '#FFFFFF'; ctx.fill();
    ctx.restore();
    rr(0.5, 0.5, w - 1, h - 1, 24); ctx.strokeStyle = dark ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.06)'; ctx.lineWidth = 1; ctx.stroke();
    // başlık
    rr(20, 18, 40, 40, 11); ctx.fillStyle = dark ? C.dTile : '#F2F2F5'; ctx.fill();
    glyph(ctx, GLYPHS[gk], 28, 26, 24, dark ? '#EDEDF2' : C.label, 2);
    rr(76, 28, 120, 10, 5); ctx.fillStyle = dark ? '#2C2C33' : '#E6E6EB'; ctx.fill();
    rr(76, 45, 70, 8, 4); ctx.fillStyle = dark ? '#222228' : '#EFEFF3'; ctx.fill();
    ctx.fillStyle = dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)'; ctx.fillRect(0, 76, w, 1);
    // satırlar
    for (let i = 0; i < 4; i++) {
      const ry = 96 + i * 48;
      ctx.beginPath(); ctx.arc(38, ry + 12, 12, 0, TAU); ctx.fillStyle = dark ? '#1E1E24' : '#F0F0F4'; ctx.fill();
      stars(ctx, 62, ry + 6, 10, [1, 2, 1, 3][(i + gk) % 4], dark ? '#CFCFD6' : C.label, dark ? '#34343C' : '#DDDDE2');
      rr(62, ry + 16, [210, 170, 240, 150][(i + gk) % 4], 7, 3.5); ctx.fillStyle = dark ? '#26262D' : '#ECECF0'; ctx.fill();
      if (dark) { ctx.beginPath(); ctx.arc(w - 34, ry + 12, 5, 0, TAU); ctx.fillStyle = C.red; ctx.fill(); }
    }
    ctx.restore();
    if (cnt > 0 && cntA > 0) {
      const cr = Math.cos(rot), sr = Math.sin(rot);
      const bx = (w / 2 - 8) * s, by = (-h / 2 + 8) * s;
      badge(x + bx * cr - by * sr, y + bx * sr + by * cr, 19 * s, cnt, a * cntA);
    }
  }
  function scene2(t) {
    // beyazdan derin mora: kartın arkasından yayılan karanlık
    const k = E.inOutCubic(ramp(t, 7.02, 7.5));
    bgLight();
    if (k > 0) {
      const R = lerp(60, 1500, k);
      const g = ctx.createRadialGradient(CX, CY, R * 0.6, CX, CY, R);
      g.addColorStop(0, DEEP); g.addColorStop(1, 'rgba(23,6,56,0)');
      if (k >= 1) bgDeep(); else { ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
    }
    const hits = [7.0, 10.5, 11.5, 12.25, 13.0];
    ctx.save();
    const camS = 1 + 0.06 * E.inOutCubic(ramp(t, 11.0, 14.0)) + punch(t, hits, 0.022, 10);
    const sh = 5 * E.inCubic(ramp(t, 13.2, 14.0));
    camera(camS, 0.012 * ramp(t, 11.0, 14.0), wobble(t, 1) * sh, wobble(t, 2) * sh);

    // karanlık alan: yanıtsız yorumlar
    if (t >= 9.35 && t < 11.5) {
      const Z = s2Zoom(t);
      const items = S2.field.map((f) => ({ f, s: 1 / (1 + f.z / 1000) })).sort((a, b) => a.s - b.s);
      for (const { f, s: ds } of items) {
        const ap = ramp(t, 9.45 + f.d * 0.6, 9.85 + f.d * 0.6);
        const drift = t - 9.35;
        let x = CX + (f.x * ds + f.vx * drift) * Z, y = CY + (f.y * ds + f.vy * drift) * Z;
        let s = ds * Z, a = ap * clamp((ds - 0.3) / 0.4 + 0.35);
        // pencerelere toplanma
        const gp = E.inOutCubic(ramp(t, 10.92 + f.d * 0.2, 11.32 + f.d * 0.2));
        if (gp > 0) {
          const wp = s2WindowPos(f.win, t);
          x = lerp(x, wp.x, gp); y = lerp(y, wp.y, gp); s = lerp(s, 0.25, gp); a *= 1 - gp;
        }
        const blur = clamp((0.62 - ds) / 0.3) * 0.8;
        drawCardAt(f.ri, f.gk, true, x, y, s, f.rot, a, blur);
        if (a > 0.05 && f.ri < 18) {
          ctx.beginPath(); ctx.arc(x + (CW / 2 - 14) * s, y - (CH / 2 - 14) * s, 5 * s, 0, TAU); ctx.fillStyle = C.red; ctx.fill();
        }
      }
    }

    // kahraman kart
    const hs = heroState(t);
    if (hs.a > 0 && t < 11.4) {
      ctx.save(); ctx.globalAlpha = hs.a;
      drawHeroCard(CX, hs.y, hs.s, ramp(t, 7.08, 7.42), E.inOutCubic(ramp(t, 7.35, 7.9)), t);
      ctx.restore();
    }

    // AMA CEVAPLANMAYAN / HER YORUM...
    if (t >= 7.9 && t < 9.42) {
      const L1 = layout(S2L.l1.text, 700, S2L.l1.size, S2L.l1.track);
      const L2 = layout(S2L.l2.text, 700, S2L.l2.size, S2L.l2.track);
      maskRise(L1, CX, S2L.l1.y, C.white, t - 7.95, undefined, { stagger: 0.12, dur: 0.7 });
      maskRise(L2, CX, S2L.l2.y, C.white, t - 8.2, undefined, { stagger: 0.12, dur: 0.7 });
    }
    // parçacıklar
    if (t >= 9.38 && t < 10.75) s2Particles(t);
    // KAÇIRILAN BİR FIRSAT.
    if (t >= 10.42 && t < 11.35) {
      const L = layout(S2L.l3.text, 700, S2L.l3.size, S2L.l3.track);
      const a = ramp(t, 10.42, 10.58) * (1 - E.inCubic(ramp(t, 11.05, 11.3)));
      ctx.save();
      ctx.globalAlpha = a;
      const s = 1 + 0.03 * ramp(t, 10.5, 11.3);
      ctx.translate(CX, 580); ctx.scale(s, s); ctx.translate(-CX, -580);
      drawKinetic(L, CX, S2L.l3.y, C.white, null);
      ctx.restore();
    }

    // dağınık platform pencereleri
    if (t >= 11.0) {
      // bağlantı çizgileri — 12.25'te kopar
      const pairs = [[0, 1], [1, 3], [3, 2], [2, 0]];
      const brk = E.outExpo(ramp(t, 12.25, 12.7));
      const la = ramp(t, 11.25, 11.5) * (1 - ramp(t, 12.6, 12.8));
      if (la > 0) {
        ctx.save();
        ctx.setLineDash([6, 10]); ctx.lineDashOffset = -t * 40;
        ctx.strokeStyle = `rgba(255,255,255,${(0.22 * la).toFixed(3)})`; ctx.lineWidth = 2;
        for (const [a, b] of pairs) {
          const A = s2WindowPos(a, t), B = s2WindowPos(b, t);
          const mx = (A.x + B.x) / 2, my = (A.y + B.y) / 2;
          const gap = 0.5 * brk;
          ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(lerp(mx, A.x, gap), lerp(my, A.y, gap)); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(B.x, B.y); ctx.lineTo(lerp(mx, B.x, gap), lerp(my, B.y, gap)); ctx.stroke();
        }
        ctx.restore();
      }
      const base = [12, 27, 8, 19], rate = [5, 8, 4, 6];
      for (let i = 0; i < 4; i++) {
        const p = s2WindowPos(i, t);
        const ap = E.outBack(ramp(t, 11.02 + i * 0.07, 11.4 + i * 0.07), 1.6);
        const el = Math.max(0, t - 11.2), boost = Math.max(0, t - 12.9);
        const cnt = base[i] + Math.floor(el * rate[i] + boost * boost * rate[i] * 4);
        drawPlatformWindow(p.x, p.y, 0.86 * lerp(0.85, 1, ap), p.rot, i, true, cnt, clamp(ap * 1.4) * 0.92, ramp(t, 11.3, 11.5));
      }
      // yazının arkasında karanlık
      const da = ramp(t, 11.45, 11.55);
      if (da > 0) {
        const g = ctx.createRadialGradient(CX, CY, 0, CX, CY, 820);
        g.addColorStop(0, `rgba(0,0,0,${0.82 * da})`); g.addColorStop(0.55, `rgba(0,0,0,${0.55 * da})`); g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.save(); ctx.translate(CX, CY); ctx.scale(1, 0.42); ctx.translate(-CX, -CY);
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.restore();
      }
    }
    ctx.restore();
    // kırmızı kenar tonu (kaçırılan fırsatlar)
    const rv = 0.2 * ramp(t, 13.0, 13.3) * (0.7 + 0.3 * Math.sin(t * 9));
    if (rv > 0) vignette(rv, '120,10,20');
    vignette(0.55 * k);
    if (t >= 11.5) {
      ctx.save();
      camera(camS, 0.012 * ramp(t, 11.0, 14.0), wobble(t, 1) * sh, wobble(t, 2) * sh);
      s2Phrases(t);
      ctx.restore();
    }
    grain(t, 0.05 * k);
  }
  function s2Phrases(t) {
      const phrases = [['DAĞINIK PLATFORMLAR.', 11.5, 12.25], ['ZAMAN KAYBI.', 12.25, 13.0], ['KAÇIRILAN FIRSATLAR.', 13.0, 14.01]];
      for (const [str, a, b] of phrases) {
        if (t < a || t >= b) continue;
        const size = fitSize(str, 700, 1480, 132, -0.022);
        const L = layout(str, 700, size, -0.022);
        const lt = t - a;
        ctx.save();
        const drift = 1 + 0.025 * (lt / (b - a));
        ctx.translate(CX, CY); ctx.scale(drift, drift); ctx.translate(-CX, -CY);
        slam(L, CX, CY + size * 0.36, C.white, lt, { from: 1.14, dur: 0.24, blur: 12, dx: (str.length % 2 ? 1 : -1) * 50 });
        ctx.restore();
      }
  }
  function s2Particles(t) {
    const conv = t >= 9.92;
    const solidOut = ramp(t, 10.48, 10.72);
    ctx.save();
    ctx.fillStyle = '#fff';
    const Z0 = s2Zoom(9.35), Zt = s2Zoom(Math.min(t, 10.45));
    const zf = Zt / Z0;
    for (const p of S2.parts) {
      let x, y, a;
      const u = E.outCubic(ramp(t, 9.38 + p.d0, 9.98 + p.d0));
      // dağılma + geri çekilen kameraya göre küçülme
      const sx = CX + (p.a.x - CX) * lerp(1, zf, u) + p.dx * u;
      const sy = 600 + (p.a.y - 600) * lerp(1, zf, u) + p.dy * u;
      if (!conv) { x = sx; y = sy; a = lerp(1, 0.55, u); }
      else {
        const v = E.inOutCubic(ramp(t, 9.92 + p.d1, 10.42 + p.d1 * 0.4));
        x = lerp(sx, p.b.x, v); y = lerp(sy, p.b.y, v); a = lerp(0.55, 1, v);
      }
      a *= (1 - solidOut) * (0.75 + 0.25 * Math.sin(t * 9 + p.tw));
      if (a <= 0.02) continue;
      ctx.globalAlpha = a;
      ctx.fillRect(x - p.sz / 2, y - p.sz / 2, p.sz, p.sz);
    }
    ctx.restore();
  }

  // ================================================================ SCENE 3
  // Beyaz sessizlik → mor ışık → cümle → geometrik şekil (14–16.7)
  const S3_LIGHT = [14.35, 15.4];
  function s3LightX(t) { return lerp(-160, W + 220, E.inOutCubic(ramp(t, S3_LIGHT[0], S3_LIGHT[1]))); }
  function s3LightY(x) { return 548 + Math.sin((x / W) * Math.PI * 1.4 + 0.4) * 16; }
  function scene3(t) {
    bgLight();
    // iz
    const hx = s3LightX(t);
    const fade = 1 - ramp(t, 15.25, 15.75);
    if (t >= S3_LIGHT[0] && fade > 0) {
      const tailT = Math.max(S3_LIGHT[0], t - 0.42);
      const tx = s3LightX(tailT);
      const N = 48;
      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 0; i < N; i++) {
        const f0 = i / N, f1 = (i + 1) / N;
        const x0 = lerp(tx, hx, f0), x1 = lerp(tx, hx, f1);
        ctx.beginPath(); ctx.moveTo(x0, s3LightY(x0)); ctx.lineTo(x1, s3LightY(x1));
        ctx.strokeStyle = `rgba(59,17,128,${(Math.pow(f1, 1.6) * 0.95 * fade).toFixed(3)})`;
        ctx.lineWidth = lerp(0.4, 4.2, Math.pow(f1, 1.2));
        ctx.stroke();
      }
      // kalıcı ince çizgi
      ctx.beginPath();
      for (let x = -160; x <= Math.min(hx, W + 200); x += 12) x === -160 ? ctx.moveTo(x, s3LightY(x)) : ctx.lineTo(x, s3LightY(x));
      ctx.strokeStyle = `rgba(59,17,128,${(0.16 * fade).toFixed(3)})`; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.restore();
      // ışık başı
      if (hx < W + 200) {
        const hy = s3LightY(hx);
        glow(hx, hy, 150, 'rgba(90,45,176,A)', 0.42 * fade);
        glow(hx, hy, 34, 'rgba(139,102,224,A)', 0.9 * fade);
        ctx.beginPath(); ctx.arc(hx, hy, 4.5, 0, TAU); ctx.fillStyle = `rgba(255,255,255,${0.95 * fade})`; ctx.fill();
      }
    }
    // cümle: ışık geçtikçe beliren harfler
    const size = fitSize('YORUMLARINIZI YÖNETMEK', 700, 1560, 116, -0.022);
    const exitP = E.inOutCubic(ramp(t, 15.98, 16.32));
    if (exitP < 1) {
      ctx.save();
      ctx.globalAlpha = 1 - exitP;
      const lines = [['YORUMLARINIZI YÖNETMEK', 500, C.label], ['ZOR OLMAMALI.', 650, C.p]];
      for (const [str, y, col] of lines) {
        const L = layout(str, 700, size, -0.022);
        const x0 = CX - L.width / 2;
        drawKinetic(L, CX, y - exitP * 40, col, (ch) => {
          const cxp = x0 + ch.x + ch.w / 2;
          const p = clamp((hx - cxp + 30) / 170);
          if (p <= 0) return { a: 0 };
          const e = E.outCubic(p);
          return { a: e, dy: (1 - e) * 26 * (y < 600 ? -1 : 1) };
        });
      }
      ctx.restore();
    }
    // mor geometrik şekil
    if (t >= 16.18) s3Shape(t);
  }
  function s3Shape(t) {
    const pin = E.outBack(ramp(t, 16.18, 16.5), 2.0);
    const rot = lerp(Math.PI / 4, 0, E.inOutCubic(ramp(t, 16.35, 16.75)));
    const sz = 112 * pin;
    if (sz <= 0) return;
    ctx.save();
    ctx.translate(CX, CY); ctx.rotate(rot);
    glow(0, 0, 260, 'rgba(59,17,128,A)', 0.18 * pin);
    rr(-sz / 2, -sz / 2, sz, sz, 30 * pin);
    ctx.fillStyle = C.p; ctx.fill();
    ctx.restore();
  }

  // ================================================================ LOGO
  // Qualytiq "Q": sağ altı 45° kesik açık halka + 45° çubuk (yüklenen logodan ölçüldü).
  // Birim: halkanın dış yarıçapı = 1, merkez = halka merkezi.
  const QL = { r: 202 / 295, cut: 94 / 295, bar: [[0, -58 / 295], [353 / 295, 1], [225 / 295, 1], [0, 68 / 295]] };
  function qLogo(g, cx, cy, R, color, ringP = 1, barP = 1) {
    if (R <= 0.5) return;
    g.save();
    g.translate(cx, cy); g.scale(R, R);
    g.fillStyle = color;
    if (ringP > 0) {
      g.save();
      const L = 3;
      g.beginPath();
      g.moveTo(-L, -L); g.lineTo(L, -L); g.lineTo(L, L - QL.cut); g.lineTo(0, -QL.cut); g.lineTo(0, L); g.lineTo(-L, L); g.closePath();
      g.clip();
      const a0 = Math.PI / 2, a1 = a0 + (Math.PI * 2 + Math.PI / 3 - a0) * clamp(ringP);
      g.beginPath();
      g.arc(0, 0, 1, a0, a1, false);
      g.arc(0, 0, QL.r, a1, a0, true);
      g.closePath(); g.fill();
      g.restore();
    }
    if (barP > 0) {
      g.save();
      const vq = lerp(-0.2, 1.0, clamp(barP));
      g.beginPath(); g.rect(-0.1, -1.3, 1.5, vq + 1.3); g.clip();
      g.beginPath(); QL.bar.forEach(([u, v], i) => (i ? g.lineTo(u, v) : g.moveTo(u, v))); g.closePath(); g.fill();
      g.restore();
    }
    g.restore();
  }
  // mor kare içinde beyaz Q: Qualytiq düğümü
  function qNode(x, y, size, a = 1, ringP = 1, barP = 1, pulse = 0) {
    if (a <= 0.003 || size <= 1) return;
    ctx.save();
    ctx.globalAlpha *= a;
    glow(x, y, size * 2.2, 'rgba(59,17,128,A)', 0.16 + 0.2 * pulse);
    if (pulse > 0) {
      ctx.strokeStyle = `rgba(59,17,128,${(0.35 * (1 - pulse)).toFixed(3)})`; ctx.lineWidth = 2;
      const g = size * (0.5 + 0.35 * pulse);
      rr(x - g, y - g, g * 2, g * 2, g * 0.55); ctx.stroke();
    }
    ctx.save();
    ctx.shadowColor = 'rgba(30,8,70,0.28)'; ctx.shadowBlur = size * 0.35; ctx.shadowOffsetY = size * 0.1;
    rr(x - size / 2, y - size / 2, size, size, size * 0.27);
    const ng = ctx.createLinearGradient(x - size / 2, y - size / 2, x + size / 2, y + size / 2);
    ng.addColorStop(0, '#6A3FCB'); ng.addColorStop(0.55, '#3B1180'); ng.addColorStop(1, '#2A0A5E');
    ctx.fillStyle = ng; ctx.fill();
    ctx.restore();
    qLogo(ctx, x - size * 0.035, y, size * 0.3, '#fff', ringP, barP);
    ctx.restore();
  }

  // ================================================================ REPLY CARD
  const REPLY = 'Merhaba Elif Hanım, siparişinizdeki gecikme ve soğuk servis için içtenlikle özür dileriz. Geri bildiriminiz bizim için çok değerli. Sizi yeniden ağırlamayı umarız.';
  function replyGeom(w) {
    const rl = wrap(REPLY, 400, 16, w - 48);
    return { w, rl, fullH: 58 + rl.length * 25 + 22 + 60 };
  }
  function drawReplyCard(d, x, y, w, rl, fullH, h) {
    ctx.save();
    rr(x, y, w, h, 18); ctx.fillStyle = '#F8F5FD'; ctx.fill();
    ctx.strokeStyle = '#E4DAF6'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    ctx.save();
    const spin = d.spin || 0;
    ctx.translate(x + 33, y + 29); ctx.rotate(spin * Math.PI); ctx.translate(-(x + 33), -(y + 29));
    glyph(ctx, 'spark', x + 23, y + 19, 20, C.p);
    ctx.restore();
    text(d.sent ? 'Yanıt gönderildi' : 'Yapay zekâ yanıt önerisi', x + 52, y + 34, { size: 14.5, weight: 600, color: C.p });
    if (d.sent > 0) {
      ctx.save(); ctx.globalAlpha *= d.sent;
      glyph(ctx, 'done', x + w - 44, y + 17, 24, C.p, 2);
      ctx.restore();
    }
    const sk = d.skel || 0;
    if (sk > 0) {
      for (let i = 0; i < 3; i++) {
        const lw = [w - 70, w - 120, w * 0.5][i];
        const sh = 0.5 + 0.5 * Math.sin((d.lt || 0) * 10 - i);
        rr(x + 24, y + 62 + i * 25, lw, 12, 6);
        ctx.fillStyle = `rgba(59,17,128,${(0.06 + 0.06 * sh) * sk})`; ctx.fill();
      }
    }
    const ty = d.type ?? 1;
    if (ty > 0) {
      const total = rl.reduce((a, l) => a + l.length, 0);
      let rem = ty * total;
      rl.forEach((ln, i) => {
        if (rem <= 0) return;
        const n = Math.min(ln.length, Math.floor(rem));
        const frac = rem - Math.floor(rem);
        rem -= ln.length;
        const shown = ln.slice(0, n);
        text(shown, x + 24, y + 72 + i * 25, { size: 16, weight: 400, color: C.label });
        if (n < ln.length && frac > 0) {
          const ww = measure(shown, 400, 16);
          ctx.save(); ctx.globalAlpha *= frac;
          text(ln[n], x + 24 + ww, y + 72 + i * 25, { size: 16, weight: 400, color: C.label });
          ctx.restore();
        }
      });
    }
    const by = y + fullH - 58;
    const ba = d.btn ?? 1;
    if (ba > 0) {
      ctx.save(); ctx.globalAlpha *= ba;
      rr(x + 24, by, 104, 38, 11); ctx.strokeStyle = '#D9CFF0'; ctx.lineWidth = 1.2; ctx.stroke();
      text('Düzenle', x + 76, by + 24.5, { size: 14, weight: 600, color: C.p, align: 'center' });
      const pr = d.press || 0;
      const bw = 172;
      ctx.save();
      ctx.translate(x + 140 + bw / 2, by + 19); ctx.scale(1 - 0.06 * pr, 1 - 0.06 * pr); ctx.translate(-(x + 140 + bw / 2), -(by + 19));
      rr(x + 140, by, bw, 38, 11); ctx.fillStyle = d.sent ? '#5A2DB0' : C.p; ctx.fill();
      text(d.sent ? 'Gönderildi' : 'Onayla ve gönder', x + 140 + bw / 2, by + 24.5, { size: 14, weight: 600, color: '#fff', align: 'center' });
      ctx.restore();
      ctx.restore();
    }
    ctx.restore();
  }
  function bez3(p0, p1, p2, p3, u) {
    const a = (1 - u) ** 3, b = 3 * (1 - u) ** 2 * u, c = 3 * (1 - u) * u * u, d = u ** 3;
    return { x: a * p0.x + b * p1.x + c * p2.x + d * p3.x, y: a * p0.y + b * p1.y + c * p2.y + d * p3.y };
  }

  // ================================================================ SCENE 4
  // Şekil → Qualytiq düğümü; dağınık kaynaklar tek akışta; yanıt boru hattı (16.7–25)
  // Müzik ızgarası (120 BPM): ilk evre vuruşlarda, boru hattı 0,75 sn adımlarla
  const AB = (k) => (k <= 8 ? 14.5 + k * 0.5 : 18.5 + (k - 8) * 0.75);
  const S4N = { x: CX, y: 660, size: 150 };
  const S4_TILE = (i) => ({ x: 300, y: 492 + i * 112 });
  const S4_LIST = { x: 1560, y0: 492, dy: 112, s: 0.66 };
  const S4_FLOW = [0, 4, 19, 2, 7, 1].map((ri, k) => ({ ri, gk: k % 4, te: 17.95 + k * 0.27 }));
  const STAGES = [
    { t: 'Anlama', s: 'Şikâyet ve talepler', g: 'search' },
    { t: 'Yazım', s: '3 aday yanıt', g: 'spark' },
    { t: 'Kilitler', s: 'Söz ve vaat kontrolü', g: 'lock' },
    { t: 'Denetim', s: 'Kör denetçi', g: 'shield' },
    { t: 'Onay', s: 'Otomatik ya da sizin onayınızla', g: 'check' },
  ];
  const STAGE_X = (i) => 600 + i * 255;
  const TRACK_Y = 610;
  const ARRIVE = [21.0, 21.5, 22.0, 22.5, 23.0];
  function s4NodeState(t) {
    // S3'ün şeklinden düğüme, sonra boru hattının başına
    const p = E.inOutCubic(ramp(t, 16.7, 17.25));
    let x = lerp(CX, S4N.x, p), y = lerp(CY, S4N.y, p), size = lerp(112, S4N.size, p);
    const q = E.inOutQuint(ramp(t, AB(10), AB(10.9)));
    x = lerp(x, 300, q); y = lerp(y, TRACK_Y, q); size = lerp(size, 128, q);
    return { x, y, size };
  }
  function tokenX(t) {
    const pts = [330, ...STAGES.map((s, i) => STAGE_X(i))];
    const times = [AB(11), ...ARRIVE];
    if (t <= times[0]) return pts[0];
    for (let i = 1; i < times.length; i++) {
      if (t <= times[i]) return lerp(pts[i - 1], pts[i], E.inOutCubic(ramp(t, times[i - 1], times[i])));
    }
    return pts[pts.length - 1];
  }
  function scene4(t) {
    bgLight();
    const out1 = E.inOutCubic(ramp(t, AB(9.7), AB(10.4)));
    // ---- 1. evre: kaynaklar → düğüm → düzenli liste
    if (out1 < 1) {
      ctx.save();
      ctx.globalAlpha = 1 - out1;
      const ns = s4NodeState(Math.min(t, AB(9.7)));
      // kaynak karoları ve hatlar
      for (let i = 0; i < 4; i++) {
        const T = S4_TILE(i);
        const tx = T.x - out1 * 120;
        const lp = E.inOutCubic(ramp(t, 17.45 + i * 0.06, 17.95 + i * 0.06));
        if (lp > 0) {
          const p0 = { x: tx + 58, y: T.y }, p3 = { x: ns.x - ns.size / 2 - 6, y: ns.y };
          const p1 = { x: lerp(p0.x, p3.x, 0.55), y: p0.y }, p2 = { x: lerp(p0.x, p3.x, 0.45), y: p3.y };
          ctx.beginPath();
          for (let k = 0; k <= 40 * lp; k++) { const q = bez3(p0, p1, p2, p3, k / 40); k ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y); }
          ctx.strokeStyle = 'rgba(59,17,128,0.55)'; ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.stroke();
          if (lp >= 1) for (let k = 0; k < 2; k++) {
            const u = (t * 0.8 + k * 0.5 + i * 0.21) % 1;
            const q = bez3(p0, p1, p2, p3, u);
            glow(q.x, q.y, 22, 'rgba(59,17,128,A)', 0.5 * Math.sin(u * Math.PI));
          }
        }
        const ap = E.outBack(ramp(t, AB(5) + i * 0.08, AB(5) + 0.4 + i * 0.08), 2.2);
        if (ap > 0) {
          ctx.save();
          ctx.translate(tx, T.y); ctx.scale(ap, ap);
          ctx.save(); ctx.shadowColor = 'rgba(30,8,70,0.12)'; ctx.shadowBlur = 26; ctx.shadowOffsetY = 8;
          rr(-48, -48, 96, 96, 26); ctx.fillStyle = '#fff'; ctx.fill(); ctx.restore();
          rr(-47.5, -47.5, 95, 95, 26); ctx.strokeStyle = 'rgba(0,0,0,0.06)'; ctx.lineWidth = 1; ctx.stroke();
          glyph(ctx, GLYPHS[i], -20, -20, 40, C.label, 2);
          ctx.restore();
        }
      }
      // düğümden listeye çıkış hattı
      const op = E.inOutCubic(ramp(t, 17.85, 18.3));
      if (op > 0) {
        ctx.beginPath(); ctx.moveTo(ns.x + ns.size / 2 + 6, ns.y); ctx.lineTo(lerp(ns.x + ns.size / 2 + 6, S4_LIST.x - 170, op), ns.y);
        ctx.strokeStyle = 'rgba(59,17,128,0.35)'; ctx.lineWidth = 2; ctx.stroke();
      }
      // akan kartlar
      for (const f of S4_FLOW) {
        const T = S4_TILE(f.gk);
        const u = E.inOutCubic(ramp(t, f.te, f.te + 0.46));
        if (t >= f.te && u < 1) {
          const p0 = { x: T.x + 58, y: T.y }, p3 = { x: ns.x, y: ns.y };
          const q = bez3(p0, { x: lerp(p0.x, p3.x, 0.55), y: p0.y }, { x: lerp(p0.x, p3.x, 0.45), y: p3.y }, p3, u);
          drawCardAt(f.ri, f.gk, false, q.x, q.y, lerp(0.42, 0.14, u), 0, clamp(u * 8) * clamp((1 - u) * 5));
        }
        const v = E.outCubic(ramp(t, f.te + 0.5, f.te + 0.95));
        if (v > 0 && v < 1) {
          const x = lerp(ns.x + ns.size / 2, S4_LIST.x, v), y = lerp(ns.y, S4_LIST.y0, v);
          drawCardAt(f.ri, f.gk, false, x, y, lerp(0.14, S4_LIST.s, v), 0, clamp(v * 5));
        }
      }
      // düzenli liste (en yeni en üstte)
      const done = S4_FLOW.filter((f) => t >= f.te + 0.95);
      done.forEach((f, idx) => {
        const slot = done.length - 1 - idx;
        const age = t - (f.te + 0.95);
        const sp = spring(age, 2.2, 0.6);
        // her yeni varışta aşağı kayma
        let y = S4_LIST.y0 + slot * S4_LIST.dy;
        const newer = done[done.length - 1];
        if (newer !== f) {
          const ag = t - (newer.te + 0.95);
          y -= (1 - clamp(spring(ag, 2.2, 0.7), 0, 1.2)) * S4_LIST.dy;
        }
        const a = slot > 3 ? clamp(1 - (slot - 3)) : 1;
        drawCardAt(f.ri, f.gk, false, S4_LIST.x + out1 * 120, y, S4_LIST.s * (slot === 0 ? lerp(1.06, 1, clamp(sp)) : 1), 0, a);
        // düzenlendi işareti
        const cp = E.outBack(ramp(age, 0.1, 0.35), 2.5);
        if (cp > 0 && a > 0) {
          const bx = S4_LIST.x + out1 * 120 + (CW / 2 - 26) * S4_LIST.s, by = y - (CH / 2 - 26) * S4_LIST.s;
          ctx.save(); ctx.globalAlpha *= a;
          ctx.beginPath(); ctx.arc(bx, by, 13 * cp, 0, TAU); ctx.fillStyle = C.p; ctx.fill();
          if (cp > 0.4) glyph(ctx, 'check', bx - 8.5, by - 8.5, 17, '#fff', 3);
          ctx.restore();
        }
      });
      ctx.restore();
      // başlık
      if (t >= AB(6) - 0.05) {
        const out = t >= AB(9.6) ? t - AB(9.6) : undefined;
        maskRise(layout('TÜM YORUMLARINIZ.', 700, 104, -0.022), CX, 212, C.label, t - AB(6), out, { stagger: 0.1 });
        maskRise(layout('TEK PLATFORMDA.', 700, 104, -0.022), CX, 328, C.p, t - AB(7), out, { stagger: 0.1 });
      }
    }
    // ---- 2. evre: yanıt boru hattı
    if (t >= AB(10)) {
      // iz çizgisi
      const tp = E.inOutCubic(ramp(t, AB(10.3), AB(11.2)));
      const x0 = 330, x1 = STAGE_X(4);
      ctx.save();
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x0, TRACK_Y); ctx.lineTo(lerp(x0, x1, tp), TRACK_Y);
      ctx.strokeStyle = '#E4E4EA'; ctx.lineWidth = 4; ctx.stroke();
      const tx = tokenX(t);
      if (t >= AB(11)) {
        ctx.beginPath(); ctx.moveTo(x0, TRACK_Y); ctx.lineTo(tx, TRACK_Y);
        ctx.strokeStyle = C.p; ctx.lineWidth = 4; ctx.stroke();
      }
      ctx.restore();
      // aşamalar
      STAGES.forEach((st, i) => {
        const sx = STAGE_X(i);
        const ap = E.outBack(ramp(t, AB(10.5) + i * 0.07, AB(10.5) + 0.38 + i * 0.07), 2.2);
        if (ap <= 0) return;
        const on = E.outBack(ramp(t, ARRIVE[i], ARRIVE[i] + 0.3), 2.4);
        ctx.save();
        ctx.translate(sx, TRACK_Y); ctx.scale(ap, ap);
        const rp = ramp(t, ARRIVE[i], ARRIVE[i] + 0.6);
        if (rp > 0 && rp < 1) { ctx.beginPath(); ctx.arc(0, 0, 46 + 38 * E.outCubic(rp), 0, TAU); ctx.strokeStyle = `rgba(59,17,128,${(0.4 * (1 - rp)).toFixed(3)})`; ctx.lineWidth = 2; ctx.stroke(); }
        ctx.save(); ctx.shadowColor = 'rgba(30,8,70,0.12)'; ctx.shadowBlur = 20; ctx.shadowOffsetY = 6;
        ctx.beginPath(); ctx.arc(0, 0, 46, 0, TAU); ctx.fillStyle = '#fff'; ctx.fill(); ctx.restore();
        ctx.beginPath(); ctx.arc(0, 0, 46, 0, TAU); ctx.strokeStyle = '#E4E4EA'; ctx.lineWidth = 1.5; ctx.stroke();
        if (on > 0) { ctx.beginPath(); ctx.arc(0, 0, 46 * Math.min(on, 1.05), 0, TAU); ctx.fillStyle = C.p; ctx.fill(); }
        glyph(ctx, st.g, -18, -18, 36, on > 0.5 ? '#fff' : C.label3, 2.2);
        ctx.restore();
        ctx.save();
        ctx.globalAlpha *= clamp(ap);
        text(st.t, sx, TRACK_Y + 98, { size: 27, weight: 600, color: on > 0.5 ? C.label : C.label3, align: 'center', fam: FD });
        text(st.s, sx, TRACK_Y + 127, { size: 17, weight: 500, color: C.label2, align: 'center' });
        ctx.restore();
      });
      // yapay zekâ anı: yazım aşamasının üstünde parlak yıldız
      {
        const sp = E.outBack(ramp(t, ARRIVE[1] - 0.05, ARRIVE[1] + 0.3), 2.2), so = E.inCubic(ramp(t, ARRIVE[2] - 0.1, ARRIVE[2] + 0.15));
        sparkle(STAGE_X(1), TRACK_Y - 190 + so * 120, 84 * sp * (1 - so * 0.7), clamp(sp) * (1 - so), (1 - clamp(sp)) * 0.8);
      }
      // yazım aşamasında 3 aday
      const cA = ramp(t, ARRIVE[1], ARRIVE[1] + 0.25), cSel = ramp(t, ARRIVE[1] + 0.28, ARRIVE[1] + 0.4), cOut = ramp(t, ARRIVE[2] - 0.05, ARRIVE[2] + 0.2);
      if (cA > 0 && cOut < 1) {
        for (let k = -1; k <= 1; k++) {
          const e = E.outBack(cA, 2);
          const x = STAGE_X(1) + k * 80 * e, y = TRACK_Y - 104 + Math.abs(k) * 8;
          const chosen = k === 0;
          ctx.save();
          ctx.globalAlpha *= clamp(cA * 2) * (1 - cOut) * (chosen ? 1 : 1 - 0.7 * cSel);
          rr(x - 32, y - 18, 64, 36, 9); ctx.fillStyle = '#fff'; ctx.fill();
          ctx.strokeStyle = chosen && cSel > 0 ? C.p : '#E0E0E6'; ctx.lineWidth = chosen ? 1 + 1.5 * cSel : 1.2; ctx.stroke();
          for (let l = 0; l < 2; l++) { rr(x - 22, y - 8 + l * 11, [40, 28][l], 5, 2.5); ctx.fillStyle = chosen && cSel > 0 ? 'rgba(59,17,128,0.45)' : '#DADAE0'; ctx.fill(); }
          ctx.restore();
        }
      }
      // ilerleyen işaret
      if (t >= AB(11) && t < ARRIVE[4] + 0.4) {
        const a = 1 - ramp(t, ARRIVE[4] + 0.1, ARRIVE[4] + 0.4);
        glow(tx, TRACK_Y, 60, 'rgba(90,45,176,A)', 0.55 * a);
        ctx.beginPath(); ctx.arc(tx, TRACK_Y, 9, 0, TAU); ctx.fillStyle = `rgba(59,17,128,${a})`; ctx.fill();
        ctx.beginPath(); ctx.arc(tx, TRACK_Y, 4, 0, TAU); ctx.fillStyle = `rgba(255,255,255,${a})`; ctx.fill();
      }
      // gelen yorum: düğüme girer
      const cin = E.inOutCubic(ramp(t, AB(10.2), AB(11)));
      if (cin > 0 && cin < 1) {
        const ns = s4NodeState(t);
        const x = lerp(-260, ns.x, cin), y = lerp(TRACK_Y - 190, ns.y, E.inCubic(cin));
        drawCardAt(24, 0, false, x, y, lerp(0.8, 0.15, E.inCubic(cin)), 0, clamp((1 - cin) * 6));
      }
      // başlık
      maskRise(layout('YAPAY ZEKÂ', 700, 104, -0.022), CX, 212, C.label, t - AB(11), undefined, { stagger: 0.1 });
      maskRise(layout('DESTEKLİ YANITLAR.', 700, 104, -0.022), CX, 328, C.p, t - AB(11.6), undefined, { stagger: 0.1 });
      // yanıt kartı
      if (t >= ARRIVE[4] + 0.05) {
        const g = replyGeom(700);
        const up = E.outCubic(ramp(t, ARRIVE[4] + 0.05, ARRIVE[4] + 0.45));
        const x = lerp(STAGE_X(4), CX, up) - g.w / 2;
        const yC = lerp(TRACK_Y, 880, up);
        const sc = lerp(0.3, 1, up);
        const lt = t - ARRIVE[4];
        const d = {
          gen: 1, lt, skel: ramp(lt, 0.3, 0.38) * (1 - ramp(lt, 0.5, 0.58)),
          type: ramp(lt, 0.5, 1.1), spin: E.inOutCubic(ramp(lt, 0.2, 0.9)) * 2,
          btn: ramp(lt, 0.95, 1.1), press: Math.sin(clamp((lt - 1.12) / 0.16) * Math.PI), sent: ramp(lt, 1.22, 1.36),
        };
        ctx.save();
        ctx.globalAlpha = clamp(up * 3);
        ctx.translate(x + g.w / 2, yC); ctx.scale(sc, sc); ctx.translate(-(x + g.w / 2), -yC);
        ctx.save(); ctx.shadowColor = 'rgba(30,8,70,0.16)'; ctx.shadowBlur = 50; ctx.shadowOffsetY = 20;
        rr(x, yC - g.fullH / 2, g.w, g.fullH, 18); ctx.fillStyle = '#F8F5FD'; ctx.fill(); ctx.restore();
        drawReplyCard(d, x, yC - g.fullH / 2, g.w, g.rl, g.fullH, g.fullH);
        ctx.restore();
        const cm = E.inOutCubic(ramp(lt, 0.55, 1.05));
        if (cm > 0) {
          const bx = x + 140 + 86, by = yC + g.fullH / 2 - 39;
          cursorHand(lerp(CX + 520, bx + 6, cm), lerp(1140, by + 8, cm), 1, ramp(lt, 1.1, 1.45), clamp(cm * 3));
        }
      }
    }
    // Qualytiq düğümü (her iki evrede)
    {
      const ns = s4NodeState(t);
      const ringP = E.inOutCubic(ramp(t, AB(5) - 0.05, AB(5) + 0.45));
      const barP = E.outCubic(ramp(t, AB(5) + 0.35, AB(5) + 0.6));
      let pulse = 0;
      for (const f of S4_FLOW) { const ab = t - (f.te + 0.46); if (ab >= 0 && ab < 0.5) pulse = Math.max(pulse, 1 - ab / 0.5); }
      const ab2 = t - AB(11); if (ab2 >= 0 && ab2 < 0.5) pulse = Math.max(pulse, 1 - ab2 / 0.5);
      const rot = lerp(lerp(Math.PI / 4, 0, E.inOutCubic(ramp(16.7, 16.35, 16.75))), 0, E.inOutCubic(ramp(t, 16.7, 17.0)));
      ctx.save();
      ctx.translate(ns.x, ns.y); ctx.rotate(rot); ctx.translate(-ns.x, -ns.y);
      qNode(ns.x, ns.y, ns.size * (1 + 0.04 * pulse), 1, ringP, barP, pulse > 0 ? 1 - pulse : 0);
      ctx.restore();
    }
    // siyah iris (S5'e geçiş)
    const ir = E.inOutExpo(ramp(t, 24.6, 25.0));
    if (ir > 0) {
      const sz = lerp(0, 2600, ir);
      ctx.save(); ctx.translate(CX, CY); ctx.rotate(lerp(Math.PI / 4, 0, ir));
      rr(-sz / 2, -sz / 2, sz, sz, lerp(30, 0, ir) + sz * 0.12); ctx.fillStyle = DEEP; ctx.fill();
      ctx.restore();
    }
  }

  // ================================================================ SCENE 5
  // Kaostan kontrole: akış, birleşme, DÜZENLİ / HIZLI / KONTROL SİZDE (25–34)
  let S5 = null;
  function buildS5() {
    const r = rng(5150);
    const chaos = [];
    for (let i = 0; i < 18; i++) {
      let x, y;
      for (let k = 0; k < 30; k++) {
        x = CX + (r() * 2 - 1) * 820; y = CY + (r() * 2 - 1) * 420;
        if (Math.abs(x - CX) < 380 && Math.abs(y - CY) < 230) continue;
        break;
      }
      const ri = r() < 0.5 ? NEG[(r() * NEG.length) | 0] : r() < 0.4 ? MSG[(r() * MSG.length) | 0] : POS[(r() * POS.length) | 0];
      chaos.push({ ri, gk: (r() * 4) | 0, x, y, t0: 25.02 + Math.pow(i / 18, 0.8) * 0.95, rot: (r() - 0.5) * 0.14, s: 0.62 + r() * 0.3, tf: 26.05 + (i / 18) * 1.25 + r() * 0.08, bend: (r() - 0.5) * 500 });
    }
    // düğümlerden akan küçük kartlar
    const stream = [];
    for (let i = 0; i < 22; i++) stream.push({ node: i % 4, t0: 26.45 + i * 0.05 + r() * 0.04, ri: (r() * 24) | 0 });
    // ızgara
    const grid = [];
    const cols = 5, rows = 6, cw = 330, ch = 96, gx = 24, gy = 22;
    const gw = cols * cw + (cols - 1) * gx, gh = rows * ch + (rows - 1) * gy;
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const k = j * cols + i;
        const x = CX - gw / 2 + cw / 2 + i * (cw + gx), y = CY - gh / 2 + ch / 2 + j * (ch + gy);
        const dist = Math.hypot(x - CX, y - CY);
        grid.push({ x, y, ri: (k * 7 + 3) % 24, gk: (k * 3) % 4, d: dist / 1200 * 0.32, rot: (r() - 0.5) * 0.9, sx: (r() - 0.5) * 220, sy: (r() - 0.5) * 140, flipD: (x - CX + gw / 2) / gw * 0.55 + r() * 0.06, row: j, col: i });
      }
    }
    S5 = { chaos, stream, grid };
  }
  const NODES = [[-700, -330], [700, -330], [-700, 330], [700, 330]];
  function hubPos() { return { x: CX, y: CY }; }
  function bez(p0, p1, p2, u) {
    const a = (1 - u) * (1 - u), b = 2 * (1 - u) * u, c = u * u;
    return { x: a * p0.x + b * p1.x + c * p2.x, y: a * p0.y + b * p1.y + c * p2.y };
  }
  function drawHub(x, y, s, theme, t, a) {
    if (a <= 0.003 || s <= 0.01) return;
    const arrived = s5Arrivals(t);
    const pulse = 1 - (arrived - Math.floor(arrived));
    qNode(x, y, 210 * s, a, 1, 1, arrived > 0.5 ? 1 - pulse : 0);
  }
  function s5Arrivals(t) {
    let n = 0;
    for (const c of S5.chaos) n += clamp((t - (c.tf + 0.62)) / 0.18);
    for (const sc of S5.stream) n += clamp((t - (sc.t0 + 0.75)) / 0.18) * 0.5;
    return n;
  }
  function s5FlowWorld(t, light) {
    // light: 0 karanlık tema, 1 açık tema
    const hub = hubPos();
    const hubIn = E.outBack(ramp(t, 25.6, 26.05), 1.5);
    const gridStart = 28.0;
    const toGrid = E.inOutCubic(ramp(t, gridStart, gridStart + 0.3));
    // düğümler
    for (let i = 0; i < 4; i++) {
      const p = E.outBack(ramp(t, 25.35 + i * 0.06, 25.7 + i * 0.06), 2);
      const nx = CX + NODES[i][0], ny = CY + NODES[i][1];
      // çizgi
      const lp = E.inOutCubic(ramp(t, 25.85 + i * 0.06, 26.45 + i * 0.06));
      const la = 1 - toGrid;
      if (lp > 0 && la > 0) {
        const ctrl = { x: lerp(nx, CX, 0.5) + (i % 2 ? -1 : 1) * 60, y: lerp(ny, CY, 0.15) };
        ctx.save();
        ctx.beginPath();
        const N = 40;
        for (let k = 0; k <= N * lp; k++) {
          const q = bez({ x: nx, y: ny }, ctrl, hub, k / N);
          k ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y);
        }
        ctx.strokeStyle = light ? `rgba(59,17,128,${0.85 * la})` : `rgba(139,102,224,${0.8 * la})`;
        ctx.lineWidth = 2.4; ctx.lineCap = 'round'; ctx.stroke();
        // akan ışık darbeleri
        if (lp >= 1) {
          for (let k = 0; k < 3; k++) {
            const u = ((t * 0.9 + k / 3 + i * 0.17) % 1);
            const q = bez({ x: nx, y: ny }, ctrl, hub, u);
            glow(q.x, q.y, 26, light ? 'rgba(59,17,128,A)' : 'rgba(170,140,240,A)', 0.55 * la * Math.sin(u * Math.PI));
          }
        }
        ctx.restore();
      }
      if (p > 0) {
        ctx.save(); ctx.globalAlpha *= (1 - toGrid);
        ctx.translate(nx, ny); ctx.scale(p, p);
        ctx.save();
        ctx.shadowColor = light ? 'rgba(30,8,70,0.12)' : 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 30; ctx.shadowOffsetY = 10;
        rr(-56, -56, 112, 112, 28); ctx.fillStyle = light ? '#fff' : '#16161B'; ctx.fill();
        ctx.restore();
        rr(-55.5, -55.5, 111, 111, 28); ctx.strokeStyle = light ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.1)'; ctx.lineWidth = 1; ctx.stroke();
        glyph(ctx, GLYPHS[i], -24, -24, 48, light ? C.label : '#fff', 2);
        ctx.restore();
      }
    }
    // düğümlerden akan küçük kartlar
    for (const sc of S5.stream) {
      const u = E.inOutCubic(ramp(t, sc.t0, sc.t0 + 0.8));
      if (u <= 0 || u >= 1) continue;
      const nx = CX + NODES[sc.node][0], ny = CY + NODES[sc.node][1];
      const ctrl = { x: lerp(nx, CX, 0.5) + (sc.node % 2 ? -1 : 1) * 60, y: lerp(ny, CY, 0.15) };
      const q = bez({ x: nx, y: ny }, ctrl, hub, u);
      drawCardAt(sc.ri, sc.node, !light, q.x, q.y, lerp(0.32, 0.12, u), 0, clamp((1 - u) * 4) * clamp(u * 6));
    }
    // kaos kartları → merkeze akış
    for (const c of S5.chaos) {
      if (t < c.t0) continue;
      const age = t - c.t0;
      const pin = ramp(age, 0, 0.28);
      const u = E.inOutCubic(ramp(t, c.tf, c.tf + 0.8));
      if (u >= 1) continue;
      const shake = (1 - ramp(t, 25.9, 26.2)) * 3;
      const p0 = { x: c.x + wobble(t, c.ri) * shake, y: c.y + wobble(t, c.ri + 9) * shake };
      const ctrl = { x: lerp(c.x, CX, 0.5) + c.bend * 0.5, y: lerp(c.y, CY, 0.5) - c.bend * 0.3 };
      const q = u > 0 ? bez(p0, ctrl, hub, u) : p0;
      const s = c.s * lerp(0.75, 1, E.outBack(pin, 2.2)) * lerp(1, 0.16, E.inCubic(u));
      drawCardAt(c.ri, c.gk, !light, q.x, q.y, s, c.rot * (1 - u), clamp(age / 0.16) * clamp((1 - u) * 5));
    }
    // merkez
    if (hubIn > 0) {
      const hs = lerp(0.6, 1, hubIn) * (1 + 0.02 * Math.sin(Math.max(0, t - 26) * 6) * (1 - ramp(t, 26.5, 27)));
      if (!light) glow(hub.x, hub.y, 620, 'rgba(90,45,176,A)', 0.42 * hubIn);
      else glow(hub.x, hub.y, 620, 'rgba(59,17,128,A)', 0.10 * hubIn * (1 - toGrid));
      drawHub(hub.x, hub.y, hs * lerp(1, 0.3, toGrid), light, t, clamp(hubIn * 2) * (1 - toGrid));
    }
  }
  function gridCardState(g, t) {
    // ızgaraya oturma (28.0'dan itibaren) ve panoya dönüşme (32.0'dan itibaren)
    const p = spring(t - 28.02 - g.d, 1.9, 0.6);
    const x = lerp(CX + g.sx * 0.2, g.x, p), y = lerp(CY + g.sy * 0.2, g.y, p);
    const rot = g.rot * (1 - clamp(p, 0, 1.2));
    const s = lerp(0.2, 0.75, clamp(p, 0, 1.15));
    return { x, y, rot, s, a: clamp((t - 28.02 - g.d) / 0.12) };
  }
  function scene5(t) {
    // arka plan: siyah → (dairesel açılış) → beyaz
    const rev = E.inOutCubic(ramp(t, 27.35, 28.0));
    const R = rev * 1400;
    bgDeep();
    ctx.save();
    const sh = 3 * (1 - ramp(t, 25.6, 26.0));
    camera(1 + punch(t, [25.0, 28.0, T_HIZLI, T_KONTROL], 0.018, 9), 0, wobble(t, 3) * sh, wobble(t, 4) * sh);
    if (t < 28.05) {
      if (R < 1400) {
        ctx.save();
        if (R > 0) { ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.arc(CX, CY, R, 0, TAU, true); ctx.clip(); }
        s5FlowWorld(t, 0);
        ctx.restore();
      }
      if (R > 0) {
        ctx.save();
        ctx.beginPath(); ctx.arc(CX, CY, R, 0, TAU); ctx.clip();
        bgLight();
        s5FlowWorld(t, 1);
        ctx.restore();
      }
    } else {
      bgLight();
      s5FlowWorld(t, 1);
      s5Words(t);
    }
    ctx.restore();
    if (rev < 1) { vignette(0.5 * (1 - rev)); grain(t, 0.045 * (1 - rev)); }
  }
  // Müzik vuruşları (120 BPM): DÜZENLİ 28 · HIZLI 30 · KONTROL SİZDE 32 · marka 34
  const T_HIZLI = 30.0, T_KONTROL = 32.0, T_BRAND = 34.0;
  function s5Words(t) {
    const kont = E.inOutQuint(ramp(t, T_KONTROL, T_KONTROL + 0.7));
    const fin = E.inOutCubic(ramp(t, 33.55, T_BRAND));
    // ızgara kartları → KONTROL SİZDE'de düzenli bir yığına
    const STACK = { x: CX, y: 720 };
    const order = S5.grid.map((g, i) => i).sort((a, b) => S5.grid[a].d - S5.grid[b].d);
    const stackIdx = new Map(order.slice(0, 4).map((gi, k) => [gi, k]));
    const drawn = [];
    S5.grid.forEach((g, gi) => {
      const st = gridCardState(g, t);
      if (st.a <= 0) return;
      let { x, y, s, rot } = st;
      let a = st.a * lerp(1, 0.62, ramp(t, 28.3, 28.6));
      let z = 0;
      if (kont > 0) {
        const k = E.inOutQuint(ramp(t, T_KONTROL + g.d * 0.4, T_KONTROL + 0.6 + g.d * 0.4));
        if (stackIdx.has(gi)) {
          const si = stackIdx.get(gi);
          const tx = STACK.x, ty = STACK.y - si * 30, ts = 1.3 * Math.pow(0.93, si);
          x = lerp(x, tx, k); y = lerp(y, ty, k); s = lerp(s, ts, k); rot = lerp(rot, 0, k);
          a = lerp(a, si === 0 ? 1 : 0.9 - si * 0.15, k);
          z = 10 - si;
        } else {
          x = lerp(x, STACK.x, k); y = lerp(y, STACK.y, k); s = lerp(s, 0.4, k); a *= 1 - k;
        }
      }
      if (fin > 0) { const f = E.inCubic(fin); x = lerp(x, CX, f); y = lerp(y, CY, f); s *= 1 - f; }
      drawn.push({ g, x, y, s, rot, a, z, ri: stackIdx.has(gi) && kont > 0 ? [0, 4, 1, 7][stackIdx.get(gi)] : g.ri, sw: stackIdx.has(gi) ? kont : 0 });
    });
    drawn.sort((p, q) => p.z - q.z);
    for (const it of drawn) {
      const { g, x, y, s, rot, a } = it;
      // HIZLI: yanıtlandı işaretleri dalgası
      const fp = ramp(t, T_HIZLI + 0.02 + g.flipD, T_HIZLI + 0.22 + g.flipD);
      if (it.sw > 0 && it.sw < 1) {
        drawCardAt(g.ri, g.gk, false, x, y, s, rot, a * (1 - it.sw), 0, true);
        drawCardAt(it.ri, g.gk, false, x, y, s, rot, a * it.sw, 0, true);
      } else if (it.sw >= 1) drawCardAt(it.ri, g.gk, false, x, y, s, rot, a, 0, true);
      else {
        if (fp < 1) drawCardAt(g.ri, g.gk, false, x, y, s, rot, a * (1 - fp), 0, false);
        if (fp > 0) drawCardAt(g.ri, g.gk, false, x, y, s, rot, a * fp, 0, true);
      }
      if (fp > 0 && a > 0.05) {
        const bx = x + (CW / 2 - 30) * s, by = y - (CH / 2 - 30) * s;
        const e = E.outBack(fp, 2.6);
        ctx.save(); ctx.globalAlpha *= a;
        ctx.beginPath(); ctx.arc(bx, by, 17 * s * e, 0, TAU); ctx.fillStyle = C.p; ctx.fill();
        if (e > 0.3) glyph(ctx, 'check', bx - 11 * s, by - 11 * s, 22 * s, '#fff', 3);
        ctx.restore();
      }
    }
    // beyaz yumuşak hale (yazı okunurluğu)
    const haloA = ramp(t, 28.15, 28.45) * (1 - kont);
    if (haloA > 0) {
      ctx.save(); ctx.translate(CX, CY); ctx.scale(1, 0.5);
      glow(0, 0, 1050, 'rgba(255,255,255,A)', 0.92 * haloA);
      ctx.restore();
    }
    // HIZLI: ışık çizgileri
    if (t >= T_HIZLI - 0.05 && t < T_HIZLI + 1.1) {
      const r = rng(31);
      for (let i = 0; i < 24; i++) {
        const y = 120 + r() * 840, d = r() * 0.4, len = 500 + r() * 900, th = 2 + r() * 5;
        const p = ramp(t, T_HIZLI - 0.05 + d, T_HIZLI + 0.45 + d);
        if (p <= 0 || p >= 1) continue;
        const hx = lerp(W + 200, -len - 200, E.inOutCubic(p));
        const g = ctx.createLinearGradient(hx, 0, hx + len, 0);
        g.addColorStop(0, 'rgba(59,17,128,0.9)'); g.addColorStop(1, 'rgba(59,17,128,0)');
        ctx.fillStyle = g; rr(hx, y, len, th, th / 2); ctx.fill();
      }
    }
    // DÜZENLİ.
    if (t >= 28.0 && t < T_HIZLI + 0.05) {
      const L = layout('DÜZENLİ.', 800, 300, -0.03);
      const out = E.inCubic(ramp(t, T_HIZLI - 0.17, T_HIZLI));
      ctx.save();
      ctx.translate(CX, CY); ctx.scale(1, 1 - out * 0.85); ctx.translate(-CX, -CY);
      ctx.globalAlpha = 1 - out;
      drawKinetic(L, CX, CY + 108, C.label, (ch) => {
        const d = ch.i * 0.045;
        const p = spring(t - 28.04 - d, 2.0, 0.55);
        if (t - 28.04 - d <= 0) return { a: 0 };
        return { dy: (1 - p) * 160, a: clamp((t - 28.04 - d) / 0.1), sy: lerp(1.25, 1, clamp(p)) };
      });
      ctx.restore();
    }
    // HIZLI.
    if (t >= T_HIZLI && t < T_KONTROL + 0.05) {
      const L = layout('HIZLI.', 800, 330, -0.03);
      const p = E.outExpo(ramp(t, T_HIZLI + 0.02, T_HIZLI + 0.42));
      const out = E.inExpo(ramp(t, T_KONTROL - 0.2, T_KONTROL));
      const xoff = (1 - p) * 900 - out * 1300;
      for (let k = 4; k >= 0; k--) {
        const lag = k * (1 - p + out) * 70;
        ctx.save();
        ctx.globalAlpha = k ? 0.12 * (1 - p + out) : 1;
        drawKinetic(L, CX + xoff + lag * (out > 0 ? -1 : 1), CY + 118, C.label, null);
        ctx.restore();
      }
    }
    // KONTROL SİZDE.
    if (t >= T_KONTROL) {
      const L = layout('KONTROL ', 700, 140, -0.025);
      const L2 = layout('SİZDE.', 700, 140, -0.025);
      const total = L.width + L2.width;
      const x0 = CX - total / 2;
      ctx.save();
      ctx.globalAlpha = 1 - fin;
      ctx.translate(0, -fin * 30);
      maskRise(L, x0, 330, C.label, t - T_KONTROL - 0.05, undefined, { stagger: 0.1, align: 'left' });
      maskRise(L2, x0 + L.width, 330, C.p, t - T_KONTROL - 0.25, undefined, { stagger: 0.1, align: 'left' });
      ctx.restore();
      // yığının önündeki kartta onay çipi
      const cp = E.outBack(ramp(t, T_KONTROL + 0.55, T_KONTROL + 0.85), 2);
      const clicked = t >= T_KONTROL + 1.1;
      if (cp > 0 && fin < 1) {
        ctx.save(); ctx.globalAlpha *= (1 - fin) * clamp(cp);
        const lbl = clicked ? 'Onayınızla yayınlandı' : 'Onayla ve yayınla';
        const w = measure(lbl, 600, 17) + (clicked ? 64 : 44);
        const x = CX - w / 2, y = STACK.y + 112;
        rr(x, y, w, 44, 22);
        const bg = ctx.createLinearGradient(x, y, x + w, y + 44);
        bg.addColorStop(0, '#5A2DB0'); bg.addColorStop(1, C.p);
        ctx.fillStyle = bg; ctx.fill();
        if (clicked) glyph(ctx, 'check', x + 16, y + 10, 23, '#fff', 2.6);
        text(lbl, x + (clicked ? 46 : 22), y + 28.5, { size: 17, weight: 600, color: '#fff' });
        ctx.restore();
        const cm = E.inOutCubic(ramp(t, T_KONTROL + 0.6, T_KONTROL + 1.02));
        cursorHand(lerp(CX + 460, CX + 30, cm), lerp(1130, y + 26, cm), 1, ramp(t, T_KONTROL + 1.05, T_KONTROL + 1.4), clamp(cm * 3) * (1 - fin));
      }
    }
  }

  // ================================================================ SCENE 6
  // Marka (beyaz zemin, mor Q): ışık çizgisi → halka → çubuk → slogan → QUALYTIQ (34–42)
  function scene6(t) {
    bgLight();
    const tag = E.inOutQuint(ramp(t, 35.75, 36.3));
    const fin = E.inOutQuint(ramp(t, 37.95, 38.55));
    const R = lerp(lerp(140, 88, tag), 98, fin);
    const cy = lerp(lerp(CY, 330, tag), 405, fin);
    const cx = CX - 0.1 * R;
    glow(cx, cy, 620, 'rgba(139,102,224,A)', 0.22 * ramp(t, 34.4, 35.4));
    // ışık çizgisi: soldan halkanın alt başlangıcına
    const sy = cy + R * (1 + QL.r) / 2;
    const hp = E.outExpo(ramp(t, 34.08, 34.8));
    const head = lerp(-40, cx, hp);
    const tail = lerp(-40, cx, E.inOutCubic(ramp(t, 34.2, 34.9)));
    if (t < 35.0 && head > tail + 0.5) {
      const g = ctx.createLinearGradient(tail, 0, head, 0);
      g.addColorStop(0, 'rgba(59,17,128,0)'); g.addColorStop(1, 'rgba(59,17,128,1)');
      ctx.fillStyle = g; ctx.fillRect(tail, sy - 1.5, head - tail, 3);
      glow(head, sy, 70, 'rgba(90,45,176,A)', 0.4 * (1 - ramp(t, 34.75, 35.0)));
    }
    // logo: parlak mor degrade
    const ringP = E.inOutCubic(ramp(t, 34.72, 35.5));
    const barP = E.outCubic(ramp(t, 35.38, 35.68));
    ctx.save();
    ctx.translate(cx, cy); ctx.scale(R, R);
    const lg = ctx.createLinearGradient(-1, -1, 1.2, 1);
    lg.addColorStop(0, '#7B4FD8'); lg.addColorStop(0.5, '#3B1180'); lg.addColorStop(1, '#250857');
    ctx.restore();
    ctx.save();
    ctx.translate(cx, cy); ctx.scale(R, R);
    qLogo(ctx, 0, 0, 1, lg, ringP, barP);
    ctx.restore();
    const fl = ramp(t, 35.38, 35.68) * (1 - ramp(t, 35.68, 36.3));
    if (fl > 0) sparkle(cx + R * 1.15, cy + R * 1.0, 46 * fl, fl, 0.3);
    // slogan
    if (t >= 35.9 && t < 38.3) {
      const size = fitSize('YORUMLARINIZI YÖNETMENİN', 700, 1400, 92, -0.022);
      const out = t >= 37.85 ? t - 37.85 : undefined;
      maskRise(layout('YORUMLARINIZI YÖNETMENİN', 700, size, -0.022), CX, 612, C.label, t - 36.0, out, { stagger: 0.12, dur: 0.75 });
      maskRise(layout('DAHA AKILLI YOLU.', 700, size, -0.022), CX, 612 + size * 1.2, C.p, t - 36.5, out, { stagger: 0.12, dur: 0.75 });
    }
    // QUALYTIQ
    if (t >= 38.3) {
      const L = layout('QUALYTIQ', 700, 112, 0.08);
      const x0 = CX - L.width / 2;
      const sw = ramp(t, 39.3, 40.2);
      drawKinetic(L, CX + L.track / 2, 662, C.label, (ch) => {
        const d = ch.i * 0.045;
        const p = E.outExpo(ramp(t, 38.4 + d, 39.0 + d));
        if (p <= 0) return { a: 0 };
        let col;
        if (sw > 0 && sw < 1) {
          const bx = lerp(x0 - 300, x0 + L.width + 300, E.inOutCubic(sw));
          const k = Math.exp(-Math.pow((x0 + ch.x + ch.w / 2 - bx) / 110, 2));
          if (k > 0.02) col = mixHex(C.label, '#7B4FD8', k * 0.95);
        }
        return { dy: (1 - p) * 116, a: clamp(p * 1.5), color: col };
      }, { mask: true });
      const sp = E.outCubic(ramp(t, 38.95, 39.55));
      ctx.save();
      ctx.globalAlpha = sp;
      const Ls = layout('DAHA AKILLI YORUM YÖNETİMİ.', 500, 27, 0.26, FT);
      drawKinetic(Ls, CX + Ls.track / 2, 746 + (1 - sp) * 10, C.label2, null);
      ctx.restore();
    }
    // tek, hafif mor ışık süpürmesi
    const bs = ramp(t, 39.25, 40.35);
    if (bs > 0 && bs < 1) {
      const bx = lerp(-400, W + 400, E.inOutCubic(bs));
      const g = ctx.createLinearGradient(bx - 380, 0, bx + 380, 0);
      g.addColorStop(0, 'rgba(139,102,224,0)'); g.addColorStop(0.5, 'rgba(139,102,224,0.07)'); g.addColorStop(1, 'rgba(139,102,224,0)');
      ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.restore();
    }
  }
  function mixHex(a, b, k) {
    const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
    const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
    return 'rgb(' + pa.map((v, i) => Math.round(lerp(v, pb[i], k))).join(',') + ')';
  }

  // ================================================================ API
  function init(cv, scale) {
    canvas = cv;
    ctx = cv.getContext('2d', { alpha: false });
    S = scale || cv.width / W;
    layoutCache.clear(); wrapCache.clear(); spriteCache.clear();
    ctx.imageSmoothingQuality = 'high';
    buildS1(); buildS2(); buildS5();
  }
  function render(t) {
    t = clamp(t, 0, DURATION - 1e-6);
    ctx.setTransform(S, 0, 0, S, 0, 0);
    ctx.globalAlpha = 1; ctx.filter = 'none'; ctx.globalCompositeOperation = 'source-over';
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    if (t < 7) scene1(t);
    else if (t < 14) scene2(t);
    else if (t < 16.7) scene3(t);
    else if (t < 25) scene4(t);
    else if (t < T_BRAND) scene5(t);
    else scene6(t);
  }

  // ses tasarımı için zaman işaretleri
  function cues() {
    if (!S1) { buildS1(); buildS5(); }
    return {
      s1: S1.cards.map((c) => ({ t: c.t0, neg: !!(REV[c.ri].neg || REV[c.ri].msg), z: c.z })),
      s5chaos: S5.chaos.map((c) => ({ t: c.t0, tf: c.tf })),
      s5stream: S5.stream.map((c) => c.t0),
      s4flow: S4_FLOW.map((f) => f.te),
      s4tiles: [0, 1, 2, 3].map((i) => AB(5) + i * 0.08),
      arrive: ARRIVE.slice(),
      AB11: AB(11), AB10: AB(10), AB5: AB(5),
      hizli: T_HIZLI, kontrol: T_KONTROL, brand: T_BRAND,
    };
  }

  return { W, H, DURATION, FPS, init, render, cues };
});
