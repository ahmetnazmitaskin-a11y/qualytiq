# Qualytiq Yanıt Motoru — Entegrasyon Kılavuzu

Bu paket, Pipeline Lab'de geliştirilen yorum yanıtlama motorunu ana sisteme taşımak için gereken her şeyi içerir: çekirdek kod, Node.js sarmalayıcısı, örnek servis, testler, test verileri ve dokümanlar.

İstem sürümü: `PRESET_VERSION` (pakette `core/presets.js` içinde; bu paket oluşturulduğunda 51).
Bütün model rolleri: GPT-6 Luna (OpenRouter, normal mod). Karar Denetçisi düşük düşünme seviyesinde, diğer roller yüksek düşünme seviyesinde çalışır.

---

## 1. Paket içeriği

| Klasör / dosya | Ne işe yarar |
|---|---|
| `core/presets.js` | İstemler (Analist, Yasal Denetçi, Yazar, Kör Denetçi, Karar Verici, Son Kontrol, Karar Denetçisi), varsayılan işletme profili, eşikler, hazır yanıt havuzları, paketler |
| `core/policies.js` | Google Haritalar içerik politikası (tam metin + ön eleme özeti) |
| `core/engine.js` | Model çağrısı (OpenRouter/OpenAI), yeniden deneme, maliyet hesabı, girdi kontrolü |
| `core/composer.js` | Akışın tamamı: kod kilitleri, kırmızı çizgiler, dil tespiti, karar birleştirme, bellek |
| `core/changelog.js` | Sürüm geçmişi (yalnızca masaüstü uygulamasında gösterilir) |
| `entegrasyon/index.js` | **Ana sistemin kullanacağı arayüz**: `createResponder()` → `respond()` |
| `entegrasyon/ornek-sunucu.js` | Örnek HTTP servisi (`POST /reply`), kuyruk ve hız sınırıyla |
| `entegrasyon/ornek-kullanim.js` | Demo modunda uçtan uca örnek |
| `entegrasyon/ornek-istek.json`, `ornek-yanit.json` | Servis sözleşmesi örnekleri |
| `test/engine.test.js` | Birim testleri (`npm test`) — API çağrısı yapmaz |
| `eval/` | Gerçek modelle test araçları ve test setleri (TR/EN/DE ve Set 1+2) |
| `politikalar/` | İndirilen Google politika metinleri (kaynak ve tarihle) |
| `dokumanlar/` | Yanıt standardı, puanlama rubriği, test raporu |

---

## 2. Akış

```
Yorum + puan
  │
  ├─ 1a Analist (Luna) ──────┐   aynı anda
  ├─ 1b Yasal Denetçi (Luna) ┘   (önce kısa politika özetiyle ön eleme; şüphede tam politika)
  │
  ├─ Kod: kırmızı çizgi kuralları, dil tespiti, risk kapısı
  │     ├─ platform ihlali → REMOVAL_REQUEST (yanıt yok)
  │     ├─ kesin risk (zehirlenme, hukuki işlem, tehdit, özel kişisel veri, spam, talimat enjeksiyonu) → BLOCKED
  │     └─ yorumsuz 4–5★ → hazır yanıt havuzundan → AUTO (Yazar çalışmaz)
  │
  ├─ 2 Brif (kod): iskelet, yasaklı/yıpranmış ifadeler, dil, önerilen kalıplar
  ├─ 3 Yazar (Luna)
  ├─ 4 Kod kilitleri: vaat, tekrar, kalıp, soru, özür, dil, yasaklı ifade  ↻ ihlalde Onarım (bir kez)
  ├─ 5a Kör Denetçi ∥ 5b Karar Verici (Luna)
  ├─ 6 Seçim (kod) + karar birleştirme (kod kuralları her zaman geçerli)
  ├─ 7 Son Kontrol (Luna)  ↻ ciddi sorunda en fazla 2 kez yeniden yazım
  ├─ 8 Karar Denetçisi (Luna, düşük): yalnızca yorum + yanıt + karar
  │     └─ itiraz → Karar Verici gerekçeyle bir kez daha karar verir;
  │        hâlâ anlaşamazlarsa yanıt otomatik yayınlanmaz, onaya gider
  └─ Bellek: yanıt işletmenin belleğine eklenir (sonraki yanıtlar birbirine benzemesin)
```

