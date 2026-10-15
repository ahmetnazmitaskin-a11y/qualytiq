#!/usr/bin/env node
/*
 * Qualytiq reklam filmi — müzik kurgusu ve ses tasarımı.
 *
 *   node ses.js   →  cikti/muzik.wav (48 kHz, 24 bit, stereo, 43,5 sn)
 *
 * Müzik: Kevin MacLeod, "Hiding Your Reality" ve "At Launch" (CC BY 4.0, bkz. muzik-kaynak/KAYNAKLAR.md).
 * Kesme noktaları parçaların vuruşlarına ve vurgularına göre ölçülmüştür; görsel olaylar
 * (kart varışları, aşamalar, kelimeler) film.js'ten okunur ve efektler o karelere oturur.
 * Efektlerin tonları her bölümdeki müziğin anahtarına göre seçilir (Mi♭ minör, Do minör, Mi majör).
 */
'use strict';
const fs = require('fs');
const path = require('path');
const FILM = require('./film.js');

const SR = 48000, DUR = FILM.DURATION, N = Math.round(SR * DUR);
const TAU = Math.PI * 2;

// ---------------------------------------------------------------- buses
const bus = () => ({ L: new Float32Array(N), R: new Float32Array(N) });
const MUS = bus();   // müzik
const DRM = bus();   // (ayrılmış)
const SFX = bus();   // efektler
const VRB = bus();   // yankı gönderimi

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
const R = rng(42);
const noise = () => R() * 2 - 1;
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, t) => a + (b - a) * t;

// mono sinyali bir veriyoluna yaz (eşit güçlü pan + yankı gönderimi)
function put(b, t0, sig, gain = 1, pan = 0, send = 0) {
  const s0 = Math.round(t0 * SR);
  const pl = Math.cos((pan + 1) * Math.PI / 4) * gain, pr = Math.sin((pan + 1) * Math.PI / 4) * gain;
  for (let i = 0; i < sig.length; i++) {
    const k = s0 + i;
    if (k < 0) continue;
    if (k >= N) break;
    const v = sig[i];
    b.L[k] += v * pl; b.R[k] += v * pr;
    if (send) { VRB.L[k] += v * pl * send; VRB.R[k] += v * pr * send; }
  }
}
// stereo sinyal
function put2(b, t0, sl, sr, gain = 1, send = 0) {
  const s0 = Math.round(t0 * SR);
  for (let i = 0; i < sl.length; i++) {
    const k = s0 + i;
    if (k < 0) continue;
    if (k >= N) break;
    b.L[k] += sl[i] * gain; b.R[k] += sr[i] * gain;
    if (send) { VRB.L[k] += sl[i] * gain * send; VRB.R[k] += sr[i] * gain * send; }
  }
}

// ---------------------------------------------------------------- DSP
class SVF { // TPT durum değişkenli süzgeç
  constructor() { this.a = 0; this.b = 0; this.lp = 0; this.bp = 0; this.hp = 0; }
  run(x, fc, q = 0.707) {
    const g = Math.tan(Math.PI * Math.min(fc, SR * 0.45) / SR), k = 1 / q;
    const a1 = 1 / (1 + g * (g + k)), a2 = g * a1, a3 = g * a2;
    const v3 = x - this.b, v1 = a1 * this.a + a2 * v3, v2 = this.b + a2 * this.a + a3 * v3;
    this.a = 2 * v1 - this.a; this.b = 2 * v2 - this.b;
    this.lp = v2; this.bp = v1; this.hp = x - k * v1 - v2;
    return this;
  }
}
function blep(t, dt) {
  if (t < dt) { t /= dt; return t + t - t * t - 1; }
  if (t > 1 - dt) { t = (t - 1) / dt; return t * t + t + t + 1; }
  return 0;
}
class Saw {
  constructor(ph = 0) { this.p = ph; }
  run(f) { const dt = f / SR; this.p += dt; if (this.p >= 1) this.p -= 1; return 2 * this.p - 1 - blep(this.p, dt); }
}
const env = (t, a, d) => (t < a ? t / a : Math.exp(-(t - a) / d));
const sec = (s) => Math.max(1, Math.round(s * SR));

