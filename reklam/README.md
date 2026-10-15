# Qualytiq — Reklam Filmi

42 saniyelik, 16:9 (yatay), 4K/60 fps, Türkçe 2D hareketli grafik reklam filmi. Görüntü kodla üretilir; her kare zamanın saf bir fonksiyonudur, bu yüzden tarayıcıdaki önizleme ile 4K çıktı birebir aynıdır. Müzik, CC0 (kamu malı) bir parçanın filme göre yeniden yapılandırılmış hâlidir; atıf gerekmez. Görsel vurgular müziğin 120 BPM vuruşlarına oturur. Görsel dil, aydınlık SaaS lansman filmlerinden (cam kartlar, mor ışıltılar, imleç etkileşimleri, parlak yapay zekâ yıldızı) ilham alır ve baştan sona mor-beyazdır.

Müzik lisansı ve düzenleme ayrıntıları: [`muzik-kaynak/KAYNAKLAR.md`](muzik-kaynak/KAYNAKLAR.md).

| Dosya | İşlev |
|---|---|
| `film.js` | Animasyon motoru ve altı sahne (tuval 2D, mantıksal 1920×1080); Qualytiq logosu vektör olarak burada |
| `index.html` | Oynatıcı: tarayıcıda gerçek zamanlı önizleme (boşluk tuşu, zaman çubuğu) |
| `ses.js` | Müzik düzenlemesi (kesme, süzgeç, pompa) + ses efektleri, yankı, sınırlayıcı → `cikti/muzik.wav` (-14 LUFS) |
| `render.js` | Başsız Chromium ile kare kare çıktı + ffmpeg kodlama ve ses birleştirme |
| `muzik-kaynak/` | Kaynak müzik dosyaları ve lisans/atıf bilgisi |
| `fonts/` | Inter / Inter Display (SIL OFL 1.1, bkz. `fonts/OFL.txt`) |

## Üretim

```bash
cd reklam
node ses.js                        # 1) ses: cikti/muzik.wav
node render.js                     # 2) görüntü: cikti/qualytiq-reklam-4k60.mp4 (3840×2160, 60 fps, sesli)
node render.js --scale 1           #    1080p sürüm
node render.js --stills 7,18.8,40  #    seçili anların PNG kareleri
```

Gereken: Node 18+, Playwright (Chromium) ve ffmpeg. 4 çekirdekte 4K çıktı yaklaşık 7–8 dakika sürer.

Önizleme için klasörü bir HTTP sunucusuyla açın (`npx http-server reklam`), çünkü yazı tipleri `file://` üzerinden yüklenmez. Oynatıcı sesi `muzik.m4a` dosyasından çalar; `ses.js` değişirse yeniden üretin:
`ffmpeg -i cikti/muzik.wav -c:a aac -b:a 256k muzik.m4a`

## Anlatı ve zamanlama

| Süre | Sahne | Müzik | Ekrandaki metin |
|---|---|---|---|
| 0–7 | **Sorun** — aydınlık zemin, tek bildirim, sonra onlarca; araya olumsuz yorumlar girer, kamera fırtınanın içinden geçer | boğuk giriş açılarak yükselir, donma anında kesilir | YENİ BİR YORUM. · SONRA BİRİ DAHA. · VE BİRİ DAHA... |
| 7–14 | **Sonuçlar** — ani durma, derin mor zemin, tek yanıtsız olumsuz yorum; yazı parçacıklara ayrılıp yeniden birleşir; kopuk platform pencereleri uzaklaşır | 7–10,5 yalnız ses tasarımı; 10,5'te boğuk ve pompalanan ritim | AMA CEVAPLANMAYAN HER YORUM... · KAÇIRILAN BİR FIRSAT. · DAĞINIK PLATFORMLAR. · ZAMAN KAYBI. · KAÇIRILAN FIRSATLAR. |
| 14–16,7 | **Dönüm noktası** — sessizlik, ekranı geçen mor ışık cümleyi yazar, mor geometrik şekil belirir | sessizlik → süzgeç açılmaya başlar | YORUMLARINIZI YÖNETMEK ZOR OLMAMALI. |
| 16,7–25 | **Qualytiq** — şekil parlak mor Qualytiq düğümüne dönüşür ve logo çizilir; dört kaynaktan gelen yorumlar tek düzenli akışa girer; bir yorum yanıt boru hattından geçer: Anlama → Yazım (parlak yapay zekâ yıldızı, 3 aday) → Kilitler → Denetim → Onay; imleç "Onayla ve gönder"e tıklar | 17,0'da müzik tam açılır | TÜM YORUMLARINIZ. · TEK PLATFORMDA. · YAPAY ZEKÂ DESTEKLİ YANITLAR. |
| 25–34 | **Dönüşüm** — kaos derin mor zeminde geri döner ama bildirimler mor hatlarla Qualytiq'e akar; aydınlığa açılış; kartlar ızgaraya oturur, hepsi yanıtlanır, düzenli bir yığına toplanır; imleç "Onayla ve yayınla"ya tıklar | süzgeç yükselişi → 28,0'da düşüş | DÜZENLİ. · HIZLI. · KONTROL SİZDE. |
| 34–42 | **Marka** — beyaz zemin; mor ışık çizgisi Q halkasını başlatır, çubuk iner; slogan; marka adı; tek mor ışık süpürmesi, sonra sabit son kare | parçanın gerçek kapanışı + ses logosu | YORUMLARINIZI YÖNETMENİN DAHA AKILLI YOLU. · QUALYTIQ · DAHA AKILLI YORUM YÖNETİMİ. |

