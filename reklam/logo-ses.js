#!/usr/bin/env node
/*
 * Qualytiq logo animasyonlarının ses tasarımı (tamamen sentez).
 *
 *   node logo-ses.js   →  cikti/logo-acilis.wav, cikti/logo-kapanis.wav  (48 kHz, 24 bit, stereo)
 *
 * Olay zamanları logo.js'ten okunur; her ses kendi karesine oturur. Tonlar La (A) üzerine kuruludur,
 * reklam filminin müziğiyle aynı anahtar.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const LOGO = require('./logo.js');

const SR = 48000, TAU = Math.PI * 2;
const CUE = LOGO.cues();
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, t) => a + (b - a) * t;
const sec = (s) => Math.max(1, Math.round(s * SR));
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const R = rng(5);
const noise = () => R() * 2 - 1;
class SVF {
  constructor() { this.a = 0; this.b = 0; }
  run(x, fc, q = 0.707) {
    const g = Math.tan(Math.PI * Math.min(fc, SR * 0.45) / SR), k = 1 / q;
    const a1 = 1 / (1 + g * (g + k)), a2 = g * a1, a3 = g * a2;
    const v3 = x - this.b, v1 = a1 * this.a + a2 * v3, v2 = this.b + a2 * this.a + a3 * v3;
    this.a = 2 * v1 - this.a; this.b = 2 * v2 - this.b;
    this.lp = v2; this.bp = v1; this.hp = x - k * v1 - v2;
    return this;
  }
}

// ---------------------------------------------------------------- sesler
function bell(f, dur, bright = 0.7) {
  const n = sec(dur), o = new Float32Array(n);
  const parts = [[1, 1, 1], [2.0, 0.3 * bright, 0.5], [2.76, 0.16 * bright, 0.35], [5.4, 0.06 * bright, 0.15], [0.5, 0.1, 0.8]];
  for (let i = 0; i < n; i++) { const t = i / SR; let v = 0; for (const [m, a, d] of parts) v += a * Math.sin(TAU * f * m * t) * Math.exp(-t / (d * dur * 0.45)); o[i] = v * Math.min(1, t / 0.0015) * 0.5; }
  return o;
}
function impact(size = 1, f0 = 55) {
  const n = sec(2.8), o = new Float32Array(n), f = new SVF();
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    ph += (f0 * 0.62 + f0 * 0.8 * Math.exp(-t * 6)) / SR;
    let v = Math.sin(TAU * ph) * Math.exp(-t / (0.9 * size)) * 1.1;
    v += f.run(noise(), 200 + 2600 * Math.exp(-t * 16), 0.7).lp * Math.exp(-t / 0.16) * 0.9;
    if (t < 0.004) v += noise() * (1 - t / 0.004) * 0.8;
    o[i] = Math.tanh(v * 1.3) * 0.8;
  }
  return o;
}
// metalik çınlama (uyumsuz kısmiler)
function metal(f, dur) {
  const n = sec(dur), o = new Float32Array(n), ratios = [1, 2.32, 4.25, 6.63, 9.38];
  for (let i = 0; i < n; i++) { const t = i / SR; let v = 0; ratios.forEach((r, k) => { v += Math.sin(TAU * f * r * t + k) * Math.exp(-t / (dur * 0.35 / (1 + k * 0.6))) / (1 + k); }); o[i] = v * 0.35 * Math.min(1, t / 0.001); }
  return o;
}
function sweep(dur, f0, f1, q = 1.2, shape = 'swell', curve = 1) {
  const n = sec(dur), o = new Float32Array(n), f = new SVF();
  for (let i = 0; i < n; i++) {
    const u = i / n, fc = f0 * Math.pow(f1 / f0, Math.pow(u, curve));
    const a = shape === 'rise' ? Math.pow(u, 2.2) : shape === 'fall' ? Math.pow(1 - u, 1.6) : Math.sin(Math.PI * u) ** 1.5;
    o[i] = f.run(noise(), fc, q).bp * a * Math.min(1, (n - i) / 200);
  }
  return o;
}
function reverse(dur, fc = 4000) {
  const n = sec(dur), o = new Float32Array(n), f = new SVF();
  for (let i = 0; i < n; i++) { const u = i / n; o[i] = f.run(noise(), fc * (0.3 + 0.7 * u), 0.6).lp * Math.pow(u, 3) * Math.min(1, (n - i) / 60); }
  return o;
}
function tick(f = 3000, d = 0.01) {
  const n = sec(0.05), o = new Float32Array(n);
  for (let i = 0; i < n; i++) { const t = i / SR; o[i] = (Math.sin(TAU * f * t) * 0.7 + noise() * 0.25) * Math.exp(-t / d); }
  return o;
}
function snap() {
  const n = sec(0.12), o = new Float32Array(n);
  for (let i = 0; i < n; i++) { const t = i / SR; o[i] = (Math.sin(TAU * (210 - 90 * t / 0.12) * t) * Math.exp(-t / 0.03) + noise() * Math.exp(-t / 0.002) * 0.6) * 0.8; }
  return o;
}
function glide(f0, f1, dur, att = 0.05, rel = 1.5) {
  const n = sec(dur), o = new Float32Array(n);
  let ph = 0;
  for (let i = 0; i < n; i++) { const u = i / n, t = i / SR; ph += f0 * Math.pow(f1 / f0, u) / SR; o[i] = Math.sin(TAU * ph) * Math.min(1, t / att) * Math.pow(1 - u, rel); }
  return o;
}
function pad(notes, dur, att, rel, fc) {
  const n = sec(dur), L = new Float32Array(n), Rr = new Float32Array(n), fl = new SVF(), fr = new SVF();
  const vs = [];
  notes.forEach((m) => { for (const d of [-0.08, 0.08]) vs.push({ f: mtof(m + d), p: R(), pan: d < 0 ? -0.5 : 0.5 }); });
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    let l = 0, r = 0;
    for (const v of vs) { v.p += v.f / SR; if (v.p >= 1) v.p -= 1; const x = 2 * v.p - 1; l += x * (1 - v.pan); r += x * (1 + v.pan); }
    const e = Math.min(1, t / att) * Math.min(1, Math.max(0, (dur - t) / rel));
    L[i] = fl.run(l, fc, 0.7).lp * e / vs.length; Rr[i] = fr.run(r, fc, 0.7).lp * e / vs.length;
  }
  return [L, Rr];
}

// ---------------------------------------------------------------- miks
function mixer(dur) {
  const N = sec(dur);
  const B = { L: new Float32Array(N), R: new Float32Array(N), VL: new Float32Array(N), VR: new Float32Array(N), N };
  // pan: sabit sayı ya da zamanla değişen fonksiyon (0..1 → pan)
  B.put = (t0, sig, gain = 1, pan = 0, send = 0.3) => {
    const s0 = Math.round(t0 * SR);
    for (let i = 0; i < sig.length; i++) {
      const k = s0 + i; if (k < 0) continue; if (k >= N) break;
      const p = typeof pan === 'function' ? pan(i / sig.length) : pan;
      const pl = Math.cos((p + 1) * Math.PI / 4) * gain, pr = Math.sin((p + 1) * Math.PI / 4) * gain;
      const v = sig[i];
      B.L[k] += v * pl; B.R[k] += v * pr; B.VL[k] += v * pl * send; B.VR[k] += v * pr * send;
    }
  };
  B.put2 = (t0, l, r, gain = 1, send = 0.3) => {
    const s0 = Math.round(t0 * SR);
    for (let i = 0; i < l.length; i++) { const k = s0 + i; if (k < 0 || k >= N) continue; B.L[k] += l[i] * gain; B.R[k] += r[i] * gain; B.VL[k] += l[i] * gain * send; B.VR[k] += r[i] * gain * send; }
  };
  B.shimmer = (t0, d, count, gain, f0 = 3000, f1 = 9000) => {
    for (let i = 0; i < count; i++) {
      const f = f0 + R() * (f1 - f0), n = sec(0.06 + R() * 0.12), g = new Float32Array(n);
      for (let k = 0; k < n; k++) g[k] = Math.sin(TAU * f * k / SR) * Math.sin(Math.PI * k / n) ** 2;
      B.put(t0 + R() * d, g, gain * (0.4 + 0.6 * R()), R() * 1.8 - 0.9, 0.5);
    }
  };
  return B;
}
function finish(B, file, boost = 1) {
  const N = B.N, sc = SR / 44100;
  const combT = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617], apT = [556, 441, 341, 225];
  const mk = (n) => ({ b: new Float32Array(Math.round(n * sc)), i: 0, f: 0 });
  const cl = combT.map(mk), cr = combT.map((n) => mk(n + 23)), al = apT.map(mk), ar = apT.map((n) => mk(n + 23));
  const comb = (c, x) => { const y = c.b[c.i]; c.f = y * 0.68 + c.f * 0.32; c.b[c.i] = x + c.f * 0.87; if (++c.i >= c.b.length) c.i = 0; return y; };
  const ap = (a, x) => { const bo = a.b[a.i]; const y = -x + bo; a.b[a.i] = x + bo * 0.5; if (++a.i >= a.b.length) a.i = 0; return y; };
  const hp = new SVF(), ml = new SVF(), mr = new SVF();
  const L = new Float32Array(N), Rr = new Float32Array(N);
  for (let k = 0; k < N; k++) {
    const x = hp.run((B.VL[k] + B.VR[k]) * 0.5, 220).hp * 0.03;
    let l = 0, r = 0;
    for (let c = 0; c < 8; c++) { l += comb(cl[c], x); r += comb(cr[c], x); }
    for (let a = 0; a < 4; a++) { l = ap(al[a], l); r = ap(ar[a], r); }
    L[k] = ml.run(B.L[k] + l * 0.34, 28).hp; Rr[k] = mr.run(B.R[k] + r * 0.34, 28).hp;
  }
  // son kareye doğru sessizliğe in
  const fadeN = sec(0.35);
  for (let k = N - fadeN; k < N; k++) { const g = Math.cos(((k - (N - fadeN)) / fadeN) * Math.PI / 2) ** 2; L[k] *= g; Rr[k] *= g; }
  // kazanç: tepe -1,5 dBFS'e normalize, sonra boost ile yükseltip yumuşak doyumla tepeyi koru
  let peak = 0;
  for (let k = 0; k < N; k++) peak = Math.max(peak, Math.abs(L[k]), Math.abs(Rr[k]));
  const g = (0.84 / peak) * boost;
  const soft = (v) => 0.8 * Math.tanh(v / 0.8);
  const bps = 3, data = Buffer.alloc(N * 2 * bps);
  let o = 0;
  for (let k = 0; k < N; k++) for (const v of [soft(L[k] * g), soft(Rr[k] * g)]) {
    let s = Math.round(clamp(v, -1, 1) * 8388607); if (s < 0) s += 16777216;
    data[o++] = s & 255; data[o++] = (s >> 8) & 255; data[o++] = (s >> 16) & 255;
  }
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVE', 8); h.write('fmt ', 12);
  h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(SR, 24);
  h.writeUInt32LE(SR * 2 * bps, 28); h.writeUInt16LE(2 * bps, 32); h.writeUInt16LE(24, 34);
  h.write('data', 36); h.writeUInt32LE(data.length, 40);
  fs.writeFileSync(file, Buffer.concat([h, data]));
  console.log('Hazır:', file);
}
const A_PENT = [81, 83, 85, 88, 90, 93, 95, 97];

// ================================================================ AÇILIŞ
{
  const I = CUE.acilis, B = mixer(LOGO.MODES.acilis);
  B.put(0.0, reverse(I.ignite, 3000), 0.25, 0, 0.4);
  B.put(I.ignite, bell(mtof(93), 1.6, 0.4), 0.12, 0, 0.7);
  B.shimmer(I.ignite, 0.3, 20, 0.02);
  // kuyruklu yıldız: halka boyunca dönen hava ve yükselen ton
  const rd = I.ring1 - I.ring0;
  B.put(I.ring0, sweep(rd + 0.1, 350, 4200, 1.6, 'swell', 1.2), 0.42, (u) => Math.sin(u * Math.PI * 1.65 + Math.PI) * 0.8, 0.3);
  B.put(I.ring0, glide(mtof(45), mtof(69), rd, 0.15, 0.6), 0.1, 0, 0.3);
  B.shimmer(I.ring0 + 0.2, rd, 40, 0.018);
  // kesik: kıvılcım çıtırtısı + cam çınlaması
  for (let i = 0; i < 14; i++) B.put(I.ring1 - 0.02 + R() * 0.25, tick(2500 + R() * 4000, 0.003), 0.05, 0.4 + R() * 0.4, 0.2);
  B.put(I.ring1, bell(mtof(100), 0.9, 0.6), 0.06, 0.5, 0.5);
  // ışık bıçağı
  B.put(I.bar0 - 0.02, sweep(I.hit - I.bar0 + 0.04, 9000, 1200, 1.4, 'rise', 0.6), 0.5, (u) => lerp(-0.7, 0.2, u), 0.2);
  // çarpma
  B.put(I.hit, impact(1.3, 55), 0.95, 0, 0.5);
  B.put(I.hit, metal(mtof(57), 2.4), 0.18, 0.15, 0.6);
  B.put(I.hit, sweep(1.1, 3000, 400, 0.8, 'fall'), 0.22, 0, 0.5);
  for (let i = 0; i < 22; i++) B.put(I.hit + 0.02 + R() * 0.5, tick(2000 + R() * 5000, 0.003), 0.04, R() * 1.6 - 0.8, 0.3);
  const [pl, pr] = pad([45, 57, 61, 64, 69], LOGO.MODES.acilis - I.hit, 0.6, 1.6, 1800);
  B.put2(I.hit, pl, pr, 0.22, 0.5);
  // harfler Q'dan çıkar
  B.put(I.move0, sweep(0.7, 600, 3600, 1.2, 'swell'), 0.14, (u) => lerp(-0.3, 0.7, u), 0.3);
  for (let i = 0; i < 7; i++) B.put(I.move0 + 0.12 + (6 - i) * 0.045, tick(mtof(A_PENT[6 - i]), 0.012), 0.05, 0.1 + i * 0.1, 0.3);
  // parıltı
  B.put(I.sheen0, sweep(I.sheen1 - I.sheen0, 2500, 9000, 2.0, 'swell'), 0.05, (u) => lerp(-0.7, 0.7, u), 0.5);
  B.shimmer(I.sheen0, I.sheen1 - I.sheen0, 40, 0.016, 5000, 11000);
  [[0, 81], [0.1, 88], [0.2, 93]].forEach(([d, m]) => B.put(I.sheen0 + 0.15 + d, bell(mtof(m), 2.2, 0.6), 0.06, 0, 0.7));
  finish(B, path.join(__dirname, 'cikti', 'logo-acilis.wav'), 1.5);
}

// ================================================================ KAPANIŞ
{
  const K = CUE.kapanis, B = mixer(LOGO.MODES.kapanis);
  // yörüngeler
  B.put(0, sweep(K.orbit1 + 0.2, 300, 2400, 1.4, 'swell'), 0.3, (u) => Math.sin(u * TAU * 1.5) * 0.7, 0.4);
  B.put(0.05, glide(mtof(45), mtof(57), K.orbit1 + 0.4, 0.2, 0.5), 0.1, 0, 0.3);
  // dokuz parça kilitlenir
  K.segs.forEach((t, i) => { B.put(t, snap(), 0.12, -0.6 + i * 0.15, 0.25); B.put(t, tick(mtof(A_PENT[i % A_PENT.length]), 0.015), 0.07, -0.6 + i * 0.15, 0.4); });
  // harfler yükselir
  for (let i = 0; i < 7; i++) B.put(K.letters0 + 0.1 + i * 0.06, tick(2600 + i * 180, 0.008), 0.035, -0.3 + i * 0.1, 0.2);
  // çubuk oturur → kilit
  B.put(K.bar0 - 0.02, sweep(K.lock - K.bar0 + 0.04, 1200, 8000, 1.4, 'rise', 0.6), 0.4, (u) => lerp(0.7, 0.1, u), 0.2);
  B.put(K.lock, impact(1.0, 55), 0.8, 0, 0.5);
  B.put(K.lock, metal(mtof(57), 2.0), 0.14, 0.1, 0.6);
  [[0, 81], [0.06, 85], [0.12, 88], [0.18, 93]].forEach(([d, m]) => B.put(K.lock + 0.05 + d, bell(mtof(m), 2.6, 0.6), 0.07, 0, 0.7));
  const [pl, pr] = pad([45, 57, 61, 64, 69], K.out0 - K.lock + 0.6, 0.5, 0.8, 1700);
  B.put2(K.lock, pl, pr, 0.2, 0.5);
  B.shimmer(K.tag0, 0.6, 20, 0.014);
  B.put(K.sheen0, sweep(K.sheen1 - K.sheen0, 2500, 9000, 2.0, 'swell'), 0.05, (u) => lerp(-0.7, 0.7, u), 0.5);
  B.shimmer(K.sheen0, K.sheen1 - K.sheen0, 35, 0.015, 5000, 11000);
  // çözülme
  B.put(K.out0, sweep(0.5, 2400, 500, 1.0, 'swell'), 0.06, 0, 0.4);
  for (let i = 0; i < 7; i++) B.put(K.back0 + i * 0.035 + 0.3, tick(mtof(A_PENT[6 - i]), 0.01), 0.04, 0.6 - i * 0.12, 0.3);
  B.put(K.barOut - 0.02, sweep(0.32, 1500, 9000, 1.4, 'rise', 0.6), 0.32, (u) => lerp(0.2, -0.7, u), 0.2);
  B.put(K.unwind0, reverse(K.unwind1 - K.unwind0 + 0.05, 5000), 0.3, (u) => Math.sin(u * Math.PI * 1.65) * -0.7, 0.4);
  B.put(K.unwind0, glide(mtof(69), mtof(45), K.unwind1 - K.unwind0 + 0.1, 0.1, 0.8), 0.08, 0, 0.4);
  // son ışık: tek, yumuşak çınlama
  B.put(K.unwind1, bell(mtof(93), 2.5, 0.4), 0.1, 0, 0.8);
  B.put(K.unwind1, glide(mtof(81), mtof(81), 0.9, 0.02, 2.5), 0.05, 0, 0.8);
  finish(B, path.join(__dirname, 'cikti', 'logo-kapanis.wav'), 2.4);
}
