# Qualytiq Pipeline Lab

Qualytiq'in AI yorum yanıt şemalarını (pipeline) **OpenAI modelleriyle canlı test etmek, karşılaştırmak ve kişiselleştirmek** için masaüstü uygulaması. "AI Pipeline v2" ve "AI Yanıt Karar Politikası" belgelerindeki tasarımın çalışan hâlidir.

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
| **Test** | Yorumu ve yıldızı girin, şemayı seçin, "Pipeline'dan geçir"e basın. Akış canlı ilerler: çalışan aşama mavi, biten yeşil, atlanan kesikli. Bir aşamaya tıklayınca sağ panelde gönderilen **sistem istemi**, **kullanıcı mesajı**, **ham ve ayrıştırılmış yanıt**, **token** ve **maliyet** görünür. Aynı panelin "Ayarlar" sekmesinden aşamanın modelini, effort'unu, çalışma koşulunu ve istemlerini anında değiştirirsiniz. Altta sonuç (AUTO / DRAFT_ONLY / BLOCKED), gerekçe kodları, maliyet dağılımı ve paket bazında aylık maliyet tahmini yer alır. |
| **Karşılaştır** | Aynı yorumu seçtiğiniz şemaların hepsinden geçirip sonucu, yanıtı, maliyeti ve süreyi yan yana gösterir. |
| **Şemalar** | 5 hazır şemayı düzenleyin veya kendi şemanızı kurun: aşama ekle/sil/sırala, model ve koşul seç, istemleri değiştir, JSON olarak dışa/içe aktar. |
| **İşletme ayarları** | Kişiselleştirme: ton, hitap, uzunluk, teşekkür et, tekrar davet et, özür dile, emoji, imza, yasaklı/zorunlu ifadeler, özel talimat, bilgi bankası, onaylı örnek yanıtlar, otomatik yayın ayarları. Profilin isteme nasıl eklendiği önizlenir. |
| **Gelişmiş ayarlar** | Model kimlikleri ve fiyatları, karar eşikleri, risk sözlüğü, çıktı filtresi, risk matrisi, tüm istemler tek yerde, API seçenekleri. |
| **Geçmiş & maliyet** | Son 60 çalıştırma, toplam harcama, şema bazında ortalama maliyet/süre ve sonuç dağılımı. Bir satıra tıklayınca o çalıştırma Test ekranında yeniden açılır. |

## Hazır 5 şema

| Şema | Fikir |
| --- | --- |
| v2 · Güven Kaskadı + Hafıza | Luna sınıflandırır ve basitleri yazar; tetikleyicide Terra yazar; gri bölgede Sol hakem; otomatik yayından önce Terra bekçisi. (Seçilen mimari) |
| S09 · Her yorumda Terra + riskte Sol | Tek Terra çağrısı analiz eder ve yazar; maliyet Batch fiyatıyla (%50) hesaplanır. |
| S05 · Asimetrik topluluk oylaması | Üç bakış açısı (hukukçu, müşteri hizmetleri, platform) bağımsız risk oyu verir; biri "kritik" derse engellenir. |
| S07 · Çoklu aday + hakem | Terra 1–3 aday yazar, Luna rubrikle en iyisini seçer. |
| S02 · Tek güçlü çağrı | Kıyas için en sade şema. |

## Nasıl çalışır

- Modeller yalnızca **sinyal ve taslak** üretir; **karar koddadır** (`src/engine.js` → `evaluatePolicy`).
- Risk puanları "yapışkandır": bir aşama riski yükseltebilir, düşüremez; yalnızca hakem gerekçeyle düşürebilir.
- Her taslak, kural tabanlı **olgu doğrulama ve çıktı filtresinden** geçer (bilgi bankası dışı sayı/saat, indirim/iade vaadi, bağlantı, telefon, rakip adı, yasaklı ifade, imza). Sorun varsa bir kez yeniden yazdırılır.
- Aşama koşulları: Her zaman, Yükseltildiyse, Gri bölgedeyse, AUTO adayıysa, Taslak varsa, Engellenmediyse… Aşama yalnızca tüm koşulları sağlanırsa çalışır.
- İstemlerde kullanılabilen değişkenler: `{{business}} {{kb}} {{examples}} {{review}} {{stars}} {{signals}} {{analysis}} {{draft}} {{candidates}} {{feedback}} {{draft_rule}} {{n}} {{perspective}}`.
- Çağrılar OpenAI Chat Completions API'sine `response_format: json_schema (strict)` ile gider. Maliyet, yanıttaki `usage` alanından (önbellekli token dahil) ve Ayarlar'daki fiyat tablosundan hesaplanır.

## Önemli notlar

- **Model kimlikleri ve fiyatlar:** Varsayılanlar `gpt-5.6-luna`, `gpt-5.6-terra`, `gpt-5.6-sol` ve GPT-5.6 fiyat tablosudur. Kullanmadan önce OpenAI fiyat sayfasından teyit edin; hesabınızda kimlik farklıysa Gelişmiş ayarlar > Modeller'den değiştirin.
- Bir model `reasoning_effort` parametresini desteklemezse Gelişmiş ayarlar > API'den kapatın.
- Ayarlar, şemalar ve geçmiş bu bilgisayarda yerel olarak saklanır.

## Test

```bash
npm test
```

Sahte bir OpenAI sunucusuyla istek biçimini, JSON şemalarının strict uyumluluğunu, maliyet hesabını ve karar politikasını doğrular; gerçek API çağrılmaz.
