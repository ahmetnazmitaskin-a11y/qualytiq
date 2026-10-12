// Örnek HTTP servisi: ana sistem yorumu buraya POST eder, karar ve yanıtı alır.
// Çalıştırma: OPENROUTER_API_KEY=sk-or-... node ornek-sunucu.js   (port: PORT, varsayılan 8787)
//
// POST /reply   { "businessId": "b1", "review": "...", "stars": 2, "business": { ...isteğe bağlı profil } }
// GET  /health
//
// Not: Bellek burada RAM'de tutulur; üretimde işletme başına veritabanında saklayın.
// Hız sınırı: aynı anda tek yorum, dakikada en fazla RATE_PER_MIN (varsayılan 1) yorum.
// Kimlik: SERVICE_TOKEN tanımlıysa istekte 'Authorization: Bearer <token>' zorunludur.
'use strict';
const http = require('http');
const { createResponder } = require('./index');

const PORT = +(process.env.PORT || 8787);
const GAP = 60000 / +(process.env.RATE_PER_MIN || 1);
const memories = new Map();     // businessId -> memory
const responders = new Map();   // businessId -> responder (işletme profiline göre)
let chain = Promise.resolve(), nextStart = 0;

// Sıra: tüm istekler tek kuyrukta, aralarında en az GAP ms
function enqueue(job) {
  const run = chain.then(async () => {
    const wait = nextStart - Date.now();
    if (wait > 0) await new Promise((ok) => setTimeout(ok, wait));
    nextStart = Date.now() + GAP;
    return job();
  });
  chain = run.catch(() => {});
  return run;
}

function responderFor(id, business) {
  if (!responders.has(id) || business) responders.set(id, createResponder({ apiKey: process.env.OPENROUTER_API_KEY, business }));
  return responders.get(id);
}

http.createServer(async (req, res) => {
  const send = (code, body) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(body)); };
  if (req.method === 'GET' && req.url === '/health') return send(200, { ok: true });
  if (process.env.SERVICE_TOKEN && req.headers.authorization !== 'Bearer ' + process.env.SERVICE_TOKEN) return send(401, { error: 'yetkisiz' });
  if (req.method !== 'POST' || req.url !== '/reply') return send(404, { error: 'not found' });
  let raw = '';
  req.on('data', (c) => { raw += c; if (raw.length > 1e6) req.destroy(); });
  req.on('end', async () => {
    try {
      const b = JSON.parse(raw || '{}');
      if (!b.businessId || (typeof b.review !== 'string') || !b.stars) return send(400, { error: 'businessId, review (metin, boş olabilir) ve stars gerekli' });
      const r = responderFor(b.businessId, b.business);
      const out = await enqueue(() => r.respond({ review: b.review, stars: b.stars, memory: memories.get(b.businessId) }));
      if (out.memory) memories.set(b.businessId, out.memory);
      const { memory, debug, ...pub } = out;
      send(200, pub);
    } catch (e) { send(500, { error: e.message }); }
  });
}).listen(PORT, () => console.log(`Qualytiq yanıt servisi :${PORT}`));
