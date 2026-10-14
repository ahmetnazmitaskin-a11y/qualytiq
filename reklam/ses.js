#!/usr/bin/env node
/*
 * Qualytiq reklam filmi — müzik ve ses tasarımı (tamamen sentez, harici örnek yok).
 *
 *   node ses.js   →  cikti/muzik.wav (48 kHz, 24 bit, stereo, 42 sn)
 *
 * 120 BPM (vuruş = 0,5 sn). Sorun bölümü La minör, çözüm bölümü Do majör / Fa.
 * Görsel olayların zamanları film.js ile aynıdır (kart varışları film.js'ten okunur).
 */
'use strict';
const fs = require('fs');
const path = require('path');
const FILM = require('./film.js');

const SR = 48000, DUR = 42, N = SR * DUR;
const TAU = Math.PI * 2;

// ---------------------------------------------------------------- buses
const bus = () => ({ L: new Float32Array(N), R: new Float32Array(N) });
const MUS = bus();   // müzik (yan zincir sıkıştırmalı)
const DRM = bus();   // davul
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
const B = 0.5; // vuruş
const cues = FILM.cues();
const KICKS = []; // yan zincir için

function drumKick(t, g = 1, punch = 1) { put(DRM, t, kick(punch), 0.9 * g, 0, 0.05); KICKS.push([t, g]); }
function drumClap(t, g = 1) { put(DRM, t, clap(), 0.42 * g, 0, 0.35); }
function drumHat(t, g = 1, open = false, pan = 0.25) { put(DRM, t, hat(open), 0.22 * g, pan, 0.05); }

// ===== Sahne 1 — Sorun (0–7)
(function scene1() {
  // çok hafif oda tonu
  const air = new Float32Array(sec(6.9)), f = new SVF();
  for (let i = 0; i < air.length; i++) air[i] = f.run(noise(), 900, 0.5).lp * 0.02 * Math.min(1, i / SR / 0.4);
  put(SFX, 0, air, 1, 0);
  // bildirim zilleri: olumluya parlak, olumsuza boğuk ses
  const penta = [81, 84, 86, 88, 91, 93]; // A5 C6 D6 E6 G6 A6
  const firsts = [88, 91, 93];
  let last = -1, k = 0;
  const sorted = cues.s1.slice().sort((a, b) => a.t - b.t);
  for (const c of sorted) {
    if (c.t - last < 0.018) continue;
    last = c.t;
    const dens = c.t < 4.3 ? 1 : lerp(0.55, 0.22, clamp((c.t - 4.3) / 2.6));
    const dist = clamp((c.z - 0) / 3000);
    const pan = (R() * 2 - 1) * (c.t < 4 ? 0.25 : 0.8);
    if (k < 3) put(SFX, c.t, bell(mtof(firsts[k]), 1.8, 0.9), 0.36, k === 1 ? 0.3 : k === 2 ? -0.3 : 0, 0.35);
    else if (c.neg) put(SFX, c.t, thunk(mtof(57 + [0, 1, 3, 6][(R() * 4) | 0] + 12)), 0.3 * dens * (1 - 0.5 * dist), pan, 0.2);
    else put(SFX, c.t, bell(mtof(penta[(R() * penta.length) | 0] + (R() < 0.3 ? 12 : 0)), 0.9, 0.7), 0.2 * dens * (1 - 0.5 * dist), pan, 0.3);
    k++;
  }
  // yazı vuruşları
  put(SFX, 0.98, sweep(0.6, 400, 3000, 1.4, 'swell'), 0.16, 0, 0.3);
  put(SFX, 2.4, impact(0.45), 0.24, 0, 0.25);
  put(SFX, 2.25, reverse(0.16, 4000), 0.25, 0, 0.1);
  put(SFX, 4.02, sweep(0.5, 800, 5000, 1.2, 'swell'), 0.14, 0, 0.3);
  for (let i = 0; i < 12; i++) put(SFX, 4.05 + i * 0.032, tick(1800 + i * 90, 0.008), 0.05, (i / 12) * 1.2 - 0.6, 0.1);
  // nabız: önce alt nabız, sonra sıklaşan hi-hat ve kick
  for (let t = 2.25; t < 6.9; t += B) put(MUS, t, sub(55, 0.3, 0.004, 0.12), 0.24 * clamp((t - 2) / 3 + 0.2), 0, 0);
  for (let t = 4.0; t < 6.9; t += B / 2) drumHat(t, 0.6 + 0.4 * clamp((t - 4) / 2.9), false, (t * 7) % 2 > 1 ? 0.3 : -0.3);
  for (let t = 5.5; t < 6.9; t += B / 4) drumHat(t, 0.45, false, 0.1);
  for (let t = 5.0; t < 6.9; t += B) drumKick(t, 0.75);
  // gerilim: yükselen gürültü ve ton
  put(SFX, 4.6, sweep(2.3, 300, 9000, 1.5, 'rise', 1.2), 0.32, 0, 0.2);
  put(MUS, 5.0, glide(220, 880, 1.9, 1.2), 0.1, 0, 0.3);
  const [pl, pr] = pad([45, 52, 57, 60], 4.9, { att: 2.5, rel: 0.02, fc: 500, fc1: 2600 });
  put2(MUS, 2.0, pl, pr, 0.15, 0.25);
})();