## Tasarım kuralları

- Renkler: baştan sona mor ve beyaz. Aydınlık sahneler lavanta-beyaz zemin, koyu sahneler derin mor (`#170638`), ana vurgu koyu mor `#3B1180`, parlak öğelerde mor degrade. Kırmızı yalnızca yanıtsız yorum vurgusunda, ince.
- Logo: yüklenen Qualytiq "Q" logosundan ölçülüp birebir vektör olarak yeniden çizildi (`qLogo` — açık halka, sağ altta 45° kesik, 45° çubuk); 4K'da keskin kalır.
- Tam panel/pano görüntüsü kullanılmaz; ürün, gerçek yanıt akışının (Pipeline Lab'deki Kompozisyon Motoru) sadeleştirilmiş animasyonu ve tek tek tasarlanmış yorum/yanıt kartlarıyla anlatılır.
- Platform simgeleri nötrdür (harita iğnesi, konuşma balonu, alışveriş çantası, küre); marka adı, entegrasyon adı ya da performans istatistiği yoktur.
- Yazı: Inter Display Bold/ExtraBold, büyük boyutlarda sıkı harf aralığı; arayüz öğelerinde Inter.

## Ses

Müzik, Holizna'nın CC0 (kamu malı) "Happy Dance" parçasının filme göre yeniden yapılandırılmış hâlidir (ayrıntılar `muzik-kaynak/KAYNAKLAR.md`). Parça 120 BPM; film ızgarası da 120 BPM olduğundan her kelime ve geçiş vuruşa düşer. Sorun bölümünde müzik süzgeçle boğulur, çözümde açılır; 28. saniyedeki düşüş DJ tarzı bir süzgeç yükselişiyle gelir. Üstteki efektler ve ses logosu parçanın La majör anahtarına göre ayarlıdır.

## Logo animasyonları (açılış ve kapanış)

Tam logo üzerine iki ayrı animasyon: açık gri zeminde (#F7F7F7) siyah "Qualytiq" yazısı, Q'nun çapraz çubuğu mor (`#5A2DD0`; orijinal logodaki mavinin yerine).

| Dosya | Süre | Akış |
|---|---|---|
| `cikti/logo/qualytiq-logo-acilis-4k60.mp4` | 5 sn | Mor bir ışık noktası tutuşur → kuyruklu yıldız siyah halkayı çizerek döner → mor çubuk ışık bıçağı gibi çaprazdan çakar (şok dalgası, kıvılcımlar) → Q yerine geçerken "ualytiq" harfleri Q'nun içinden zincir gibi açılır → kelimenin üzerinden mor parıltı geçer |
| `cikti/logo/qualytiq-logo-kapanis-4k60.mp4` | 6,2 sn | Mor yörünge çizgileri → halka dokuz parçadan saat yönünde kilitlenir, harfler tabandan yükselir → çubuk karşı çaprazdan oturur → "DAHA AKILLI YORUM YÖNETİMİ." → parıltı → bekleme → harfler Q'ya geri çekilir, çubuk çıkar, halka geriye sarılıp tek bir mor ışığa iner ve söner |

1080p sürümler aynı klasördedir.

- `logo-vektor.js`: "ualytiq" harfleri yüklenen logodan potrace ile vektöre çevrildi; Q ölçülmüş geometriyle (halka + 45° kesik + çubuk) çizilir, 4K'da keskin kalır.
- `logo.js`: animasyon motoru. `logo.html`: tarayıcı önizlemesi (Açılış/Kapanış düğmeleri).
- `logo-ses.js`: ses tasarımı (sentez; La üzerine kurulu, reklamın müziğiyle aynı anahtar) → `cikti/logo-acilis.wav`, `cikti/logo-kapanis.wav`.

```bash
node logo-ses.js
node render.js --logo acilis
node render.js --logo kapanis
```