// ---------------------------------------------------------------- instruments
// zil/bildirim sesi: katmanlı sinüs kısmileri
function bell(f, dur = 1.2, bright = 1) {
  const n = sec(dur), out = new Float32Array(n);
  const parts = [[1, 1, 1], [2.0, 0.32 * bright, 0.55], [2.76, 0.16 * bright, 0.38], [5.4, 0.06 * bright, 0.16], [0.5, 0.12, 0.8]];
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    let v = 0;
    for (const [m, a, d] of parts) v += a * Math.sin(TAU * f * m * t) * Math.exp(-t / (d * dur * 0.45));
    out[i] = v * Math.min(1, t / 0.0015) * 0.5;
  }
  return out;
}
// olumsuz bildirim: daha boğuk, hafif uyumsuz iki ton
function thunk(f, dur = 0.5) {
  const n = sec(dur), out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const e = Math.min(1, t / 0.002) * Math.exp(-t / 0.11);
    out[i] = e * (Math.sin(TAU * f * t) * 0.7 + Math.sin(TAU * f * 1.414 * t) * 0.35 + Math.sin(TAU * f * 0.5 * t) * 0.4) * 0.5;
  }
  return out;
}
function kick(punch = 1, dec = 0.32) {
  const n = sec(0.6), out = new Float32Array(n);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const f = 46 + 110 * Math.exp(-t * 32) * punch;
    ph += f / SR;
    let v = Math.sin(TAU * ph) * Math.exp(-t / dec);
    if (t < 0.004) v += noise() * 0.35 * (1 - t / 0.004);
    out[i] = Math.tanh(v * 1.6) * 0.8;
  }
  return out;
}
function clap() {
  const n = sec(0.45), out = new Float32Array(n), f = new SVF();
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    let e = 0;
    for (const o of [0, 0.009, 0.018]) if (t >= o) e = Math.max(e, Math.exp(-(t - o) / 0.006));
    e = Math.max(e, t > 0.02 ? Math.exp(-(t - 0.02) / 0.12) * 0.55 : 0);
    out[i] = f.run(noise(), 1400, 1.1).bp * e * 1.4;
  }
  return out;
}
function hat(open = false) {
  const n = sec(open ? 0.35 : 0.08), out = new Float32Array(n), f = new SVF();
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    out[i] = f.run(noise(), 8500, 0.8).hp * Math.exp(-t / (open ? 0.09 : 0.018)) * 0.5;
  }
  return out;
}
function sub(f, dur, att = 0.005, dec = 0.25) {
  const n = sec(dur), out = new Float32Array(n);
  for (let i = 0; i < n; i++) { const t = i / SR; out[i] = Math.sin(TAU * f * t) * env(t, att, dec) * Math.min(1, (dur - t) / 0.01); }
  return out;
}
// derin çarpma: alt dalga düşüşü + gürültü patlaması
function impact(size = 1) {
  const n = sec(2.6), out = new Float32Array(n), f = new SVF();
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const fr = 30 + 42 * Math.exp(-t * 6);
    ph += fr / SR;
    let v = Math.sin(TAU * ph) * Math.exp(-t / (0.9 * size)) * 1.1;
    v += f.run(noise(), 180 + 2200 * Math.exp(-t * 18), 0.7).lp * Math.exp(-t / 0.18) * 0.9;
    out[i] = Math.tanh(v * 1.3) * 0.8;
  }
  return out;
}
// süzgeçli gürültü süpürmesi (whoosh / riser)
function sweep(dur, f0, f1, q = 1.2, shape = 'swell', curve = 1) {
  const n = sec(dur), out = new Float32Array(n), f = new SVF();
  for (let i = 0; i < n; i++) {
    const u = i / n;
    const fc = f0 * Math.pow(f1 / f0, Math.pow(u, curve));
    let a;
    if (shape === 'rise') a = Math.pow(u, 2.2);
    else if (shape === 'fall') a = Math.pow(1 - u, 1.6);
    else a = Math.sin(Math.PI * u) ** 1.5;
    out[i] = f.run(noise(), fc, q).bp * a * Math.min(1, (n - i) / 200);
  }
  return out;
}
// ters (yükselen) nefes — bir vuruşa doğru emme
function reverse(dur, fc = 3000) {
  const n = sec(dur), out = new Float32Array(n), f = new SVF();
  for (let i = 0; i < n; i++) {
    const u = i / n;
    out[i] = f.run(noise(), fc * (0.3 + 0.7 * u), 0.6).lp * Math.pow(u, 3) * Math.min(1, (n - i) / 60);
  }
  return out;
}
function tick(f = 3200, d = 0.012) {
  const n = sec(0.05), out = new Float32Array(n);
  for (let i = 0; i < n; i++) { const t = i / SR; out[i] = (Math.sin(TAU * f * t) * 0.7 + noise() * 0.25) * Math.exp(-t / d); }
  return out;
}
function snap() {
  const n = sec(0.12), out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    out[i] = (Math.sin(TAU * (190 - 80 * t / 0.12) * t) * Math.exp(-t / 0.03) + noise() * Math.exp(-t / 0.002) * 0.6) * 0.8;
  }
  return out;
}
function glide(f0, f1, dur, att = 0.05) {
  const n = sec(dur), out = new Float32Array(n);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const u = i / n, t = i / SR;
    ph += f0 * Math.pow(f1 / f0, u) / SR;
    out[i] = Math.sin(TAU * ph) * Math.min(1, t / att) * Math.pow(1 - u, 1.5);
  }
  return out;
}
// Karplus–Strong telli vuruş
function pluck(f, dur = 0.9, bright = 0.5) {
  const n = sec(dur), out = new Float32Array(n);
  const L = Math.max(2, Math.round(SR / f));
  const buf = new Float32Array(L);
  let prev = 0;
  for (let i = 0; i < L; i++) { const x = noise(); prev = prev + bright * (x - prev); buf[i] = prev; }
  let idx = 0;
  for (let i = 0; i < n; i++) {
    const a = buf[idx], b = buf[(idx + 1) % L];
    const v = (a + b) * 0.5 * 0.996;
    buf[idx] = v; idx = (idx + 1) % L;
    out[i] = a * Math.min(1, (n - i) / 400);
  }
  return out;
}
// pad: notalar, her biri 3 hafif kaydırılmış testere → alçak geçiren
function pad(notes, dur, o = {}) {
  const n = sec(dur), L = new Float32Array(n), Rr = new Float32Array(n);
  const att = o.att ?? 1.0, rel = o.rel ?? 1.2, fc0 = o.fc ?? 1400, fc1 = o.fc1 ?? fc0;
  const voices = [];
  notes.forEach((m, k) => {
    for (const d of [-0.11, 0, 0.12]) voices.push({ s: new Saw(R()), f: mtof(m + d), pan: d === 0 ? 0 : d < 0 ? -0.6 : 0.6, k });
  });
  const fl = new SVF(), fr = new SVF();
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    let l = 0, r = 0;
    for (const v of voices) {
      const x = v.s.run(v.f * (1 + 0.0012 * Math.sin(TAU * 0.3 * t + v.k)));
      l += x * (1 - v.pan) * 0.5; r += x * (1 + v.pan) * 0.5;
    }
    const e = Math.min(1, t / att) * Math.min(1, Math.max(0, (dur - t) / rel));
    const fc = lerp(fc0, fc1, t / dur) * (1 + 0.15 * Math.sin(TAU * 0.13 * t));
    L[i] = fl.run(l, fc, 0.8).lp * e / voices.length * 2.2;
    Rr[i] = fr.run(r, fc, 0.8).lp * e / voices.length * 2.2;
  }
  return [L, Rr];
}
function bassNote(m, dur, fc = 700, drive = 1) {
  const n = sec(dur), out = new Float32Array(n), s = new Saw(), f = new SVF();
  const fr = mtof(m);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const e = Math.min(1, t / 0.004) * Math.min(1, (dur - t) / 0.02);
    const x = s.run(fr) * 0.6 + Math.sin(TAU * fr * t) * 0.8;
    out[i] = Math.tanh(f.run(x, fc * (0.5 + Math.exp(-t / 0.08)), 0.9).lp * drive * 1.4) * e * 0.7;
  }
  return out;
}
// parıltı: kısa yüksek sinüs taneleri
function shimmer(b, t0, dur, count, gain, f0 = 2000, f1 = 7000, send = 0.4) {
  for (let i = 0; i < count; i++) {
    const t = t0 + R() * dur;
    const f = f0 + R() * (f1 - f0);
    const n = sec(0.06 + R() * 0.12), g = new Float32Array(n);
    for (let k = 0; k < n; k++) { const u = k / n; g[k] = Math.sin(TAU * f * k / SR) * Math.sin(Math.PI * u) ** 2; }
    put(b, t, g, gain * (0.4 + 0.6 * R()), R() * 1.8 - 0.9, send);
  }
}