### Sonuçlar

| `outcome` | Anlamı | Ana sistemde ne yapılmalı |
|---|---|---|
| `AUTO` | Yanıt onaysız yayınlanabilir | Platforma yanıtı gönder |
| `DRAFT_ONLY` | İşletme onaylayınca yayınlanır | Onay kuyruğuna koy |
| `HOLD_AND_ALERT` | Yayınlanmaz, sorumluya alarm | Onay kuyruğu + `reviewers` için bildirim (e-posta/SMS). `safeAcknowledgement=true` ise yanıt iki cümlelik güvenli alındı metnidir |
| `REMOVAL_REQUEST` | Yanıt yazılmaz; platform kuralını ihlal ediyor | İşletmeye “kaldırma talep edilebilir” önerisi + `legal.summary` + `legal.rules`. **Otomatik bildirim gönderme**; karar işletmenin |
| `BLOCKED` | Yanıt yazılmaz | İşletmeye uyarı (gerekçe `reasons` içinde) |

`riskCodes` örnekleri: `HEALTH`, `FOOD_SAFETY`, `INJURY`, `LEGAL`, `THREAT`, `CRIME_ALLEGATION`, `PRIVACY_PII`, `DISCRIMINATION` (kritik), `FINANCIAL_DISPUTE`, `REFUND_PROMISE`, `ORDER_ISSUE`, `OWNER_INFO` (sahibinin işlem yapması gereken).

---

## 3. Hızlı başlangıç

Node.js 18+ (global `fetch`). Bağımlılık yok.

```js
const { createResponder, emptyMemory } = require('./entegrasyon');

const responder = createResponder({
  apiKey: process.env.OPENROUTER_API_KEY,          // yalnızca sunucuda tutun
  business: {
    name: 'Örnek Kafe', sector: 'kafe', city: 'İstanbul',
    channel: 'destek@ornekkafe.com', signature: 'Örnek Kafe Ekibi',
    kb: [{ id: 'kb_1', text: 'Her gün 08:00–22:00 açığız.' }],
  },
});

const out = await responder.respond({ review: 'Kahveler harika ama 40 dakika bekledik.', stars: 3, memory: savedMemory || emptyMemory() });
// out.outcome, out.reply, out.reasons, out.riskCodes, out.legal, out.cost …
// out.memory → işletme kaydına geri yazın
```

Demo (API çağrısı yok): `node entegrasyon/ornek-kullanim.js`
Örnek servis: `OPENROUTER_API_KEY=sk-or-... SERVICE_TOKEN=gizli node entegrasyon/ornek-sunucu.js` → `POST http://localhost:8787/reply` (`Authorization: Bearer gizli`). Örnek servis bellek ve kuyruğu RAM'de tutar; üretimde veritabanı ve kalıcı kuyruk kullanın.

---

## 4. Arayüz

### `createResponder(options)`

| Alan | Tür | Açıklama |
|---|---|---|
| `apiKey` | string | OpenRouter anahtarı |
| `business` | object | İşletme profili (§5). Varsayılanların üzerine yazılır |
| `settings` | object | Diğer ayarlar: `composer`, `roles`, `blockAt`, `api` (§5.3) |
| `platform` | string | `'google'` (şimdilik tek politika) |
| `transport` | function | Test için sahte model çağrısı |

### `respond(input)` → `Promise<result>`

Girdi: `{ review: string ('' = yalnızca puan), stars: 1–5, memory?: object, signal?: AbortSignal, onEvent?: fn }`

Çıktı (`entegrasyon/ornek-yanit.json`):

