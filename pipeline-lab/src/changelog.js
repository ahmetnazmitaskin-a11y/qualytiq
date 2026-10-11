// Güncelleme geçmişi: en yeni en üstte. Uygulama açılırken gösterilir.
(function () {
  const QPL = (window.QPL = window.QPL || {});
  QPL.CHANGELOG = [
    { v: '1.0.87', date: '11 Ekim 2026', title: 'Puansız yorumlar, hukuki risk, onarım kaydı', items: [
      'Yalnızca puan verilen 4–5★ yorumlar ayrı yoldan gider: sadece Analist çalışır, 50 hazır yanıttan bellekte son kullanılmamış olan otomatik yayınlanır.',
      'Yalnızca puan verilen 1–3★ yorumlara Yazar olay uydurmadan kısa bir yanıt yazar.',
      'Tüketici hakem heyeti, avukat, ihtarname, dava gibi başlatılmış hukuki işlemler artık doğrudan engellenir.',
      'Onarıma giden her yorum "Onarım kaydı" sayfasına kaydedilir; JSON olarak indirilebilir.',
      'Açılışta güncelleme geçmişi gösterilir.',
    ] },
    { v: '1.0.84', date: '11 Ekim 2026', title: 'Sürüm numarası', items: [
      'Her derleme yeni sürüm numarası alır; dosya adında ve sol alt köşede görünür.',
      'Akış şeması yeniden düzenlendi: oklar kesişmez, Yasal Denetçi ve tüm sonuçlar şemada.',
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
