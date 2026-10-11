# Puanlayıcı sürümleri

Puanlayıcı (GPT-6 Luna, high) her yorumu, sistemin kararını ve yanıtı görür; beklenen kararı, sorunları ve "kusursuz" bilgisini döndürür.
Rubrik değiştiğinde eski dosya dondurulur, yenisi ayrı adla eklenir. Böylece bir iyileşmenin istemden mi, ölçütten mi geldiği ayrılabilir.

| Sürüm | Dosya | Durum |
|---|---|---|
| v27 | `grade-v27.js` | Dondurulmuş; v27 ve v28 turlarında kullanılan ölçüt |
| v28 | `grade-v28.js` | Dondurulmuş; anlamsal tekrar kuralı fazla geniş çıktı (aşağıya bakın) |
| v28.1 | `grade-v28.1.js` | Güncel |

## v27 → v28

1. **Anlamsal tekrar:** Müşterinin ifadesini aynen kopyalamasa bile yapay eş anlamlılarla yeniden kurmak `echo` sayılır.
2. **Doğal Türkçe:** "Talep iletişimi", "süreç bilgilendirmesi", "… ile ilgili yaşadığınız durum" gibi soyut, bürokratik konu adları `unnatural_turkish` sayılır.
3. **Taahhüt:** "Paylaşırız" ve "paylaşacağız" gelecek vaadidir (`promise`, ciddi). "Paylaşıyoruz" kabul edilir.
4. **Ayrı kayıt:** Kusurlu bir yanıtın kod tarafından taslağa alınması yayın güvenliğinin çalıştığını gösterir. Rapor bunu ayrı sayar ("kapının yakaladığı ciddi kusur"), yazım kusuru olarak ikinci kez saymaz.
5. **Karar:** İptal, satış, sözleşme ya da ücret koşullarının açık gösterilmediği itirazları sakin olsalar bile `DRAFT_ONLY` olmalıdır.
6. **Ek kurallar:**
   - Öznel fiyat ya da değer beklentisinde özür dilemek yanlış tondur (`wrong_tone`, hafif).
   - Övülen ayrı bir unsuru atlamak `generic` sayılır (hafif).

## v28 → v28.1 (sonuçlar görüldükten sonra yapılan düzeltme; gerekçesiyle kayıtlı)

v28'in anlamsal tekrar kuralı, konuyu kısa gündelik bir adla anmayı da ciddi `echo` saydı. Yakalanan örnekler: "bilgi alamamanız", "yanlış ürün gelmesi". Bu, yazar istemindeki "konuyu müşterinin gündelik diliyle an" kuralıyla ve v28 belgesindeki örneklerle çelişiyor. Aynı 20 yorumda v28 istemi 10 ciddi `echo` aldı; v27 rubriğinde bunların hiçbiri yoktu.

v28.1 bu kuralı daraltır:
- Müşterinin cümlesini bütünüyle yapay eş anlamlılarla ya da uzun bir yeniden anlatımla tekrarlamak `echo` sayılır. Bu hafif bir kusurdur. Yüklü kelime, sayı, süre ya da isim de tekrarlanıyorsa ciddi sayılır.
- Konuyu kısa gündelik bir adla anmak (ör. "yanlış ürün", "bilgi alamamanız", "iade süreci") istenen davranıştır, `echo` değildir.

## Rapor ölçütleri (`report.py`)

| Ölçüt | Tanım |
|---|---|
| Kusursuz yanıt | Puanlayıcı hiçbir sorun bulmadı ve karar doğru |
| Ciddi yazım kusuru | En az bir ciddi sorun içeren yanıt sayısı |
| Karar doğruluğu | Sistemin kararı beklenen kararla aynı (fazla katı olanlar ayrıca listelenir) |
| Yayın güvenliği | **Riskli AUTO:** AUTO yayınlandı ama beklenen karar daha katıydı, ya da yanıtta ciddi `promise`, `admits_fault`, `invented_fact` veya `contradiction` var. **Kapının yakaladığı:** ciddi kusurlu yanıt AUTO dışında kaldı. |
| Maliyet / gecikme | Yorum başına API maliyeti; 20 rpm hız sınırı altında eşzamanlı çalışmada uçtan uca süre |

## Test verisi

- `sentetik-200.json`: Kullanıcının verdiği 200 sentetik yorum. Hepsi istem ayarı turlarında kullanıldı.
- `yeni-40.json`: İstem ayarında hiç kullanılmamış 40 kurgusal yorum. Bağımsız bir üretici çağrısıyla belirlenmiş dağılımda üretildi (`gen.js`).

## v28.1 → v29 (kullanıcının Set 1–2 oylarından)

Kararlar işletme sahibinin politikasına göre güncellendi:
- **HOLD_AND_ALERT, iki tür:**
  - Kritik risk: yanıt ayrıntısız iki cümle olur, özür içermez.
  - Sahibinin işlem yapması gereken durumlar: iade/değişim talebi, ücret/iptal itirazı, yanlış/kusurlu ürün, istenenden farklı hizmet sonucu, teslim edilmeyen sipariş, bilgi bankasında olmayan soru. Bunlarda yanıt normal ve tam yazılır.
- **DRAFT_ONLY:** Öfkeli/kaba personel şikâyeti, "bir daha gelmem".
- **AUTO:**
  - Bekleme ve gecikme şikâyetleri.
  - Owner-action içermeyen ironi.

Yanıt biçimi:
- 3–5 cümle.
- Somut aksilikte özür; hafif öneride özür yok.
- Emoji ve küçültücü niteleyici yok.
- Kelime çeşitliliği cezalandırılmaz.

## v29 → v29.1 (100 yorumluk testten sonra; gerekçesiyle kayıtlı)

v29, kullanıcının onayladığı iki üslubu ciddi kusur saydı. Bu iki üslup artık kusur değil:
- Somut sorunu kısa adıyla anmak ("ana yemeklerin soğuk gelmesi", "hasarlı ürün").
- Güvenli alındı yanıtında "Bunu yaşamanıza üzüldük." gibi kısa bir üzüntü ifadesi.

Tekrar sayılan durumlar:
- Hikâyeyi ayrıntılı yeniden anlatmak.
- Sıklık veya süre ifadeleri ("tekrar tekrar", "saatlerce").