// ---------------------------------------------------------------- score
const cues = FILM.cues();
const AB = (k) => 14.35 + k * 0.5921;

// ===== Müzik kurgusu (Kevin MacLeod, CC BY 4.0 — bkz. muzik-kaynak/KAYNAKLAR.md)
// Kaynak parçayı 48 kHz stereo Float32'ye çöz.
function decode(file) {
  const { execFileSync } = require('child_process');
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-ac', '2', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 30 });
  const f = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4);
  const n = f.length / 2, L = new Float32Array(n), Rr = new Float32Array(n);
  for (let i = 0; i < n; i++) { L[i] = f[2 * i]; Rr[i] = f[2 * i + 1]; }
  return { L, R: Rr, dur: n / SR };
}
const SRC = path.join(__dirname, 'muzik-kaynak');
const HYR = decode(path.join(SRC, 'Hiding Your Reality.mp3'));
const ATL = decode(path.join(SRC, 'At Launch.mp3'));
// film [t0, t1) aralığına kaynak[t + off] yerleştir; kazanç zarfı gainFn(t)
function place(trk, t0, t1, off, gainFn = () => 1, fadeIn = 0.006, fadeOut = 0.006) {
  const a = Math.round(t0 * SR), b = Math.min(N, Math.round(t1 * SR));
  const fi = sec(fadeIn), fo = sec(fadeOut);
  for (let k = a; k < b; k++) {
    const t = k / SR, j = Math.round((t + off) * SR);
    if (j < 0 || j >= trk.L.length) continue;
    let g = gainFn(t);
    if (k - a < fi) g *= (k - a) / fi;
    if (b - k < fo) g *= (b - k) / fo;
    MUS.L[k] += trk.L[j] * g; MUS.R[k] += trk.R[j] * g;
  }
}
const smooth = (u) => u * u * (3 - 2 * u);
// 1) "Hiding Your Reality": kaosa tırmanan giriş; çözülmeden hemen önce kesilir (6,9)
place(HYR, 0, 6.9, 15.96, (t) => 0.15 + 0.85 * smooth(clamp(t / 3.4)), 0.3, 0.004);
// 2) aynı parçanın büyük girişi "KAÇIRILAN BİR FIRSAT." ile (71,76 sn → 10,5)
place(HYR, 10.44, 14.0, 61.26, () => 0.8, 0.008, 0.004);
// 3) "At Launch": ışıkla başlayan yükseliş (34,99 sn → 14,35)
place(ATL, 14.345, 25.05, 20.64, () => 1.6, 0.008, 0.1);
// 4) "At Launch" son 16 saniyesi: dönüşüm + marka; parçanın gerçek finali (181,75 sn → 40,8)
place(ATL, 24.95, DUR, 140.95, () => 1, 0.1, 0.02);

