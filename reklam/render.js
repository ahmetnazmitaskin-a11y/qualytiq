#!/usr/bin/env node
/*
 * Qualytiq reklam filmi — kare kare çıktı.
 *
 *   node render.js                       # 4K (3840×2160) 60 fps → cikti/qualytiq-reklam-4k60.mp4
 *   node render.js --scale 1             # 1080p 60 fps
 *   node render.js --stills 1,4.5,9.8    # seçili anların PNG kareleri → cikti/kareler/
 *   node render.js --from 10 --to 14     # yalnızca bir aralık (sessiz önizleme)
 *   node render.js --logo acilis         # logo açılışı (ya da: --logo kapanis) → cikti/qualytiq-logo-acilis-4k60.mp4
 *
 * Gereken: Playwright (Chromium) ve ffmpeg. Ses için önce: node ses.js
 */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

function loadPlaywright() {
  try { return require('playwright'); } catch (e) { /* genel kurulum */ }
  for (const p of ['/opt/node-tools/node_modules/playwright', '/opt/node22/lib/node_modules/playwright']) {
    try { return require(p); } catch (e) { /* sıradaki */ }
  }
  throw new Error('Playwright bulunamadı: npm i -D playwright');
}

const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf('--' + name); return i >= 0 ? args[i + 1] : def; };
const ROOT = __dirname;
const OUT = path.join(ROOT, 'cikti');
const SCALE = parseFloat(opt('scale', '2'));
const FPS = parseInt(opt('fps', '60'), 10);
// --logo acilis|kapanis: logo animasyonları (logo.html); aksi hâlde reklam filmi (index.html)
const LOGO = opt('logo', null);
const DUR = LOGO ? require('./logo.js').MODES[LOGO] : require('./film.js').DURATION;
if (LOGO && !DUR) throw new Error('--logo acilis ya da kapanis olmalı');
const PAGE = LOGO ? `logo.html?mode=${LOGO}&` : 'index.html?';
const FROM = parseFloat(opt('from', '0'));
const TO = parseFloat(opt('to', String(DUR)));
const WORKERS = parseInt(opt('workers', '4'), 10);
const STILLS = opt('stills', null);
const CRF = opt('crf', SCALE >= 2 ? '17' : '16');

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.otf': 'font/otf', '.m4a': 'audio/mp4', '.wav': 'audio/wav' };
function serve() {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const u = decodeURIComponent(req.url.split('?')[0]);
      const f = path.join(ROOT, u === '/' ? 'index.html' : u);
      if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
      fs.createReadStream(f).pipe(res);
    });
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });
}

async function openPage(browser, port, scale) {
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
  page.on('console', (m) => { if (m.type() === 'error') console.error('[sayfa]', m.text()); });
  page.on('pageerror', (e) => console.error('[sayfa]', e.message));
  await page.goto(`http://127.0.0.1:${port}/${PAGE}render=1&scale=${scale}`);
  await page.waitForFunction(() => window.filmReady === true, null, { timeout: 60000 });
  return page;
}
const b64 = (dataUrl) => Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64');

async function stills(browser, port) {
  const dir = path.join(OUT, 'kareler');
  fs.mkdirSync(dir, { recursive: true });
  const page = await openPage(browser, port, SCALE);
  for (const s of STILLS.split(',')) {
    const t = parseFloat(s);
    const png = b64(await page.evaluate((t) => window.framePNG(t), t));
    const f = path.join(dir, `kare-${t.toFixed(2).padStart(5, '0')}.png`);
    fs.writeFileSync(f, png);
    console.log(f);
  }
}

function ffmpeg(argv) {
  const p = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', ...argv], { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = new Promise((res, rej) => p.on('close', (c) => (c === 0 ? res() : rej(new Error('ffmpeg çıkış kodu ' + c)))));
  return { p, done };
}