| Alan | Açıklama |
|---|---|
| `outcome`, `outcomeText` | Karar ve Türkçe açıklaması |
| `reply` | Yayınlanacak metin (kanal ve imza eklenmiş). `REMOVAL_REQUEST`/`BLOCKED`'da `null` |
| `replyBody` | `[[CHANNEL]]` yer tutuculu ham metin |
| `reasons` | Karar gerekçeleri (işletme panelinde gösterilebilir) |
| `riskCodes`, `reviewers`, `ownerAction`, `safeAcknowledgement` | Risk bilgisi ve alarm hedefleri |
| `legal` | `{ violation, removable, confidence, summary, rules[] }` |
| `language` | Yanıt dili (tr, en, de, ru, …) |
| `checker` | Karar Denetçisi sonucu (itiraz ve yeniden karar) |
| `repaired` | Yanıt onarımdan geçti mi |
| `cost`, `calls`, `ms` | Maliyet (USD), model çağrısı sayısı, süre |
| `memory` | Güncellenmiş bellek — işletme başına saklayın |
| `debug` | Adım adım durum ve notlar, istem sürümü |

Hata durumunda `respond` istisna fırlatır (ağ, kota, zaman aşımı). Motor 429/502/503 için `api.maxRetries` (varsayılan 15) kez, ağ hatası ve boş yanıt için 2 kez kendisi dener.

---

## 5. Ayarlar

### 5.1 İşletme profili (`business`)

| Alan | Varsayılan | Açıklama |
|---|---|---|
| `name`, `sector`, `city` | — | Yanıt ve analiz bağlamı. `sector` “e-ticaret/online” içerirse yorumsuz puanlara mekân ifadesi içermeyen hazır yanıtlar seçilir |
| `channel` | — | Özel iletişim kanalı (`[[CHANNEL]]` yerine yazılır) |
| `signature` | — | Yanıt sonuna eklenen imza |
| `kb` | `[]` | Bilgi bankası `[{id, text}]`. Burada cevabı olmayan soru → `HOLD_AND_ALERT` (`OWNER_INFO`) |
| `languages` | 20 dil | Yanıt verilecek diller |
| `replyInReviewLanguage` | `true` | Yorumun dilinde yanıt |
| `autoReplyEnabled` | `true` | Kapalıysa her şey en az `DRAFT_ONLY` |
| `minSentences`, `maxSentences` | 4, 6 | Yanıt uzunluğu |
| `tone`, `address`, `voice`, `useEmoji`, `allowApology` | samimi, siz, we_team, false, true | Üslup |
| `bannedPhrases`, `requiredPhrases` | kusur kabulü ve resmi ifadeler | Kesin kural (kullanılırsa yanıt onarılır) |
| `customInstructions` | — | Serbest talimat |
| `draftRules` | §5.2 | Hangi durumların onaya gideceği |
| `ledger` | L1, L2, L5 açık | İşletmenin gerçekten verebildiği taahhütler (L1 ekiple paylaşım, L2 özel kanala davet, L5 yeniden görüşme dileği) |

### 5.2 Taslak kuralları (`draftRules`)

Analist her kategoriyi 0–10 puanlar; açık kategoride puan eşiği aşarsa yanıt onaya gider. Sahibine giden durumlar (`FINANCIAL_DISPUTE`→`money_demand`, `REFUND_PROMISE`→`demand`, `ORDER_ISSUE`→`complaint`, `OWNER_INFO`→`question`) ilgili kural açıksa geçerlidir. `ironic_failure` (ironik anlatılan somut aksilik 1–2★ sahibine gitsin) varsayılan kapalıdır.

### 5.3 Akış ayarları (`settings.composer`)

| Alan | Varsayılan | Açıklama |
|---|---|---|
| `legalCheck` / `legalMinConfidence` | `true` / 0.7 | Yasal Denetçi |
| `finalReview` / `reviewRewrites` | `true` / 2 | Son Kontrol |
| `decisionCheck` | `true` | Karar Denetçisi |
| `fastPraise` | `true` | Risksiz övgüde Karar Verici atlanır |
| `recordDrafts` | `true` | **Üretimde `false` yapın** ve belleği yalnızca yanıt yayınlandığında güncelleyin (§6) |