// ===== Ses tasarımı (müziğin altında, ona uyumlu tonlarda)
const EB_MIN = [75, 78, 80, 82, 85, 87];      // Mi♭ minör pentatonik
const C_MIN = [72, 75, 77, 79, 82, 84];       // Do minör pentatonik
const E_MAJ = [76, 78, 80, 83, 85, 88, 90, 92]; // Mi majör pentatonik

// Sahne 1 — bildirimler
(function scene1() {
  let last = -1, k = 0;
  const sorted = cues.s1.slice().sort((a, b) => a.t - b.t);
  for (const c of sorted) {
    if (c.t - last < 0.02) continue;
    last = c.t;
    const dens = c.t < 4.3 ? 1 : lerp(0.5, 0.18, clamp((c.t - 4.3) / 2.6));
    const dist = clamp(c.z / 3000);
    const pan = (R() * 2 - 1) * (c.t < 4 ? 0.25 : 0.8);
    if (k < 3) put(SFX, c.t, bell(mtof([82, 85, 87][k]), 1.8, 0.9), 0.3, [0, 0.3, -0.3][k], 0.35);
    else if (c.neg) put(SFX, c.t, thunk(mtof(63 + [0, 3, 7][(R() * 3) | 0])), 0.24 * dens * (1 - 0.5 * dist), pan, 0.2);
    else put(SFX, c.t, bell(mtof(EB_MIN[(R() * EB_MIN.length) | 0] + (R() < 0.3 ? 12 : 0)), 0.8, 0.7), 0.15 * dens * (1 - 0.5 * dist), pan, 0.3);
    k++;
  }
  put(SFX, 0.98, sweep(0.6, 400, 3000, 1.4, 'swell'), 0.1, 0, 0.3);
  put(SFX, 2.4, impact(0.45), 0.2, 0, 0.25);
  put(SFX, 2.25, reverse(0.16, 4000), 0.16, 0, 0.1);
  put(SFX, 4.02, sweep(0.5, 800, 5000, 1.2, 'swell'), 0.08, 0, 0.3);
  for (let i = 0; i < 12; i++) put(SFX, 4.05 + i * 0.032, tick(1800 + i * 90, 0.008), 0.035, (i / 12) * 1.2 - 0.6, 0.1);
  put(SFX, 5.2, sweep(1.7, 300, 9000, 1.5, 'rise', 1.2), 0.18, 0, 0.2);
})();

