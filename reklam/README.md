# Qualytiq — Reklam Filmi

43,5 saniyelik, 16:9 (yatay), 4K/60 fps, Türkçe 2D hareketli grafik reklam filmi. Görüntü kodla üretilir; her kare zamanın saf bir fonksiyonudur, bu yüzden tarayıcıdaki önizleme ile 4K çıktı birebir aynıdır. Müzik Kevin MacLeod'un iki CC BY 4.0 parçasından kurgulanmıştır; görsel vurgular müziğin vuruşlarına oturtulmuştur.

**Yayımlarken açıklamaya müzik atfını ekleyin** — metin: [`muzik-kaynak/KAYNAKLAR.md`](muzik-kaynak/KAYNAKLAR.md).

| Dosya | İşlev |
|---|---|
| `film.js` | Animasyon motoru ve altı sahne (tuval 2D, mantıksal 1920×1080); Qualytiq logosu vektör olarak burada |
| `index.html` | Oynatıcı: tarayıcıda gerçek zamanlı önizleme (boşluk tuşu, zaman çubuğu) |
| `ses.js` | Müzik kurgusu + ses efektleri, yankı, sınırlayıcı → `cikti/muzik.wav` (-14 LUFS) |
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
| 0–7 | **Sorun** — beyaz ekran, tek bildirim, sonra onlarca; araya olumsuz yorumlar girer, kamera fırtınanın içinden geçer | "Hiding Your Reality" yükselir, çözülmeden hemen önce kesilir | YENİ BİR YORUM. · SONRA BİRİ DAHA. · VE BİRİ DAHA... |
| 7–14 | **Sonuçlar** — ani durma, siyah zemin, tek yanıtsız olumsuz yorum; yazı parçacıklara ayrılıp yeniden birleşir; kopuk platform pencereleri uzaklaşır | 7–10,5 yalnız ses tasarımı; 10,5'te parçanın büyük girişi | AMA CEVAPLANMAYAN HER YORUM... · KAÇIRILAN BİR FIRSAT. · DAĞINIK PLATFORMLAR. · ZAMAN KAYBI. · KAÇIRILAN FIRSATLAR. |
| 14–16,7 | **Dönüm noktası** — sessizlik, ekranı geçen mor ışık cümleyi yazar, mor geometrik şekil belirir | sessizlik → "At Launch" ışıkla başlar | YORUMLARINIZI YÖNETMEK ZOR OLMAMALI. |
| 16,7–25 | **Qualytiq** — şekil Qualytiq düğümüne dönüşür ve logo çizilir; dört kaynaktan gelen yorumlar tek düzenli akışa girer; bir yorum yanıt boru hattından geçer: Anlama → Yazım (3 aday) → Kilitler → Denetim → Onay; yanıt önerisi onaylanıp gönderilir | "At Launch" | TÜM YORUMLARINIZ. · TEK PLATFORMDA. · YAPAY ZEKÂ DESTEKLİ YANITLAR. |
| 25–35,1 | **Dönüşüm** — kaos geri döner ama bildirimler mor hatlarla Qualytiq'e akar; siyahtan beyaza açılış; kartlar ızgaraya oturur, hepsi yanıtlanır, düzenli bir yığına toplanır | "At Launch" finali | DÜZENLİ. · HIZLI. · KONTROL SİZDE. |
| 35,1–43,5 | **Marka** — lacivert zemin; mor ışık çizgisi Q halkasını başlatır, çubuk iner; slogan; marka adı müziğin son doruğunda; tek mor ışık süpürmesi, sonra sabit son kare | parçanın gerçek kapanışı + ses logosu | YORUMLARINIZI YÖNETMENİN DAHA AKILLI YOLU. · QUALYTIQ · DAHA AKILLI YORUM YÖNETİMİ. |

## Tasarım kuralları

- Renkler: beyaz, siyah, ana vurgu koyu mor `#3B1180`; marka sahnesi logonun kendi lacivert zemini `#0D0F17` üzerinde beyaz logo. Mavi kullanılmaz; kırmızı yalnızca yanıtsız yorum vurgusunda.
- Logo: yüklenen Qualytiq "Q" logosundan ölçülüp birebir vektör olarak yeniden çizildi (`qLogo` — açık halka, sağ altta 45° kesik, 45° çubuk); 4K'da keskin kalır.
- Tam panel/pano görüntüsü kullanılmaz; ürün, gerçek yanıt akışının (Pipeline Lab'deki Kompozisyon Motoru) sadeleştirilmiş animasyonu ve tek tek tasarlanmış yorum/yanıt kartlarıyla anlatılır.
- Platform simgeleri nötrdür (harita iğnesi, konuşma balonu, alışveriş çantası, küre); marka adı, entegrasyon adı ya da performans istatistiği yoktur.
- Yazı: Inter Display Bold/ExtraBold, büyük boyutlarda sıkı harf aralığı; arayüz öğelerinde Inter.

## Ses

Müzik iki parçanın kurgusudur (ayrıntılar `muzik-kaynak/KAYNAKLAR.md`). Kesme noktaları ölçülmüş vuruş ızgarasına ve vurgulara göre seçildi: kaos bölümü 107 BPM, çözüm bölümü 101,3 BPM. Üstteki efektler (bildirim zilleri, çarpmalar, geçişler, kart ve aşama tıkları, ses logosu) her bölümdeki müziğin tonuna göre ayarlanmıştır: Mi♭ minör, Do minör ve Mi majör. Ses logosu, müziğin son Mi majör akoruna oturur.
