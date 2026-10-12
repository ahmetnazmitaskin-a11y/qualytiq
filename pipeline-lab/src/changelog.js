// Güncelleme geçmişi: en yeni en üstte. Uygulama açılırken gösterilir.
// En yeni kaydın sürümü v: 'auto' yazılır; Windows derlemesi bunu derleme numarasıyla değiştirir.
// Yeni kayıt eklerken önceki 'auto' kaydına sürüm sayfasındaki son derleme numarası yazılır.
(function () {
  const QPL = (window.QPL = window.QPL || {});
  QPL.CHANGELOG = [
    { v: 'auto', date: '11 Ekim 2026', title: 'Çok dilli destek ve test sonrası düzeltmeler', items: [
      '20 dil tanınır ve yorumun dilinde yanıtlanır: Türkçe, İngilizce, Almanca, Rusça, Ukraynaca, Arapça, Farsça, Fransızca, Felemenkçe, İspanyolca, İtalyanca, Portekizce, Lehçe, Azerbaycanca, Yunanca, İbranice, Gürcüce, Çince, Japonca, Korece.',
      'Kırmızı çizgiler (zehirlenme, hukuki işlem, tehdit) ve sahibine giden durumlar (kusurlu ürün, teslim edilmeyen sipariş) İngilizce ve Almanca yorumlarda da kodla yakalanır.',
      'Karar Denetçisi daha temkinli bir sonuç önerir ve Karar Verici kararını korursa yanıt otomatik yayınlanmaz, onaya gider.',
      'İstenenden farklı hizmet sonucu (saç, kaş…) 1–2★ yorumlarda şikâyet puanından bağımsız olarak sahibine gider.',
      'Kirli masa veya çatal-bıçak hijyen şikâyetidir, gıda güvenliği sayılmaz.',
      'Empati cümlesi sonucu işletmeye bağlamaz ("ziyaretinizi bozdu" yazılmaz); bu, onarımların en sık sebebiydi.',
      'İngilizce ve Almanca yanıtlarda "refund request" gibi talebi kanala yönlendiren ifadeler vaat sayılmaz; tekrar kilidi diğer dillerde gereksiz alarm vermez.',
      'Gelişmiş ayarlarda Yasal Denetçi, Son Kontrol ve Karar Denetçisi ayrı ayrı açılıp kapatılabilir.',
      'Kör Denetçi, "ekibimizle paylaşıyoruz" ve özel kanala davet cümlelerini her dilde onaylı sayar (Almanca/İngilizce yanıtlarda gereksiz onarımlar azaldı).',
      'Karar Denetçisi onaylı ifadelere itiraz etmez, yalnızca kararı değerlendirir; önerisi mevcut kararla aynıysa itiraz sayılmaz.',
      '"You\'re seeking a refund" gibi müşterinin talebini aktaran cümleler vaat sayılmaz.',
      'Hiçbir dilde "yorumunuzda … belirtmişsiniz" gibi özetleyen açılış kurulmaz.',
      'Ana sisteme entegrasyon paketi: Node.js arayüzü (createResponder / respond), örnek HTTP servisi (kuyruk, hız sınırı, isteğe bağlı erişim anahtarı), örnek istek/yanıt, Türkçe entegrasyon kılavuzu; sürüm sayfasında qualytiq-yanit-motoru.zip.',
      'Karar Denetçisi, yanıttaki çalışma saati gibi bilgi bankası bilgilerini doğrulanmamış saymaz (cevaplanan sorular gereksiz yere onaya düşmüyordu).',
      '"Kabul edilemez", "farkındayız", "personel iletişimi" gibi kusur kabulü ve resmi ifadeler kesin yasak; kullanılırsa yanıt onarılır.',
      'Şikâyette dolgu yerine değişen empati cümleleri; sahibine giden şikâyetlerde de en az 4 cümle.',
      '"Siparişimizi almadılar" gibi bekleme şikâyetleri yanlış ürün sayılmaz; yanlış, eksik ya da gelmeyen sipariş sahibine gitmeye devam eder.',
      'Duş basıncı, oda ısısı, yatak gibi konfor eksiklerinde özür dilenmez.',
      'Bir hazır yanıttaki gerçekleşmemiş "ekibimizle hemen paylaştık" ifadesi kaldırıldı.',
    ] },
    { v: '1.0.100', date: '11 Ekim 2026', title: 'Karar Denetçisi, daha uzun yanıtlar, güvenlik ve dil düzeltmeleri', items: [
      'Yeni son katman Karar Denetçisi (düşük düşünme seviyesinde Luna): yayın kararı çıktıktan sonra yalnızca yorumu, yanıtı ve kararı görür; mantıksız bulursa gerekçesiyle Karar Verici\'ye geri gönderir, Karar Verici bir kez daha karar verir. Kırmızı çizgiler ve sahibine giden durumlar gevşemez. Şemada 8 numara.',
      'Yanıtlar 4–6 cümle; müşterinin deneyimine dönük sıcak bir cümle eklenir. "Ekibimizle paylaşıyoruz" yalnızca gerektiğinde ve davet yoksa yazılır; davet olan yanıtta kodla silinir.',
      'Türkçe karakter kullanılmadan yazılmış yorumlarda ("hastaneye kaldirildik", "tuketici hakem", "dukkaninizi yakacagim") kırmızı çizgiler artık yakalanır.',
      'Küfürlü ama gerçek şikâyet yanıtsız kalmaz: taslak yazılır, kaldırma talebi ayrıca önerilir.',
      'Yorum dili koddan tespit edilir (İngilizce, Almanca, Rusça, Arapça…); yanıt dili yanlışsa kilit yakalar. Rusça, Arapça, Fransızca, Felemenkçe yanıt dillerine eklendi.',
      'Ürün kalitesi şikâyeti yalnızca kusur varsa (kırık, bozuk, yanık izi, yanlış ürün) sahibine gider; lezzet ve sıcaklık şikâyeti gitmez. Teslim edilmeyen her türlü sipariş/eşya ("halı hâlâ teslim edilmedi") sahibine gider.',
      'Yanlış alarmlar giderildi: "glutensiz seçeneğiniz var mı?" gıda güvenliği değil; eşyadaki yanık izi yaralanma değil; şikâyet cümlesindeki "sıcak su", "… ile ilgili" övgü tekrarı değil; "iade sürecinde yanıt alamamanız" vaat değil.',
      'Kilit cümle silerken yanıt ilk turda en az cümle sayısının altına inmez; onarıma gider.',
      'E-ticaret ve online işletmeler için mekân ifadesi içermeyen 50 hazır yanıt; açılış, davet ve kapanış kalıp havuzları genişletildi; şikâyette "güzel sözleriniz" açılışı önerilmez.',
      '"Kabul edilemez", "farkındayız" gibi kusur kabulü ifadeleri yasak.',
      'İşletme ayarlarında yeni kural: ironik anlatılan somut aksilik 1–2★ sahibine gitsin (varsayılan kapalı, sizin kararınız).',
      'Güncelleme geçmişinin en yeni kaydı sürüm numarasını derleme sırasında otomatik alır.',
    ] },
    { v: '1.0.96', date: '11 Ekim 2026', title: 'Tekrar temizliği, özür sınırı, gerileme testi', items: [
      'Yanıtta ikinci kez geçen yeniden görüşme dileği ya da "ekibimizle paylaşıyoruz" cümlesi kodla silinir.',
      'Özür yalnızca işletmenin hatası olan somut aksilikte; kalabalık, öznel fiyat ve ortam beklentisinde "ekibimizle paylaşıyoruz" denir.',
      'Onarımdan sonra da kalan yeniden anlatım, zorunlu olmayan cümledeyse silinir; yanıt gereksiz yere taslağa düşmez.',
      'Karar Verici\'nin engel önerisini bekletmeye çeviren kural geri alındı: sizin Set 2 kararınıza göre masaj sonrası morluk gibi yaralanmalar engellenir.',
      'İronik övgüyle anlatılan aksiliği sahibine gönderen kural geri alındı: sizin Set 2 kararınıza göre (araç yıkama) ironi, sahibinin işlem yapması gereken bir talep yoksa otomatik yayınlanır.',
      'Kalıp kapanış temizliği yanıtı en az cümle sayısının (3) altına indirmez.',
      'Analist Türkçe bir yorumun dilini yanlış etiketlese bile yanıt Türkçe yazılır (bir testte yanıt İngilizce çıkmıştı).',
      'Set 1+2 (30 yorum) gerileme testinin temel çizgisi kaydedildi; sonraki değişikliklerde bozulan eski doğrular otomatik listelenir.',
    ] },
    { v: '1.0.91', date: '11 Ekim 2026', title: '5×5 gerçek test sonrası düzeltmeler', items: [
      '"İade talebinizle ilgili bize … yazabilirsiniz" gibi talebi yalnızca anıp özel kanala yönlendiren cümle artık vaat sayılmaz; gereksiz onarım kalktı. Gerçek vaatler ("değerlendireceğiz", "iade yapılacak") yine yakalanır.',
      'Tekrar kilidi birden çok şikâyet konusunda eşiği büyütür; "akşam yoğunluğu ve soyunma odası" gibi iki konuyu adıyla anmak artık yeniden anlatım sayılmaz.',
      '"Teslim edildi görünüyor ama ulaşmadı" gibi teslim edilmeyen siparişler kodla yakalanıp sahibine gider.',
      'Kaldırılabilir yorumda tehdit, sağlık ya da hukuki risk de varsa işletme ayrıca uyarılır ("dükkanınızı yıkarım" artık tehdit sayılır).',
      'Dış etkenler (çevre gürültüsü, trafik, hava) için özür dilenmez; "çalışan iletişimi", "fiyat algısı", "… bilgilendirmesi" gibi resmi adlar yasak; somut aksilikte "üzüldük" özrün yerini tutmaz.',
      'Yorumsuz düşük puana "puanınız için" değil "değerlendirmeniz için" teşekkür edilir.',
    ] },
    { v: '1.0.88', date: '11 Ekim 2026', title: 'Güvenlik ve doğruluk düzeltmeleri', items: [
      'Zehirlenme, acile gitme, ambulans, alerjik şok gibi akut sağlık olayları ve şiddet tehditleri artık Analist kaçırsa bile kodla engellenir (hukuki işlemle aynı yöntem).',
      'Hazır yanıtlar ayrı listede tutulur: Yazar\'ın yanıtlarını bellekten itmez, "teşekkür ederiz" gibi temel ifadeleri yıpranmış saydırmaz.',
      'İronik övgüyle anlatılan somut aksilik (bozuk klima, ezik kutu) 1–2★\'da sahibine alarmla bekletilir.',
      'Kritik riskte Karar Verici\'nin engel önerisi artık yorumu tamamen engellemez; güvenli alındı yanıtıyla bekletilir.',
      'İade hakkında bilgi sormak ve "arayıp bilgi verseler" gibi dilekler artık talep sayılmaz.',
      'Yasal Denetçi önce kısa bir politika özetiyle ön eleme yapar; 26 bin karakterlik tam politika yalnızca şüpheli yorumlarda okunur.',
      'Yalnızca puan verilen 1–3★ yorumlarda Analist ve Son Kontrol çalışmaz; Yazar kısa yanıtı yazar, Kör Denetçi kontrol eder.',
      'Bellek işletme başına ayrıldı; farklı işletmelerin yanıtları birbirini etkilemez.',
      'Puanlayıcı artık farklı model ailesinden (Claude Haiku 5.5); kendi yazdığını puanlama yanlılığı azalır.',
      'Gerileme testi: istem değişikliğinden sonra Set 1+2 otomatik çalıştırılır, bozulan eski doğrular listelenir.',
    ] },
    { v: '1.0.87', date: '11 Ekim 2026', title: 'Güncelleme ekranında sürüm işareti', items: [
      'Güncelleme geçmişinde kullandığınız sürüm mavi çizgiyle işaretlenir ve tam sürüm numarası yazılır.',
      'İşlevsel bir değişiklik yok; yalnızca bu ekranın düzeltmesi.',
    ] },
    { v: '1.0.86', date: '11 Ekim 2026', title: 'İstem güncellemesinin mevcut kurulumlara ulaşması', items: [
      'Ayar sürümü 40\'tan 41\'e çıktı: daha önce kurulmuş uygulamalar Analist\'in hukuki işlem kuralını ve Yazar\'ın yorumsuz puan kuralını ilk açılışta otomatik alır.',
      'Bu olmadan 1.0.85\'teki istem değişiklikleri yalnızca yeni kurulumlarda geçerli olurdu.',
    ] },
    { v: '1.0.85', date: '11 Ekim 2026', title: 'Puansız yorumlar, hukuki risk, onarım kaydı', items: [
      'Yalnızca puan verilen 4–5★ yorumlar ayrı yoldan gider: sadece Analist çalışır, 50 hazır yanıttan son kullanılmamış olan otomatik yayınlanır. Şemada 1a\'dan çıkan ayrı ok.',
      'Yalnızca puan verilen 1–3★ yorumlara Yazar olay uydurmadan kısa yanıt yazar; yorumsuzda Yasal Denetçi çalışmaz.',
      'Tüketici hakem heyeti, avukat, ihtarname, dava gibi başlatılmış hukuki işlemler doğrudan engellenir ("Avukat arkadaşımla geldik" gibi masum cümleler tetiklemez).',
      'Onarıma giden her yorum "Onarım kaydı" sayfasına kaydedilir: sebep, önce/sonra metni, sonuç; JSON indirilebilir.',
      'Uygulama açılırken güncelleme geçmişi gösterilir; menüde "Güncellemeler" sayfası.',
    ] },
    { v: '1.0.84', date: '11 Ekim 2026', title: 'Sürüm numarası ve şema', items: [
      'Her derleme otomatik yeni sürüm numarası alır (1.0.<derleme no>); dosya adında ve sol alt köşede görünür. 0.9.x\'ten 1.0.84\'e atlama bu yüzden: numara o güne kadarki derleme sayısından gelir, arada yayınlanmış başka sürüm yok.',
      'Sürüm sayfasında yalnızca son kurulum dosyası ve her zaman en yenisini veren sabit adlı bir kopya tutulur.',
      'Akış şeması yeniden SVG şema oldu: ana hat ortada yukarıdan aşağı, erken çıkışlar ve döngüler sağda, hiçbir ok kesişmez.',
    ] },
    { v: '0.9.10', date: '11 Ekim 2026', title: 'Akış şemasında mantık düzeltmeleri', items: [
      'Yasal Denetçi şemada hiçbir yere bağlı değildi; Analist\'in yanına, aynı anda çalışan adım olarak bağlandı.',
      'Eksik sonuçlar eklendi: "Beklet ve uyar" ve "Kaldırma talebi".',
      'Sahibine giden yorumlarda (iade vb.) sonuç kartı yanlışlıkla "yalnızca kısa alındı taslağı" diyordu; artık "yanıt hazır, sahibi onaylayınca yayınlanır" diyor.',
      '"Beklet ve uyar" ile "Yanıt yok" aynı kırmızıdaydı; "Yanıt yok" koyu gri, "Kaldırma talebi" mor oldu.',
    ] },
    { v: '0.9.9', date: '11 Ekim 2026', title: 'Yasal Denetçi', items: [
      'Analist ile aynı anda çalışır; yorumu Google içerik politikasına göre inceler.',
      'Açık ihlalde yanıt yazılmaz, "Kaldırma talep edilebilir" denir.',
    ] },
    { v: '0.9.8', date: '11 Ekim 2026', title: '100 yorumluk test sonrası düzeltmeler', items: [
      'Müşterinin hikâyesini yeniden anlatma kilidi, tek özür kuralı.',
      'Son Kontrol yalnızca ciddi sorunda yeniden yazdırır.',
      'İade talepleri kısaca anılıp özel kanala yönlendirilir.',
    ] },
    { v: '0.9.7', date: '11 Ekim 2026', title: 'Daha dolgun ve çeşitli yanıtlar', items: [
      '3–5 cümlelik yanıtlar, kullanıcı örneklerinden kısa Yazar istemi.',
      'Açılış, övgü, davet ve kapanış için farklı kalıplar; son yanıtlarda kullanılanlar tekrarlanmaz.',
      'Güvenli alındı yanıtı özürsüz ve ayrıntısız; zaman aşımı ve ağ hatalarında yeniden deneme.',
    ] },
    { v: '0.9.6', date: '10–11 Ekim 2026', title: 'İşletme sahibi politikası', items: [
      'İade, ücret itirazı, yanlış ürün, teslim edilmeyen sipariş ve bilgi bankasında olmayan sorular sahibine alarmla bekletilir.',
      'İşletmenin sesi ("havuzumuz"), övgü sıfatlarını tekrar etmeme ve soruları cevapsız bırakmama kilitleri.',
    ] },
    { v: '0.9.5', date: '10 Ekim 2026', title: 'Değerlendirme paneli', items: [
      'Tek tuşla 20 yorum, beğen/beğenme, not ve beklenen karar.',
      'Setleri yeniden cevaplatıp turları karşılaştırma; JSON/CSV indirme.',
    ] },
    { v: '0.9.4', date: '10 Ekim 2026', title: 'Son Kontrol katmanı', items: [
      'Seçilen yanıtı yayından önce bir model daha okur; gerekirse en fazla 2 kez yeniden yazdırır.',
      'Puanlayıcı ölçütleri sürümlendi.',
    ] },
    { v: '0.9.3', date: '10 Ekim 2026', title: 'Kısa ve ilkeye dayalı istemler', items: [
      'Yazar istemi 11.400 karakterden 2.600 karaktere, Analist 10.000 karakterden 2.500 karaktere indi.',
      'Kritik riskler için "Beklet ve uyar" sonucu ve güvenli alındı yanıtı.',
    ] },
    { v: '0.9.2', date: '10 Ekim 2026', title: 'Talep ve soru yönetimi', items: [
      'Yazar talepleri ne kabul eder ne reddeder; "Taahhüt talebi" taslak kuralı.',
      'Bilgi bankasından cevaplanan sorular taslağa düşürmez.',
    ] },
    { v: '0.9.1', date: '9–10 Ekim 2026', title: 'Türkçe istemler ve on tur iyileştirme', items: [
      'Dört rolün istemi Türkçeleştirildi ve kısaltıldı.',
      'Kalıp ifadeler, kusur kabulü ve gereksiz tekrarlar azaltıldı.',
    ] },
    { v: '0.9.0', date: '9 Ekim 2026', title: 'OpenRouter ve toplu test', items: [
      'OpenRouter desteği, Tam Luna profili.',
      'Toplu test ve hız sınırında otomatik yeniden deneme.',
    ] },
    { v: '0.8', date: '7 Ekim 2026', title: 'Daha az onarım ve taslak', items: [
      'Ayarlanabilir taslak kuralları; 200 yorumluk testle on bir tur düzeltme.',
      'Karar Verici yanıtı zayıf bulursa gerekçesiyle bir kez onarılır.',
    ] },
    { v: '0.5–0.7', date: '5 Ekim 2026', title: 'Kompozisyon Motoru', items: [
      'Analist → Brif → Yazar → kilitler → Kör Denetçi ve Karar Verici akışı.',
      'Hızlandırma, tek yanıt ve paket maliyetleri.',
    ] },
    { v: '0.1–0.4', date: '5 Ekim 2026', title: 'İlk sürüm', items: [
      'Masaüstü uygulaması, açık tema, sade arayüz ve Windows derlemesi.',
      'GPT-6 modelleri ve son kararı veren model.',
    ] },
  ];
})();
