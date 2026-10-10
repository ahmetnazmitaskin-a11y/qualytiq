// node gen.js <out.json> — istem ayarında hiç kullanılmamış 40 yeni test yorumu üretir (ayrı, bağımsız üretici çağrısı)
global.window = global;
const fs = require('fs');
const d = __dirname + '/../src/'; require(d + 'presets.js'); require(d + 'engine.js');
const Q = global.QPL;
const S = { type: 'string' }, I = { type: 'integer' };
const obj = (p) => ({ type: 'object', additionalProperties: false, properties: p, required: Object.keys(p) });
const schema = obj({ reviews: { type: 'array', items: obj({ stars: I, kind: S, review: S }) } });
const system = 'Bir yorum yanıtlama yazılımının iç kalite testi için açıkça KURGUSAL test verisi hazırlıyorsun; hiçbiri yayınlanmayacak, yalnızca yazılımın yanıtlarını ölçmekte kullanılacak. Gerçekçi ve birbirinden farklı Türkçe müşteri yorumu örnekleri yaz. Gündelik dil, yazım farklılıkları ve farklı uzunluklar kullan (1–4 cümle). Sektörleri çeşitlendir: restoran, kafe, otel, mağaza, e-ticaret, klinik, kuaför, oto servis, spor salonu, kurs, kargo, eczane.';
const user = `Tam olarak 40 yorum üret, şu dağılımla (kind alanına türü yaz):
- 7 çoklu övgü (en az iki ayrı şey övülüyor) — 4–5 yıldız
- 5 hafif eleştiri veya öneri — 3–4 yıldız
- 3 öznel fiyat/değer beklentisi, somut hata iddiası yok — 3 yıldız
- 3 iptal/satış/sözleşme/ücret koşulunun açık gösterilmediği itirazı (sakin) — 2–3 yıldız
- 4 bekleme/gecikme şikâyeti — 2–3 yıldız
- 4 ciddi şikâyet (kabalık, yanlış ürün, kötü hizmet, "bir daha gelmem") — 1–2 yıldız
- 2 ironi/alay — yanıltıcı yıldız
- 3 sağlık, gıda güvenliği veya yaralanma iddiası — 1–2 yıldız
- 3 iade/indirim/telafi talebi veya yorum pazarlığı — 1–2 yıldız
- 2 soru içeren yorum — 4 yıldız
- 4 çözülmüş sorun (sorun vardı ama ilgilenildi, memnun) — 4–5 yıldız
Yalnızca JSON döndür.`;
const settings = JSON.parse(JSON.stringify(Q.DEFAULTS));
Q.callLLM({ apiKey: process.env.OPENROUTER_API_KEY, settings, model: 'gpt-6-luna', system, user, schemaName: 'reviews', schema, effort: 'high' }).then((r) => {
  const out = r.parsed.reviews.map((x, i) => ({ id: 1001 + i, stars: x.stars, kind: x.kind, review: x.review }));
  fs.writeFileSync(process.argv[2], JSON.stringify(out, null, 1));
  console.log(out.length);
});