// Sahne 2 — ani durma, karanlık ara, büyük giriş, dağınık platformlar
(function scene2() {
  put(SFX, 7.0, impact(1.4), 0.9, 0, 0.55);
  put(MUS, 7.0, sub(39, 2.4, 0.005, 1.2), 0.45, 0, 0);
  // Mi♭ minör karanlık uğultu (müzik yokken)
  const [dl, dr] = pad([39, 46, 51, 54], 3.6, { att: 0.5, rel: 0.4, fc: 240, fc1: 900 });
  put2(MUS, 7.0, dl, dr, 0.36, 0.3);
  for (const t of [7.6, 8.7, 9.25]) { put(MUS, t, sub(49, 0.35, 0.003, 0.09), 0.32); put(MUS, t + 0.16, sub(45, 0.35, 0.003, 0.08), 0.22); }
  put(SFX, 7.93, sweep(0.7, 300, 2400, 1.2, 'swell'), 0.1, -0.2, 0.4);
  put(SFX, 8.18, sweep(0.7, 300, 2400, 1.2, 'swell'), 0.1, 0.2, 0.4);
  put(MUS, 7.9, bell(mtof(75), 2.6, 0.4), 0.07, 0, 0.6);
  shimmer(SFX, 9.36, 0.6, 140, 0.045, 2500, 9000, 0.5);
  put(SFX, 9.34, sweep(0.9, 6000, 900, 0.9, 'fall'), 0.18, 0, 0.5);
  put(SFX, 9.95, reverse(0.55, 5000), 0.4, 0, 0.3);
  shimmer(SFX, 9.95, 0.5, 90, 0.03, 3000, 8000, 0.3);
  put(SFX, 10.5, impact(0.9), 0.5, 0, 0.4);
  put(SFX, 11.02, sweep(0.5, 500, 4000, 1.1, 'swell'), 0.12, 0, 0.3);
  for (let i = 0; i < 4; i++) put(SFX, 11.06 + i * 0.07, snap(), 0.12, [-0.6, 0.6, -0.5, 0.5][i], 0.2);
  for (const t of [11.62, 12.46, 13.3]) {
    put(SFX, t, impact(0.5), 0.38, 0, 0.3);
    put(SFX, t, sweep(0.25, 6000, 1500, 1.0, 'fall'), 0.18, (t * 3) % 2 > 1 ? 0.4 : -0.4, 0.2);
  }
  put(SFX, 12.46, tick(5200, 0.02), 0.18, -0.5, 0.4); put(SFX, 12.48, tick(4700, 0.02), 0.18, 0.5, 0.4);
  put(SFX, 13.1, sweep(0.9, 400, 11000, 1.6, 'rise', 1.3), 0.28, 0, 0.15);
})();

// Sahne 3 — sessizlik, ışık
(function scene3() {
  const n = sec(1.3), wl = new Float32Array(n), wr = new Float32Array(n), f = new SVF();
  for (let i = 0; i < n; i++) {
    const u = i / n, x = f.run(noise(), 900 * Math.pow(7, Math.sin(Math.PI * u * 0.9)), 1.6).bp * Math.sin(Math.PI * u) ** 1.4;
    const p = u * 2 - 1;
    wl[i] = x * Math.cos((p + 1) * Math.PI / 4); wr[i] = x * Math.sin((p + 1) * Math.PI / 4);
  }
  put2(SFX, 14.3, wl, wr, 0.12, 0.6);
  shimmer(SFX, 14.4, 1.0, 40, 0.02, 3500, 9000, 0.6);
  put(SFX, 16.18, tick(2600, 0.02), 0.08, 0, 0.3);
  put(SFX, 16.75, reverse(0.5, 6000), 0.22, 0, 0.3);
})();