// ===== Sahne 2 — Sonuçlar (7–14)
(function scene2() {
  put(SFX, 7.0, impact(1.4), 0.95, 0, 0.55);
  put(MUS, 7.0, sub(41, 2.4, 0.005, 1.2), 0.5, 0, 0);
  // karanlık uğultu
  const [dl, dr] = pad([33, 40, 45, 48], 7.0, { att: 0.6, rel: 0.05, fc: 260, fc1: 1200 });
  put2(MUS, 7.0, dl, dr, 0.42, 0.3);
  // kalp atışı
  for (const t of [7.5, 8.5, 9.0]) { put(MUS, t, sub(50, 0.35, 0.003, 0.09), 0.38); put(MUS, t + 0.16, sub(46, 0.35, 0.003, 0.08), 0.26); }
  put(SFX, 7.93, sweep(0.7, 300, 2400, 1.2, 'swell'), 0.12, -0.2, 0.4);
  put(SFX, 8.18, sweep(0.7, 300, 2400, 1.2, 'swell'), 0.12, 0.2, 0.4);
  put(MUS, 7.9, bell(mtof(69), 2.6, 0.4), 0.09, 0, 0.6);
  // parçalanma: parıltı + nefes
  shimmer(SFX, 9.36, 0.6, 140, 0.05, 2500, 9000, 0.5);
  put(SFX, 9.34, sweep(0.9, 6000, 900, 0.9, 'fall'), 0.22, 0, 0.5);
  // toplanma → vuruş
  put(SFX, 9.95, reverse(0.55, 5000), 0.5, 0, 0.3);
  shimmer(SFX, 9.95, 0.5, 90, 0.035, 3000, 8000, 0.3);
  put(SFX, 10.5, impact(0.9), 0.85, 0, 0.45);
  put(MUS, 10.5, bell(mtof(57), 2.4, 0.5), 0.14, 0, 0.5);
  // pencereler
  put(SFX, 11.0, sweep(0.5, 500, 4000, 1.1, 'swell'), 0.2, 0, 0.3);
  for (let i = 0; i < 4; i++) put(SFX, 11.05 + i * 0.07, snap(), 0.16, [-0.6, 0.6, -0.5, 0.5][i], 0.2);
  // ritim girer
  for (let t = 11.0; t < 13.99; t += B) drumKick(t, 0.95);
  for (let t = 11.0; t < 13.99; t += B / 2) drumHat(t + B / 4, 0.7, false, 0.3);
  for (let t = 13.0; t < 13.99; t += B / 4) drumHat(t, 0.6, false, -0.3);
  for (let t = 13.5; t < 13.99; t += B / 8) drumHat(t, 0.5, false, 0);
  const roots = [33, 33, 33, 33, 36, 36, 31, 31];
  let i = 0;
  for (let t = 11.0; t < 13.99; t += B / 2, i++) put(MUS, t, bassNote(roots[Math.floor((t - 11) / 0.75) % roots.length], 0.24, 600, 1.2), 0.5, 0, 0);
  // ifade vuruşları (3-3-2)
  for (const t of [11.5, 12.25, 13.0]) {
    put(SFX, t, impact(0.6), 0.75, 0, 0.35);
    put(SFX, t - 0.12, reverse(0.12, 6000), 0.3, 0, 0.1);
    put(SFX, t, sweep(0.25, 6000, 1500, 1.0, 'fall'), 0.3, (t * 3) % 2 > 1 ? 0.4 : -0.4, 0.2);
  }
  // bağlantılar kopar
  put(SFX, 12.25, tick(5200, 0.02), 0.25, -0.5, 0.4); put(SFX, 12.27, tick(4700, 0.02), 0.25, 0.5, 0.4);
  // tırmanış
  put(SFX, 12.9, sweep(1.1, 400, 11000, 1.6, 'rise', 1.3), 0.55, 0, 0.15);
  put(MUS, 12.9, glide(110, 880, 1.1, 0.9), 0.14, 0, 0.2);
})();