Kesin risk eşikleri: `settings.blockAt` (0–1). Model ve istemler: `settings.roles`.

---

## 6. Bellek

Her işletmenin ayrı belleği vardır (son 50 yanıt + iskeletler + kullanılan hazır yanıtlar). Motor bu bellekle yeni yanıtın önceki yanıtlara benzememesini sağlar.

- `respond()` dönüşündeki `memory`'yi işletme kaydına JSON olarak yazın (birkaç on KB).
- Üretimde `composer.recordDrafts=false` yapın; taslak onaylanıp yayınlandığında belleği güncellemek için `QPL.remember(memory, replyBody, genome)` çağırın (`index.js` → `QPL` dışa açıktır).
- Aynı işletmenin yorumları sırayla işlenmeli (bellek yarışı olmasın). Farklı işletmeler paralel çalışabilir.

---

## 7. Ana sisteme yerleştirme

### 7.1 Önerilen akış

1. **Yorum alma:** Google İşletme Profili API'sinin yorum uç noktalarından yeni yorumları çekin (zamanlanmış görev ya da bildirim). Erişim için Google onayı gerekir.
2. **Kuyruğa koyma:** Her yorum için bir iş kaydı oluşturun (yorum kimliği ile tekilleştirin).
3. **İşleme:** İşçi, işletmenin ayarları ve belleğiyle `respond()` çağırır; sonucu kaydeder.
4. **Karara göre:**
   - `AUTO` → yanıtı platforma gönder (yorum yanıtlama uç noktası), `published` işaretle.
   - `DRAFT_ONLY` / `HOLD_AND_ALERT` → panelde onay kuyruğu; `HOLD_AND_ALERT` için `reviewers`'a bildirim.
   - `REMOVAL_REQUEST` → panelde öneri + platformun bildirme sayfası bağlantısı (`QPL.POLICIES.google.reportUrl`).
   - `BLOCKED` → panelde uyarı.
5. **Sahibin kararı:** onayla / düzenle / reddet. Düzenlenen metni ve kararı saklayın; gerçek başarı ölçüsü budur.
6. **Faturalama:** yayınlanan her yanıtı paket bakiyesinden düşün (engel ve kaldırma önerileri sayılmasın önerisi: rapordaki fiyatlandırma notları).

### 7.2 Önerilen veri modeli

```sql
businesses (id, name, settings_json, memory_json, preset_version, updated_at)
reviews    (id, business_id, platform, external_id UNIQUE, stars, text, language, received_at)
responses  (id, review_id, outcome, reply, reply_body, reasons_json, risk_codes, reviewers,
            legal_json, checker_json, repaired, cost_usd, calls, ms, preset_version,
            status,            -- pending | approved | edited | rejected | published | failed
            owner_text,        -- sahibin düzenlediği metin
            decided_by, decided_at, published_at, created_at)
alerts     (id, response_id, reviewer_type, channel, sent_at, acknowledged_at)
usage      (id, business_id, response_id, units, cost_usd, created_at)   -- faturalama
```

### 7.3 Hız, süre ve maliyet

| Durum | Model çağrısı | Süre (tek yorum) | Maliyet |
|---|---|---|---|
| Yorumsuz 4–5★ (hazır yanıt) | 1–2 | ~7 sn | ~$0.0004 |
| Engel / kaldırma talebi | 3–4 | ~15–40 sn | ~$0.001 |
| Normal yanıt | 6–7 | ~40–60 sn | ~$0.003 |
| Onarım + yeniden karar | 9–13 | ~1–2 dk | ~$0.005–0.009 |

Ortalama yorum başına ~$0.0035–0.0045. OpenRouter yeni hesap sınırı dakikada 20 istek; yorum başına 6–13 çağrı olduğundan tek anahtarla dakikada ~2–3 yorum işlenir. Üretimde: kuyruk + işçi sayısı sınırı + 429 için geri çekilme (motor zaten yapıyor) + daha yüksek sağlayıcı limiti.