// Sahne 4 — kaynaklar birleşir, boru hattı
(function scene4() {
  for (const t of cues.s4tiles) put(SFX, t, tick(2400, 0.012), 0.08, -0.6, 0.2);
  put(SFX, cues.AB5 + 0.35, snap(), 0.12, 0, 0.3);                 // logo çubuğu
  for (const te of cues.s4flow) {
    put(SFX, te, sweep(0.5, 500, 2600, 1.3, 'swell'), 0.035, -0.5, 0.2);
    put(SFX, te + 0.46, tick(1600, 0.02), 0.08, 0, 0.3);
    put(SFX, te + 0.95, snap(), 0.09, 0.6, 0.2);
  }
  put(SFX, AB(6), sweep(0.45, 1200, 5000, 1.3, 'swell'), 0.07, -0.2, 0.3);
  put(SFX, AB(7), sweep(0.45, 1200, 5000, 1.3, 'swell'), 0.07, 0.2, 0.3);
  put(SFX, AB(10), sweep(0.8, 300, 2500, 1.0, 'swell'), 0.1, 0, 0.3);
  put(SFX, AB(11), tick(1500, 0.025), 0.12, -0.5, 0.3);
  cues.arrive.forEach((t, i) => {
    put(SFX, t, tick(1800 + i * 260, 0.014), 0.13, -0.5 + i * 0.25, 0.3);
    put(SFX, t, bell(mtof(C_MIN[i]), 0.6, 0.5), 0.045, -0.5 + i * 0.25, 0.4);
  });
  const a4 = cues.arrive[4];
  C_MIN.slice(1).forEach((m, i) => put(SFX, a4 + 0.2 + i * 0.06, bell(mtof(m + 12), 0.7, 0.5), 0.035, -0.3 + i * 0.15, 0.5));
  shimmer(SFX, a4 + 0.2, 0.7, 40, 0.02, 4000, 10000, 0.5);
  { const r = rng(9); for (let t = a4 + 0.5; t < a4 + 1.1; t += 0.035 + r() * 0.03) put(SFX, t, tick(3600 + r() * 900, 0.004), 0.03, 0.2, 0.05); }
  put(SFX, a4 + 1.12, tick(1700, 0.015), 0.16, 0, 0.1);
  put(SFX, AB(16.6), reverse(0.55, 7000), 0.3, 0, 0.2);
})();

// Sahne 5 — dönüşüm (Mi majör final bölümünün üstünde)
(function scene5() {
  put(SFX, 25.0, impact(0.8), 0.45, 0, 0.4);
  for (const c of cues.s5chaos) put(SFX, c.t, thunk(mtof(64 + [0, 4, 7][(R() * 3) | 0])), 0.08, R() * 1.6 - 0.8, 0.3);
  put(SFX, 25.6, sweep(0.6, 300, 2200, 1.0, 'swell'), 0.08, 0, 0.4);
  cues.s5chaos.slice().sort((a, b) => a.tf - b.tf).forEach((c, i) => {
    put(SFX, c.tf + 0.66, bell(mtof(E_MAJ[i % E_MAJ.length]), 0.6, 0.5), 0.06, 0, 0.35);
    put(SFX, c.tf, sweep(0.6, 600, 2400, 1.2, 'swell'), 0.02, R() * 1.2 - 0.6, 0.2);
  });
  for (const t of cues.s5stream) put(SFX, t + 0.75, tick(2800 + R() * 800, 0.006), 0.04, R() - 0.5, 0.2);
  put(SFX, 27.35, reverse(0.65, 6000), 0.28, 0, 0.2);
  put(SFX, 28.0, impact(1.0), 0.55, 0, 0.4);
  for (let i = 0; i < 30; i++) put(SFX, 28.05 + Math.pow(i / 30, 0.8) * 0.4, tick(2000 + R() * 1500, 0.006), 0.045, R() * 1.6 - 0.8, 0.15);
  const h = cues.hizli;
  put(SFX, h - 0.02, sweep(0.5, 8000, 800, 0.9, 'fall', 0.7), 0.32, 0, 0.15);
  for (let i = 0; i < 30; i++) { const d = (i % 5) / 5 * 0.55 + R() * 0.06; put(SFX, h + 0.02 + d, tick(2400 + d * 3000, 0.007), 0.045, (i % 5) / 2 - 1, 0.15); }
  for (let i = 0; i < 6; i++) put(SFX, h - 0.03 + i * 0.07, sweep(0.18, 3000, 9000, 2.2, 'swell'), 0.045, 1 - i * 0.35, 0.1);
  const k = cues.kontrol;
  put(SFX, k - 0.2, sweep(0.3, 6000, 1200, 1.0, 'fall'), 0.18, -0.5, 0.15);
  put(SFX, k, impact(0.7), 0.4, 0, 0.4);
  for (let i = 0; i < 4; i++) put(SFX, k + 0.45 + i * 0.05, snap(), 0.08, -0.2 + i * 0.12, 0.15);
  put(SFX, k + 0.78, bell(mtof(88), 0.8, 0.5), 0.06, 0, 0.4);
  put(SFX, 34.3, reverse(0.3, 4000), 0.15, 0, 0.3);
})();