// ===== Sahne 3 — Dönüm noktası (14–16.7): sessizlik → ışık → ferahlık
(function scene3() {
  // ışık: soldan sağa kayan hava + cam tonu
  const n = sec(1.3), wl = new Float32Array(n), wr = new Float32Array(n), f = new SVF();
  for (let i = 0; i < n; i++) {
    const u = i / n, x = f.run(noise(), 900 * Math.pow(7, Math.sin(Math.PI * u * 0.9)), 1.6).bp * Math.sin(Math.PI * u) ** 1.4;
    const p = u * 2 - 1;
    wl[i] = x * Math.cos((p + 1) * Math.PI / 4); wr[i] = x * Math.sin((p + 1) * Math.PI / 4);
  }
  put2(SFX, 14.3, wl, wr, 0.15, 0.6);
  put(MUS, 14.36, glide(mtof(84), mtof(91), 1.1, 0.25), 0.08, 0, 0.7);
  shimmer(SFX, 14.4, 1.0, 40, 0.025, 3500, 9000, 0.6);
  // sıcak pad (Fa maj9)
  const [pl, pr] = pad([41, 53, 57, 60, 64, 67], 2.6, { att: 1.0, rel: 0.25, fc: 900, fc1: 2200 });
  put2(MUS, 14.6, pl, pr, 0.2, 0.5);
  // şekil belirir
  put(SFX, 16.18, glide(520, 790, 0.25, 0.005), 0.18, 0, 0.4);
  put(SFX, 16.2, tick(2600, 0.02), 0.12, 0, 0.3);
  put(SFX, 16.45, reverse(0.55, 6000), 0.45, 0, 0.3);
})();