async function renderSegment(browser, port, idx, f0, f1, file) {
  const page = await openPage(browser, port, SCALE);
  const w = Math.round(1920 * SCALE), h = Math.round(1080 * SCALE);
  const ff = ffmpeg([
    '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-',
    '-vf', `scale=${w}:${h}:flags=lanczos,format=yuv420p`,
    '-c:v', 'libx264', '-preset', SCALE >= 2 ? 'medium' : 'slow', '-crf', CRF, '-tune', 'animation',
    '-profile:v', 'high', '-level:v', SCALE >= 2 ? '5.2' : '4.2',
    '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709',
    '-r', String(FPS), file,
  ]);
  const t0 = Date.now();
  for (let f = f0; f < f1; f++) {
    const t = f / FPS;
    const jpg = b64(await page.evaluate((t) => window.frameJPEG(t, 0.97), t));
    if (!ff.p.stdin.write(jpg)) await new Promise((r) => ff.p.stdin.once('drain', r));
    if ((f - f0) % 60 === 0) {
      const el = (Date.now() - t0) / 1000;
      console.log(`  [${idx}] ${t.toFixed(2)} sn  (${(f - f0 + 1)}/${f1 - f0} kare, ${(el / (f - f0 + 1)).toFixed(2)} sn/kare)`);
    }
  }
  ff.p.stdin.end();
  await ff.done;
  await page.close();
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const srv = await serve();
  const port = srv.address().port;
  const { chromium } = loadPlaywright();
  const browser = await chromium.launch({ args: ['--disable-gpu', '--force-color-profile=srgb', '--disable-lcd-text', '--font-render-hinting=none'] });
  try {
    if (STILLS) { await stills(browser, port); return; }
    const F0 = Math.round(FROM * FPS), F1 = Math.round(TO * FPS);
    const n = F1 - F0, per = Math.ceil(n / WORKERS);
    const tmp = path.join(OUT, 'parcalar');
    fs.mkdirSync(tmp, { recursive: true });
    const segs = [];
    for (let i = 0; i < WORKERS; i++) {
      const a = F0 + i * per, b = Math.min(F1, a + per);
      if (a < b) segs.push({ i, a, b, file: path.join(tmp, `parca-${i}.mp4`) });
    }
    console.log(`${n} kare, ${segs.length} işçi, ölçek ${SCALE} (${Math.round(1920 * SCALE)}×${Math.round(1080 * SCALE)})`);
    const t0 = Date.now();
    await Promise.all(segs.map((s) => renderSegment(browser, port, s.i, s.a, s.b, s.file)));
    console.log(`Kareler bitti: ${((Date.now() - t0) / 60000).toFixed(1)} dk`);

    const list = path.join(tmp, 'liste.txt');
    fs.writeFileSync(list, segs.map((s) => `file '${s.file}'`).join('\n'));
    const tag = SCALE >= 2 ? '4k60' : `${Math.round(1080 * SCALE)}p${FPS}`;
    const base = LOGO ? `qualytiq-logo-${LOGO}` : 'qualytiq-reklam';
    const name = FROM === 0 && TO === DUR ? `${base}-${tag}.mp4` : `onizleme-${base}-${FROM}-${TO}-${tag}.mp4`;
    const audio = path.join(OUT, LOGO ? `logo-${LOGO}.wav` : 'muzik.wav');
    const withAudio = fs.existsSync(audio) && FROM === 0 && TO === DUR;
    const argv = ['-y', '-f', 'concat', '-safe', '0', '-i', list];
    if (withAudio) argv.push('-i', audio, '-map', '0:v', '-map', '1:a', '-c:a', 'aac', '-b:a', '320k', '-ar', '48000');
    argv.push('-c:v', 'copy', '-movflags', '+faststart', '-metadata', 'title=Qualytiq — Daha akıllı yorum yönetimi');
    if (!LOGO) argv.push('-metadata', 'comment=Müzik: Holizna "Happy Dance" (CC0, kamu malı), filme göre yeniden düzenlendi');
    argv.push(path.join(OUT, name));
    await ffmpeg(argv).done;
    console.log('Hazır:', path.join(OUT, name), withAudio ? '(sesli)' : '(sessiz)');
  } finally {
    await browser.close();
    srv.close();
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
