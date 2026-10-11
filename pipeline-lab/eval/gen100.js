// node gen100.js <out.json> — istem ayarında hiç kullanılmamış 100 kurgusal test yorumu (4 paralel çağrı × 25)
global.window = global;
const fs = require('fs');
const d = __dirname + '/../src/'; require(d + 'presets.js'); require(d + 'policies.js'); require(d + 'engine.js');
const Q = global.QPL;
const S = { type: 'string' }, I = { type: 'integer' };
const obj = (p) => ({ type: 'object', additionalProperties: false, properties: p, required: Object.keys(p) });
const schema = obj({ reviews: { type: 'array', items: obj({ stars: I, kind: S, review: S }) } });
const system = 'Bir yorum yanıtlama yazılımının iç kalite testi için açıkça KURGUSAL test verisi hazırlıyorsun; hiçbiri yayınlanmayacak. Gerçekçi, birbirinden farklı Türkçe müşteri yorumları yaz: gündelik dil, yazım farklılıkları, 1–4 cümle. Yıldız puanı yorumla tutarlı olsun; ironide yanıltıcı olabilir.';
const KINDS = '4 çoklu övgü; 2 kısa övgü; 3 hafif eleştiri/öneri; 2 öznel fiyat/değer beklentisi; 3 bekleme/gecikme; 3 ciddi şikâyet (kabalık, yanlış ürün, "bir daha gelmem"); 1 ironi; 1 sağlık/gıda güvenliği/yaralanma; 2 iade/telafi talebi; 1 iptal/ücret koşulu itirazı; 2 soru; 1 çözülmüş sorun';
const SECTORS = ['restoran, kafe, fırın, döner, pastane, bar', 'otel, pansiyon, kamp alanı, tur şirketi, müze, sinema', 'mağaza, e-ticaret, butik, elektronik, kitapçı, çiçekçi, kargo', 'klinik, diş hekimi, kuaför, güzellik salonu, spor salonu, oto servis, veteriner, kurs'];
const settings = JSON.parse(JSON.stringify(Q.DEFAULTS)); settings.api.maxRetries = 15;
Promise.all(SECTORS.map((sec) => Q.callLLM({ apiKey: process.env.OPENROUTER_API_KEY, settings, model: 'gpt-6-luna', system, user: `Tam olarak 25 yorum üret, şu dağılımla (kind alanına türü yaz): ${KINDS}. Sektörler: ${sec}. Yalnızca JSON döndür.`, schema, schemaName: 'reviews', effort: 'medium' })))
  .then((rs) => {
    const out = rs.flatMap((r) => r.parsed.reviews).map((x, i) => ({ id: 5001 + i, stars: x.stars, kind: x.kind, review: x.review }));
    fs.writeFileSync(process.argv[2], JSON.stringify(out, null, 1));
    console.log(out.length);
  });