// Sahne 6 — marka; ses logosu müziğin son Mi majör akoruna oturur
(function scene6() {
  const b = cues.brand;
  put(SFX, b, sweep(0.9, 600, 4500, 1.4, 'fall', 0.6), 0.1, -0.6, 0.5);
  shimmer(SFX, b + 0.62, 0.8, 30, 0.018, 4000, 9000, 0.6);
  put(SFX, b + 1.3, snap(), 0.1, 0.2, 0.4);
  put(SFX, 37.3, sweep(0.8, 400, 2400, 1.0, 'swell'), 0.05, 0, 0.5);
  put(SFX, 39.95, sweep(0.6, 2400, 400, 1.0, 'swell'), 0.04, 0, 0.5);
  // QUALYTIQ: Si5 → Mi6 → Sol♯6, alt vuruş
  put(SFX, 40.5, sub(mtof(28), 1.8, 0.004, 0.7), 0.3, 0, 0);
  [[0, 83], [0.12, 88], [0.24, 92]].forEach(([d, m], i) => put(SFX, 40.5 + d, bell(mtof(m), 3.2, 0.7), 0.13, [-0.2, 0.2, 0][i], 0.65));
  put(SFX, 41.25, sweep(1.0, 3000, 9000, 1.8, 'swell'), 0.02, 0, 0.5);
})();

// ---------------------------------------------------------------- mix
function reverb(inL, inR, wet = 0.32) {
  const sc = SR / 44100;
  const combT = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617], apT = [556, 441, 341, 225];
  const mk = (n) => ({ b: new Float32Array(Math.round(n * sc)), i: 0, f: 0 });
  const cl = combT.map(mk), cr = combT.map((n) => mk(n + 23));
  const al = apT.map(mk), ar = apT.map((n) => mk(n + 23));
  const fb = 0.86, damp = 0.32, pre = Math.round(0.022 * SR);
  const oL = new Float32Array(N), oR = new Float32Array(N);
  const comb = (c, x) => { const y = c.b[c.i]; c.f = y * (1 - damp) + c.f * damp; c.b[c.i] = x + c.f * fb; if (++c.i >= c.b.length) c.i = 0; return y; };
  const ap = (a, x) => { const bo = a.b[a.i]; const y = -x + bo; a.b[a.i] = x + bo * 0.5; if (++a.i >= a.b.length) a.i = 0; return y; };
  const hp = new SVF();
  for (let k = 0; k < N; k++) {
    const j = k - pre;
    let x = j >= 0 ? (inL[j] + inR[j]) * 0.5 : 0;
    x = hp.run(x, 220, 0.7).hp * 0.03;
    let l = 0, r = 0;
    for (let c = 0; c < 8; c++) { l += comb(cl[c], x); r += comb(cr[c], x); }
    for (let a = 0; a < 4; a++) { l = ap(al[a], l); r = ap(ar[a], r); }
    oL[k] = l * wet; oR[k] = r * wet;
  }
  return [oL, oR];
}