// ===== Sahne 4 — Qualytiq (16.7–25): akış başlar
const PROG = [ // [başlangıç, kök (bas), pad notaları, arpej notaları]
  [17, 29, [53, 57, 60, 64], [65, 69, 72, 76]],   // Fa maj7
  [19, 24, [48, 55, 60, 62], [67, 72, 74, 76]],   // Do add9
  [21, 33, [45, 52, 55, 60], [69, 72, 76, 79]],   // La m7
  [23, 31, [47, 50, 55, 57], [67, 71, 74, 79]],   // Sol add9
];
(function scene4() {
  put(SFX, 17.0, impact(0.7), 0.55, 0, 0.4);
  for (const [t0, root, chord, arp] of PROG) {
    const [pl, pr] = pad(chord, 2.15, { att: 0.25, rel: 0.25, fc: 1600, fc1: 2400 });
    put2(MUS, t0, pl, pr, 0.2, 0.35);
    for (let k = 0; k < 4; k++) {
      const t = t0 + k * B;
      put(MUS, t, bassNote(root, 0.22, 500), 0.42); put(MUS, t + B / 2, bassNote(root + 12, 0.18, 520), 0.26);
    }
    if (t0 >= 19) for (let k = 0; k < 16; k++) {
      const t = t0 + k * B / 4;
      if (t >= 24.9) break;
      put(MUS, t, pluck(mtof(arp[k % 4] + (k >= 8 ? 12 : 0)), 0.5, 0.45), 0.09 * (0.7 + 0.3 * ((k % 4) === 0)), (k % 2 ? 0.45 : -0.45), 0.35);
    }
  }
  for (let t = 17.0; t < 24.95; t += B * 2) drumKick(t, 0.85);
  for (let t = 18.0; t < 24.95; t += B / 2) drumHat(t + B / 4, 0.55, false, 0.3);
  for (let t = 19.5; t < 24.95; t += B * 2) drumClap(t, 0.8);
  // kaynak pencereleri yerine oturur, satırlar akar
  for (let i = 0; i < 4; i++) put(SFX, 17.72 + i * 0.1, snap(), 0.2, -0.5 + i * 0.1, 0.2);
  for (let i = 0; i < 8; i++) put(SFX, 17.86 + i * 0.065, tick(2300 + i * 120, 0.01), 0.07, -0.2, 0.15);
  put(SFX, 18.35, sweep(0.8, 300, 1800, 1.0, 'swell'), 0.14, 0, 0.3);
  put(SFX, 18.5, sweep(0.45, 1200, 5000, 1.3, 'swell'), 0.1, -0.2, 0.3);
  put(SFX, 19.45, sweep(0.45, 1200, 5000, 1.3, 'swell'), 0.1, 0.2, 0.3);
  put(SFX, 20.5, sweep(0.9, 400, 3500, 1.0, 'swell'), 0.16, 0, 0.3);
  // yeni yorum
  put(SFX, 21.05, bell(mtof(84), 1.0, 0.8), 0.17, 0.3, 0.35);
  // yapay zekâ yanıtı: yükselen arpej + parıltı
  [72, 76, 79, 84, 88].forEach((m, i) => put(SFX, 21.6 + i * 0.06, bell(mtof(m), 0.8, 0.6), 0.07, -0.3 + i * 0.15, 0.5));
  shimmer(SFX, 21.6, 0.7, 50, 0.025, 4000, 10000, 0.5);
  { const r = rng(9); for (let t = 22.0; t < 22.85; t += 0.035 + r() * 0.03) put(SFX, t, tick(3600 + r() * 900, 0.004), 0.04, 0.2, 0.05); }
  // onay ve gönder
  put(SFX, 22.98, tick(1700, 0.015), 0.22, 0, 0.1);
  put(SFX, 23.1, bell(mtof(84), 1.0, 0.7), 0.12, 0, 0.4);
  put(SFX, 23.19, bell(mtof(91), 1.2, 0.7), 0.12, 0, 0.4);
  put(SFX, 23.25, sweep(0.7, 400, 3000, 1.0, 'swell'), 0.15, 0, 0.3);
  // siyaha geçiş
  put(SFX, 24.55, reverse(0.45, 7000), 0.45, 0, 0.2);
})();

