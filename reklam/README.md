# Qualytiq — Reklam Filmi

42 saniyelik, 16:9, 4K/60 fps, Türkçe 2D hareketli grafik reklam filmi. Görüntü ve ses tamamen kodla üretilir; her kare zamanın saf bir fonksiyonudur, bu yüzden tarayıcıdaki önizleme ile 4K çıktı birebir aynıdır.

| Dosya | İşlev |
|---|---|
| `film.js` | Animasyon motoru ve altı sahne (tuval 2D, mantıksal 1920×1080) |
| `index.html` | Oynatıcı: tarayıcıda gerçek zamanlı önizleme (boşluk tuşu, zaman çubuğu) |
| `ses.js` | Müzik ve ses tasarımı: sentez, yankı, yan zincir, sınırlayıcı → `cikti/muzik.wav` |
| `render.js` | Başsız Chromium ile kare kare çıktı + ffmpeg kodlama ve ses birleştirme |
| `fonts/` | Inter / Inter Display (SIL OFL 1.1, bkz. `fonts/OFL.txt`) |

## Üretim

```bash
cd reklam
node ses.js                        # 1) ses: cikti/muzik.wav  (-14 LUFS, gerçek tepe ≤ -1 dBTP)
node render.js                     # 2) görüntü: cikti/qualytiq-reklam-4k60.mp4 (3840×2160, 60 fps, sesli)
node render.js --scale 1           #    1080p sürüm
node render.js --stills 7,18.8,40  #    seçili anların PNG kareleri
```

Gereken: Node 18+, Playwright (Chromium) ve ffmpeg. 4 çekirdekte 4K çıktı yaklaşık 25–30 dakika sürer.

Önizleme için klasörü bir HTTP sunucusuyla açın (`npx http-server reklam`), çünkü yazı tipleri `file://` üzerinden yüklenmez. Oynatıcı sesi `muzik.m4a` dosyasından çalar; `ses.js` değişirse yeniden üretin:
`ffmpeg -i cikti/muzik.wav -c:a aac -b:a 256k muzik.m4a`

## Anlatı ve zamanlama (120 BPM, vuruş = 0,5 sn)

| Süre | Sahne | Ekrandaki metin |
|---|---|---|
| 0–7 | **Sorun** — bembeyaz ekran, tek bildirim, sonra onlarca; araya olumsuz yorumlar girer, kamera fırtınanın içinden geçer | YENİ BİR YORUM. · SONRA BİRİ DAHA. · VE BİRİ DAHA... |
| 7–14 | **Sonuçlar** — ani durma, siyah zemin, tek yanıtsız olumsuz yorum (ince kırmızı vurgu); yazı parçacıklara ayrılıp yeniden birleşir; dört kopuk platform penceresi birbirinden uzaklaşır | AMA CEVAPLANMAYAN HER YORUM... · KAÇIRILAN BİR FIRSAT. · DAĞINIK PLATFORMLAR. · ZAMAN KAYBI. · KAÇIRILAN FIRSATLAR. |
| 14–16,7 | **Dönüm noktası** — beyaz sessizlik, ekranı geçen mor ışık cümleyi yazar, mor geometrik şekil belirir | YORUMLARINIZI YÖNETMEK ZOR OLMAMALI. |
| 16,7–25 | **Qualytiq** — şekil arayüze dönüşür, platform pencereleri kaynak karolarına yerleşir, yeni yorum gelir, yapay zekâ yanıt önerir, onaylanıp gönderilir | TÜM YORUMLARINIZ. · TEK PLATFORMDA. · YAPAY ZEKÂ DESTEKLİ YANITLAR. |
| 25–34 | **Dönüşüm** — kaos geri döner ama bu kez bildirimler mor hatlarla merkeze akar; siyahtan beyaza açılış; kartlar ızgaraya oturur, hepsi yanıtlanır, panoya toplanır | DÜZENLİ. · HIZLI. · KONTROL SİZDE. |
| 34–42 | **Marka** — mor çizgi merkeze gelir ve logoyu çizer; slogan; marka adı; tek bir mor ışık süpürmesi ve ses logosu, sonra sabit son kare | YORUMLARINIZI YÖNETMENİN DAHA AKILLI YOLU. · QUALYTIQ · DAHA AKILLI YORUM YÖNETİMİ. |

## Tasarım kuralları

- Renkler: beyaz `#FFFFFF`, siyah `#000000`, ana vurgu koyu mor `#3B1180` (mavi kullanılmaz). Kırmızı yalnızca yanıtsız yorum vurgusunda, ince.
- Yazı: Inter Display Bold/ExtraBold, büyük boyutlarda sıkı harf aralığı; arayüzde Inter.
- Platform simgeleri nötrdür (harita iğnesi, konuşma balonu, alışveriş çantası, küre); hiçbir marka, entegrasyon adı ya da performans istatistiği gösterilmez.
- Arayüzdeki iş akışı ürünün gerçek akışını izler: yapay zekâ yanıt önerir, insan onaylayıp gönderir.

## Ses

Tamamı sentez: bildirim zilleri (olumlular La minör pentatonikte parlak, olumsuzlar boğuk), alt nabız, yükselen gürültü, 7. saniyede ani durma ve derin vuruş, karanlık uğultu, 14. saniyede tam sessizlik, ışıkla gelen Fa maj9 pad, Fa–Do–Lam–Sol akorlarıyla ilerleyen minimal elektronik ritim, 28. saniyede düşüş, Sol–Do–Mi ses logosu. Kart varış zamanları `film.js`'ten okunur, böylece her bildirim sesi kendi kartıyla aynı karede çalar.