---

## 8. Sürümleme ve güncelleme

- İstemler ve kurallar `core/presets.js` ve `core/composer.js` içindedir; `PRESET_VERSION` her istem değişikliğinde artar.
- Ana sistem işletme ayarlarını saklıyorsa, sürüm yükseldiğinde **istemleri (settings.roles.*.system/user) varsayılandan yenileyin**, işletmeye özel alanları (profil, kurallar, bellek) koruyun. `index.js` her `createResponder` çağrısında varsayılanların üzerine yalnızca verdiğiniz alanları yazar; istemleri ayrıca saklamıyorsanız otomatik güncel olur.
- Her yanıtla `preset_version` saklayın; kalite karşılaştırması ve geri dönüş için gerekir.

---

## 9. Test

| Komut | Ne yapar | API |
|---|---|---|
| `npm test` | Birim testleri (sahte model) | Hayır |
| `node entegrasyon/ornek-kullanim.js` | Demo uçtan uca | Hayır |
| `OPENROUTER_API_KEY=… node eval/run.js <set.json> <çıktı.json> [id,id]` | Gerçek modelle; varsayılan dakikada 1 yorum | Evet |
| `OPENROUTER_API_KEY=… node eval/regress.js [--save]` | Set 1+2 (30 yorum) gerileme testi; temel çizgiyle karşılaştırır | Evet |
| `node eval/grade-v30.js <sonuç.json> <puan.json>` | Bağımsız puanlayıcı (Claude Haiku 5.5) | Evet |

Test setleri: `eval/kullanici-set12.json` (işletme sahibinin onayladığı kararlar), `eval/test-dil-{tr,en,de}.json` (30'ar), `eval/test-3tur.json`, `eval/test-rapor25.json`.

---

## 10. Güvenlik ve hukuk

- API anahtarı yalnızca sunucuda; istemciye asla gönderilmez.
- Yorum metni modele “veri” olarak verilir; talimat enjeksiyonu kod ve Analist tarafından yakalanır (`BLOCKED`).
- Kişisel veri: yorumdaki isim, telefon, sağlık bilgisi yanıtta tekrarlanmaz. Yorumların saklanması ve modele gönderilmesi için **KVKK açısından hukuk görüşü alın** (aydınlatma metni, yurt dışına aktarım).
- Kaldırma talepleri otomatik gönderilmez; yalnızca öneridir.

---

## 11. Bilinen sınırlar

- Doğruluk sentetik yorumlarla ölçüldü (son turlarda %92–100); gerçek yorumlarla pilot gerekir.
- Aynı yorumun farklı çalıştırmalarda aynı kararı alma oranı (tutarlılık) ölçülmedi.
- Yorumların yaklaşık dörtte biri onarıma gidiyor (maliyet ve süre artar).
- Kırmızı çizgi kod kuralları Türkçe, İngilizce ve Almanca; diğer dillerde yalnızca modele dayanır.
- Platform politikası yalnızca Google. İmza dile göre değişmez.
- Hazır yanıtlar (yorumsuz puan) Türkçedir.

## 12. Pilot kontrol listesi

- [ ] Google İşletme Profili API erişimi ve yorum çekme/yanıt gönderme
- [ ] Kuyruk + işçi + hız sınırı + hata izleme
- [ ] İşletme başına ayar ve bellek saklama, `recordDrafts=false`
- [ ] Onay paneli (onayla / düzenle / reddet) ve alarm bildirimleri
- [ ] Yalnızca övgü ve yorumsuz puanlar için otomatik yayın (diğerleri onaylı)
- [ ] Sahip kararlarının kaydı ve haftalık doğruluk raporu
- [ ] KVKK görüşü ve aydınlatma metni
- [ ] 300 gerçek yorumda: riskli otomatik yayın 0, düzeltmeden onay ≥ %85