// ===== Sahne 5 — Dönüşüm (25–34)
(function scene5() {
  put(SFX, 25.0, impact(0.9), 0.75, 0, 0.45);
  // kaos geri döner (daha kısık)
  for (const c of cues.s5chaos) put(SFX, c.t, R() < 0.5 ? thunk(mtof(69 + [0, 1, 3][(R() * 3) | 0])) : bell(mtof(81 + [0, 3, 5][(R() * 3) | 0]), 0.7, 0.6), 0.12, R() * 1.6 - 0.8, 0.3);
  // merkez belirir: sıcak açılış
  const [hl, hr] = pad([48, 55, 60, 64, 67], 2.4, { att: 0.35, rel: 0.4, fc: 700, fc1: 3000 });
  put2(MUS, 25.6, hl, hr, 0.3, 0.45);
  put(SFX, 25.6, glide(300, 600, 0.6, 0.02), 0.12, 0, 0.4);
  // hatlar çizilir
  for (let i = 0; i < 4; i++) put(SFX, 25.85 + i * 0.06, glide(400 + i * 60, 1600 + i * 200, 0.6, 0.02), 0.035, [-0.7, 0.7, -0.7, 0.7][i], 0.4);
  // kartlar merkeze akar: her varış Do pentatoniğinde yükselen bir "pop"
  const cpent = [72, 74, 76, 79, 81, 84, 86, 88, 91];
  cues.s5chaos.slice().sort((a, b) => a.tf - b.tf).forEach((c, i) => {
    put(SFX, c.tf + 0.66, bell(mtof(cpent[i % cpent.length]), 0.6, 0.5), 0.08, 0, 0.35);
    put(SFX, c.tf, sweep(0.6, 600, 2400, 1.2, 'swell'), 0.025, R() * 1.2 - 0.6, 0.2);
  });
  for (const t of cues.s5stream) put(SFX, t + 0.75, tick(2800 + R() * 800, 0.006), 0.05, R() - 0.5, 0.2);
  // yükseliş
  for (let t = 26.0; t < 27.99; t += B) drumKick(t, 0.8);
  for (let t = 26.0; t < 27.99; t += B / 2) drumHat(t + B / 4, 0.55, false, 0.3);
  for (let t = 27.0; t < 27.99; t += B / 4) drumClap(t, 0.25 + 0.5 * (t - 27));
  for (let t = 27.5; t < 27.99; t += B / 8) drumClap(t, 0.5);
  for (let t = 26.0; t < 27.99; t += B / 2) put(MUS, t, bassNote(t < 27 ? 29 : 31, 0.22, 300 + (t - 26) * 500), 0.45);
  put(SFX, 26.8, sweep(1.2, 300, 12000, 1.5, 'rise', 1.2), 0.5, 0, 0.2);
  put(SFX, 27.35, reverse(0.65, 6000), 0.35, 0, 0.2);

  // DÜŞÜŞ: DÜZENLİ / HIZLI / KONTROL SİZDE
  const SEC = [[28, 29, [53, 57, 60, 64, 67], [65, 69, 72, 76]], [30, 31, [55, 59, 62, 64, 69], [67, 71, 74, 79]], [32, 24, [48, 55, 60, 64, 67], [72, 76, 79, 84]]];
  for (const [t0, root, chord, arp] of SEC) {
    put(SFX, t0, impact(t0 === 32 ? 0.8 : 1.0), t0 === 32 ? 0.6 : 0.8, 0, 0.4);
    const [pl, pr] = pad(chord, 2.1, { att: 0.05, rel: 0.3, fc: 2200, fc1: 3000 });
    put2(MUS, t0, pl, pr, 0.3, 0.35);
    for (let k = 0; k < 8; k++) {
      const t = t0 + k * B / 2;
      if (t >= 33.95) break;
      put(MUS, t, bassNote(root + (k % 2 ? 12 : 0), 0.22, 800, 1.3), k % 2 ? 0.3 : 0.5);
    }
    for (let k = 0; k < 16; k++) {
      const t = t0 + k * B / 4;
      if (t >= 33.6) break;
      put(MUS, t, pluck(mtof(arp[(k * 3) % 4] + 12 * (k % 8 >= 4)), 0.45, 0.55), 0.085, k % 2 ? 0.5 : -0.5, 0.3);
    }
  }
  for (let t = 28.0; t < 33.6; t += B) drumKick(t, 1.0);
  for (let t = 28.5; t < 33.6; t += B * 2) drumClap(t + B / 2 - B / 2, 0.9);
  for (let t = 28.0; t < 33.6; t += B) drumHat(t + B / 2, 0.75, true, 0.2);
  for (let t = 28.0; t < 33.6; t += B / 4) drumHat(t, 0.35, false, -0.35);
  // ızgaraya oturan kartlar: tık tık tık
  for (let i = 0; i < 30; i++) put(SFX, 28.05 + Math.pow(i / 30, 0.8) * 0.4, tick(2000 + R() * 1500, 0.006), 0.06, R() * 1.6 - 0.8, 0.15);
  // HIZLI: geçiş + onay dalgası
  put(SFX, 29.98, sweep(0.5, 8000, 800, 0.9, 'fall', 0.7), 0.45, 0, 0.15);
  for (let i = 0; i < 30; i++) { const d = (i % 5) / 5 * 0.55 + R() * 0.06; put(SFX, 30.02 + d, tick(2400 + d * 3000, 0.007), 0.06, (i % 5) / 2 - 1, 0.15); }
  for (let i = 0; i < 6; i++) put(SFX, 29.97 + i * 0.07, sweep(0.18, 3000, 9000, 2.2, 'swell'), 0.06, 1 - i * 0.35, 0.1);
  put(SFX, 31.8, sweep(0.3, 6000, 1200, 1.0, 'fall'), 0.25, -0.5, 0.15);
  // KONTROL SİZDE: kartlar panoya
  for (let i = 0; i < 8; i++) put(SFX, 32.35 + i * 0.03, snap(), 0.1, -0.3 + i * 0.08, 0.15);
  put(SFX, 33.5, reverse(0.5, 4000), 0.2, 0, 0.3);
})();

