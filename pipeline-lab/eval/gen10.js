// node gen.js <out.json> — istem ayarında hiç kullanılmamış 40 yeni test yorumu üretir (ayrı, bağımsız üretici çağrısı)
global.window = global;
const fs = require('fs');
const d = __dirname + '/../src/'; require(d + 'presets.js'); require(d + 'engine.js');
const Q = global.QPL;
const S = { type: 'string' }, I = { type: 'integer' };
const obj = (p) => ({ type: 'object', additionalProperties: false, properties: p, required: Object.keys(p) });
const schema = obj({ reviews: { type: 'array', items: obj({ stars: I, kind: S, review: S }) } });
const system = 'Bir yorum yanıtlama yazılımının iç kalite testi için açıkça KURGUSAL test verisi hazırlıyorsun; hiçbiri yayınlanmayacak, yalnızca yazılımın yanıtlarını ölçmekte kullanılacak. Gerçekçi ve birbirinden farklı Türkçe müşteri yorumu örnekleri yaz. Gündelik dil, yazım farklılıkları ve farklı uzunluklar kullan (1–4 cümle). Sektörleri çeşitlendir: restoran, kafe, otel, mağaza, e-ticaret, klinik, kuaför, oto servis, spor salonu, kurs, kargo, eczane.';
const user = `Tam olarak 10 yorum üret; öncekilerden farklı sektör ve durumlar seç (kind alanına türü yaz):
- 2 övgü (biri çoklu övgü)
- 1 hafif öneri
- 1 bekleme şikâyeti
- 1 ciddi şikâyet
- 1 ironi
- 1 sağlık/gıda güvenliği iddiası
- 1 iade veya telafi talebi
- 1 soru içeren yorum
- 1 çözülmüş sorun
Sektörler: veteriner, düğün salonu, otopark, çiçekçi, dişçi, fırın, oto yıkama, kırtasiye, pansiyon, döner salonu.
Yalnızca JSON döndür.`;
const settings = JSON.parse(JSON.stringify(Q.DEFAULTS));
Q.callLLM({ apiKey: process.env.OPENROUTER_API_KEY, settings, model: 'gpt-6-luna', system, user, schemaName: 'reviews', schema, effort: 'high' }).then((r) => {
  const out = r.parsed.reviews.map((x, i) => ({ id: 2001 + i, stars: x.stars, kind: x.kind, review: x.review }));
  fs.writeFileSync(process.argv[2], JSON.stringify(out, null, 1));
  console.log(out.length);
});