const [rvL, rvR] = reverb(VRB.L, VRB.R);
const outL = new Float32Array(N), outR = new Float32Array(N);
for (let k = 0; k < N; k++) {
  outL[k] = MUS.L[k] + DRM.L[k] + SFX.L[k] + rvL[k];
  outR[k] = MUS.R[k] + DRM.R[k] + SFX.R[k] + rvR[k];
}
// kesin sessizlikler: 6.9 (ani durma) ve 14.0 (beyaz sessizlik)
function gate(t0, t1, fadeOut = 0.004, fadeIn = 0.003) {
  const a = Math.round(t0 * SR), b = Math.round(t1 * SR), fo = sec(fadeOut), fi = sec(fadeIn);
  for (let k = a - fo; k < b + fi; k++) {
    if (k < 0 || k >= N) continue;
    let g = 0;
    if (k < a) g = (a - k) / fo;
    else if (k >= b) g = (k - b) / fi;
    outL[k] *= g; outR[k] *= g;
  }
}
gate(6.9, 7.0);
gate(13.995, 14.3, 0.004, 0.06);
// yankı kuyruğu son karede sıfıra insin
for (let k = Math.round((DUR - 1.2) * SR); k < N; k++) { const u = (k / SR - (DUR - 1.2)) / 1.2; const g = Math.cos(clamp(u) * Math.PI / 2) ** 2; outL[k] *= g; outR[k] *= g; }

// tepe sınırlayıcı (ileri bakışlı) + normalize
function limiter(L, Rr, ceiling = 0.85) {
  const look = sec(0.004), rel = Math.exp(-1 / (0.08 * SR));
  const need = new Float32Array(N);
  for (let k = 0; k < N; k++) { const p = Math.max(Math.abs(L[k]), Math.abs(Rr[k])); need[k] = p > ceiling ? ceiling / p : 1; }
  // ileri bakış: penceredeki en küçük kazanç
  const g = new Float32Array(N);
  let cur = 1;
  for (let k = N - 1; k >= 0; k--) {
    let m = 1;
    for (let j = 0; j < look && k + j < N; j += 8) m = Math.min(m, need[k + j]);
    g[k] = m;
  }
  for (let k = 0; k < N; k++) {
    cur = g[k] < cur ? g[k] : cur * rel + (1 - rel) * g[k];
    if (cur > 1) cur = 1;
    L[k] *= cur; Rr[k] *= cur;
    // güvenlik
    if (L[k] > ceiling) L[k] = ceiling; else if (L[k] < -ceiling) L[k] = -ceiling;
    if (Rr[k] > ceiling) Rr[k] = ceiling; else if (Rr[k] < -ceiling) Rr[k] = -ceiling;
  }
}
// ana çıkış: duyulmayan alt uğultuyu temizle (28 Hz, 12 dB/oktav)
{ const hl = new SVF(), hr = new SVF(); for (let k = 0; k < N; k++) { outL[k] = hl.run(outL[k], 28, 0.707).hp; outR[k] = hr.run(outR[k], 28, 0.707).hp; } }
const GAIN = parseFloat(process.env.SES_KAZANC || '1.3');
for (let k = 0; k < N; k++) { outL[k] *= GAIN; outR[k] *= GAIN; }
limiter(outL, outR);

// 24 bit WAV
function writeWav(file, L, Rr) {
  const bps = 3, data = Buffer.alloc(N * 2 * bps);
  let o = 0;
  for (let k = 0; k < N; k++) {
    for (const v of [L[k], Rr[k]]) {
      let s = Math.round(clamp(v, -1, 1) * 8388607);
      if (s < 0) s += 16777216;
      data[o++] = s & 255; data[o++] = (s >> 8) & 255; data[o++] = (s >> 16) & 255;
    }
  }
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVE', 8);
  h.write('fmt ', 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22);
  h.writeUInt32LE(SR, 24); h.writeUInt32LE(SR * 2 * bps, 28); h.writeUInt16LE(2 * bps, 32); h.writeUInt16LE(24, 34);
  h.write('data', 36); h.writeUInt32LE(data.length, 40);
  fs.writeFileSync(file, Buffer.concat([h, data]));
}
const out = path.join(__dirname, 'cikti');
fs.mkdirSync(out, { recursive: true });
writeWav(path.join(out, 'muzik.wav'), outL, outR);
console.log('Hazır:', path.join(out, 'muzik.wav'));
