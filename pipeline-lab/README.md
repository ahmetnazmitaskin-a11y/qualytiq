# Qualytiq Pipeline Lab

Qualytiq **Kompozisyon Motoru**'nu OpenAI Luna 6 ile canlı test etmek için masaüstü uygulaması. "Qualytiq · Kompozisyon Motoru" belgesindeki sistemin çalışan hâlidir: vaat, aynılık ve sorunu tekrar etme sorunlarını kilitlerle çözer.

## Kurulum

1. [Node.js 20 veya üstünü](https://nodejs.org) kurun.
2. Bu klasörde bir terminal açın:

```bash
npm install
npm start
```

Açılışta OpenAI API anahtarınız istenir. Anahtar yalnızca bu bilgisayarda, işletim sisteminin şifreli deposunda saklanır ve yalnızca `api.openai.com` adresine gönderilir. Anahtarsız denemek için "demo modu" vardır; bu modda yanıtlar simüle edilir ve para harcanmaz.

### Kurulum dosyası (exe / dmg) üretmek

```bash
npm run dist:win   # Windows'ta çalıştırın → dist/ içinde kurulum .exe
npm run dist:mac   # macOS'ta çalıştırın → dist/ içinde .dmg
```

## Ekranlar

| Ekran | Ne yapar |
| --- | --- |
| **Test** | Yorumu ve yıldızı girin, "Çalıştır"a basın. Akış şeması Kompozisyon Motoru belgesindeki çizimin aynısıdır ve canlı ilerler: çalışan kutu yanıp söner, biten kutuda maliyet ve süre görünür, çalışmayan kutular soluklaşır. Bir kutuya tıklayınca istem, model yanıtı, brif, genomlar ve kilit raporu açılır. Altta sonuç, yanıt, Karar Verici'nin gerekçesi ve üç adayın kilit raporu yer alır. |
| **Bellek** | Yayınlanan yanıtlar ve genomları, otomatik yıpranmış ifadeler ve son açılışlar. Aynı yorumu tekrar çalıştırdığınızda yanıtın farklı çıkmasını bellek sağlar. |
| **İşletme** | Kanal ve imza (kod ekler), Söz Defteri (L1–L5), ton, hitap, ses, özür izni, cümle sayısı, otomatik yayın, yasaklı/zorunlu/kaçınılacak ifadeler, izinli türevler, bilgi bankası. |
| **Modeller ve istemler** | Analist, Yazar (ve Onarım), Kör Denetçi ve Karar Verici için model, düşünme seviyesi ve istemler. Varsayılan: hepsi GPT-6 Luna, en yüksek düşünme (xhigh; desteklenmezse otomatik high). |
| **Gelişmiş** | Model fiyatları, özgünlük eşikleri, platform klişe radarı, kesin risk eşikleri, API ayarları, demo modu. |
| **Geçmiş** | Son 40 çalıştırma, maliyet ve 10.000 yorum tahmini. |

## Kompozisyon Motoru (yorum başına 4 Luna çağrısı)

| Adım | Kim | Ne yapar |
| --- | --- | --- |
| 1 · Analist | Luna 6 | Şikâyetler, müşterinin kelimeleri ve kökleri, nötr adlar, çapalar, talepler, 9 risk. Kesin riskte akış durur (BLOCKED). |
| 2 · Brif Motoru | Kod | Belleğe en uzak 3 genom, Söz Defteri, yankı bütçesi, yıpranmış ifadeler, son açılışlar. |
| 3 · Yazar | Luna 6 | Her genom için bir aday; her cümle eylem etiketli; [[CHANNEL]] koyar, imza yazmaz. |
| 4 · Kod kilitleri | Kod | Söz, Yankı, Özgünlük ve işletme kuralları; zorunlu olmayan ihlalli cümle silinir. |
| 5a · Kör Denetçi | Luna 6 | Yorumu görmeden yalnızca cümleleri okur; onaysız söz, teklif, güvence, kusur kabulü arar. |
| 5b · Karar Verici | Luna 6 | Paralel; adayları 5 ölçütte puanlar ve AUTO / DRAFT_ONLY / BLOCKED kararı verir. |
| 6 · Seçim | Kod | Kilitten ve denetçiden geçen en iyi aday; karar kesin kurallarla birleşir. |
| Onarım | Luna 6 | Hiçbir aday geçmezse bir kez; yalnızca ihlalli cümleler yeniden yazılır. |
| Bellek | Kod | Seçilen yanıt ve genomu kaydedilir. |

Kod: `src/composer.js` (motor ve kilitler), `src/presets.js` (istemler ve varsayılanlar), `src/app.js` (arayüz).

## Önemli notlar

- **Model kimliği ve fiyatlar:** `gpt-6-luna` ve fiyatları doğrulanmadı. Hesabınızda kimlik farklıysa Gelişmiş > Modeller'den değiştirin.
- **Demo modu:** Anahtarsız çalışır; model yanıtları basit şablonlarla simüle edilir, kilitler ve bellek gerçek çalışır.
- `npm test` motoru sahte bir OpenAI sunucusuyla dener: çağrı sırası, kör denetçinin yorumu görmemesi, vaadin yakalanması, bellek ve xhigh geri düşüşü.
