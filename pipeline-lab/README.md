# Qualytiq Pipeline Lab

Qualytiq **Kompozisyon Motoru**'nu OpenRouter üzerinden Claude Haiku 5.5 ve GPT-6 Luna ile canlı test etmek için masaüstü uygulaması. "Qualytiq · Kompozisyon Motoru" belgesindeki sistemin çalışan hâlidir: vaat, aynılık ve sorunu tekrar etme sorunlarını kilitlerle çözer.

## Kurulum

1. [Node.js 20 veya üstünü](https://nodejs.org) kurun.
2. Bu klasörde bir terminal açın:

```bash
npm install
npm start
```

Açılışta OpenRouter API anahtarınız (`sk-or-…`) istenir; Haiku ve Luna aynı anahtarla çalışır. Anahtar yalnızca bu bilgisayarda, işletim sisteminin şifreli deposunda saklanır ve yalnızca `openrouter.ai` adresine gönderilir. (OpenAI'a doğrudan bağlanmak için Gelişmiş > API'de adresi `https://api.openai.com/v1` yapın; Haiku ve batch o zaman çalışmaz.) Anahtarsız denemek için "demo modu" vardır; bu modda yanıtlar simüle edilir ve para harcanmaz.

### Kurulum dosyası (exe / dmg) üretmek

```bash
npm run dist:win   # Windows'ta çalıştırın → dist/ içinde kurulum .exe
npm run dist:mac   # macOS'ta çalıştırın → dist/ içinde .dmg
```

## Ekranlar

| Ekran | Ne yapar |
| --- | --- |
| **Haiku + Luna** | Yanıtı Claude Haiku 5.5 (orta düşünme) yazar ve onarır; Analist, Kör Denetçi ve Karar Verici GPT-6 Luna. Ekran Tam Luna ile aynıdır. |
| **Tam Luna** | Bütün roller GPT-6 Luna. Yorumu ve yıldızı girin, "Çalıştır"a basın. Akış şeması Kompozisyon Motoru belgesindeki çizimin aynısıdır ve canlı ilerler: çalışan kutu yanıp söner, biten kutuda maliyet ve süre görünür, çalışmayan kutular soluklaşır. Bir kutuya tıklayınca istem, model yanıtı, brif, genomlar ve kilit raporu açılır. Altta sonuç, yanıt, Karar Verici'nin gerekçesi ve üç adayın kilit raporu yer alır. |
| **Toplu test** | Birçok yorumu (her satıra bir) bir profilde ya da iki profilde yan yana çalıştırır; yorum başı maliyet, Oto/Taslak/Engel sayıları ve CSV. **Batch modu** çağrıları OpenRouter Batch API'ye toplar: yaklaşık yarı fiyat, her aşama birkaç dakika sürebilir. |
| **Bellek** | Yayınlanan yanıtlar ve genomları, otomatik yıpranmış ifadeler ve son açılışlar. Aynı yorumu tekrar çalıştırdığınızda yanıtın farklı çıkmasını bellek sağlar. |
| **İşletme** | Kanal ve imza (kod ekler), Söz Defteri (L1–L5), ton, hitap, ses, özür izni, cümle sayısı, otomatik yayın, yasaklı/zorunlu/kaçınılacak ifadeler, izinli türevler, bilgi bankası. |
| **Modeller ve istemler** | Analist, Yazar (ve Onarım), Kör Denetçi ve Karar Verici için model, düşünme seviyesi ve istemler (varsayılan: GPT-6 Luna, high). Profiller bölümünde Haiku + Luna profilinin Yazar modeli ve düşünme seviyesi. |
| **Gelişmiş** | Model fiyatları (OpenRouter adı, önbellek ve batch çarpanı dahil), özgünlük eşikleri, platform klişe radarı, kesin risk eşikleri, API ayarları, demo modu. |
| **Geçmiş** | Son 40 çalıştırma, maliyet ve 10.000 yorum tahmini. |

## Kompozisyon Motoru (yorum başına 3–5 model çağrısı)

| Adım | Kim | Ne yapar |
| --- | --- | --- |
| 1 · Analist | Luna 6 | Şikâyetler, müşterinin kelimeleri ve kökleri, nötr adlar, çapalar, talepler, 9 risk. Kesin riskte akış durur (BLOCKED). |
| 2 · Brif Motoru | Kod | Belleğe en uzak 3 genom, Söz Defteri, yankı bütçesi, yıpranmış ifadeler, son açılışlar. |
| 3 · Yazar | Haiku 5.5 veya Luna 6 (profile göre) | Her genom için bir aday; her cümle eylem etiketli; [[CHANNEL]] koyar, imza yazmaz. |
| 4 · Kod kilitleri | Kod | Söz, Yankı, Özgünlük ve işletme kuralları; zorunlu olmayan ihlalli cümle silinir. |
| 5a · Kör Denetçi | Luna 6 | Yorumu görmeden yalnızca cümleleri okur; onaysız söz, teklif, güvence, kusur kabulü arar. |
| 5b · Karar Verici | Luna 6 | Paralel; adayları 5 ölçütte puanlar ve AUTO / DRAFT_ONLY / BLOCKED kararı verir. |
| 6 · Seçim | Kod | Kilitten ve denetçiden geçen en iyi aday; karar kesin kurallarla birleşir. |
| Onarım | Yazar ile aynı model | Hiçbir aday geçmezse bir kez; yalnızca ihlalli cümleler yeniden yazılır. |
| Bellek | Kod | Seçilen yanıt ve genomu kaydedilir. |

Kod: `src/composer.js` (motor ve kilitler), `src/presets.js` (istemler ve varsayılanlar), `src/app.js` (arayüz).

## Önemli notlar

- **Modeller ve fiyatlar:** OpenRouter adları `openai/gpt-6-luna` ve `anthropic/claude-haiku-5.5`; fiyatlar OpenRouter model listesinden alındı (ikisi de 1M token başına $0,10 girdi / $0,50 çıktı, batch yarı fiyat).
- **Maliyeti düşüren ayarlar (kaliteye dokunmadan):** Haiku'nun sabit sistem istemi Anthropic önbelleğine işaretlenir (tekrar eden girdi ~%90 ucuz); OpenAI modelleri sabit önekleri otomatik önbellekler; toplu testte batch modu yaklaşık %50 indirir; risksiz övgüde Karar Verici atlanır.
- **Demo modu:** Anahtarsız çalışır; model yanıtları basit şablonlarla simüle edilir, kilitler ve bellek gerçek çalışır.
- `npm test` motoru sahte bir OpenRouter sunucusuyla dener: çağrı sırası, kör denetçinin yorumu görmemesi, vaadin yakalanması, bellek, xhigh geri düşüşü, Haiku + Luna profili ve batch taşıyıcı.