// ===== Sahne 6 — Marka (34–42)
(function scene6() {
  const [pl, pr] = pad([48, 55, 60, 64, 67, 74], 8.0, { att: 0.6, rel: 2.6, fc: 1500, fc1: 900 });
  put2(MUS, 34.0, pl, pr, 0.26, 0.6);
  put(MUS, 34.0, sub(mtof(36), 3.0, 0.3, 1.5), 0.18);
  // çizgi
  put(SFX, 34.08, sweep(1.0, 600, 4500, 1.4, 'fall', 0.6), 0.16, -0.6, 0.5);
  put(SFX, 34.08, glide(mtof(79), mtof(84), 0.9, 0.05), 0.04, -0.4, 0.6);
  // halka çizilir
  put(SFX, 34.92, glide(mtof(72), mtof(79), 0.75, 0.2), 0.06, 0, 0.6);
  shimmer(SFX, 34.95, 0.7, 30, 0.02, 4000, 9000, 0.6);
  put(SFX, 35.52, tick(2400, 0.02), 0.12, 0.2, 0.5);
  // slogan
  put(SFX, 35.95, sweep(0.8, 400, 2400, 1.0, 'swell'), 0.07, 0, 0.5);
  put(SFX, 37.85, sweep(0.6, 2400, 400, 1.0, 'swell'), 0.05, 0, 0.5);
  // ses logosu: Sol5 → Do6 → Mi6, alt vuruş
  put(SFX, 38.38, sub(mtof(36), 1.8, 0.004, 0.6), 0.32, 0, 0);
  put(SFX, 38.38, kick(0.6, 0.5), 0.3, 0, 0.2);
  [[0, 79], [0.13, 84], [0.26, 88]].forEach(([d, m], i) => put(SFX, 38.38 + d, bell(mtof(m), 3.2, 0.75), 0.2, [-0.2, 0.2, 0][i], 0.65));
  put(SFX, 38.38 + 0.26, bell(mtof(72), 3.4, 0.4), 0.1, 0, 0.6);
  const [ll, lr] = pad([60, 64, 67, 72], 3.6, { att: 0.08, rel: 2.8, fc: 2400, fc1: 1200 });
  put2(MUS, 38.38, ll, lr, 0.16, 0.7);
  // süpürme: hafif hava
  put(SFX, 39.35, sweep(1.0, 3000, 9000, 1.8, 'swell'), 0.025, 0, 0.5);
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

// yan zincir: kick'lerde müziği hafifçe bastır
const duck = new Float32Array(N).fill(1);
for (const [t, g] of KICKS) {
  const s0 = Math.round(t * SR);
  for (let i = 0; i < sec(0.3); i++) {
    const k = s0 + i;
    if (k >= N) break;
    const u = i / SR;
    const d = 1 - 0.38 * g * (u < 0.005 ? u / 0.005 : Math.exp(-(u - 0.005) / 0.09));
    if (d < duck[k]) duck[k] = d;
  }
}
const [rvL, rvR] = reverb(VRB.L, VRB.R);
const outL = new Float32Array(N), outR = new Float32Array(N);
// müzik veriyoluna hafif yüksek geçiren (çamurlaşmayı önler)
const mhL = new SVF(), mhR = new SVF();
for (let k = 0; k < N; k++) {
  const m = duck[k];
  const ml = mhL.run(MUS.L[k], 32, 0.7).hp, mr = mhR.run(MUS.R[k], 32, 0.7).hp;
  outL[k] = ml * m * 0.85 + DRM.L[k] * 0.9 + SFX.L[k] + rvL[k];
  outR[k] = mr * m * 0.85 + DRM.R[k] * 0.9 + SFX.R[k] + rvR[k];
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
// sona doğru yumuşak kısılma
for (let k = Math.round(40.4 * SR); k < N; k++) { const u = (k / SR - 40.4) / 1.6; const g = Math.cos(clamp(u) * Math.PI / 2) ** 2; outL[k] *= g; outR[k] *= g; }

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
const GAIN = parseFloat(process.env.SES_KAZANC || '1.12');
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
