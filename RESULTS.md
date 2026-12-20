# Akış Studio 2.1 · Stüdyo testleri

**18 Aralık 2026** · Linux, Node.js 24.22.3 ve Chromium 156.0.8078.79. Uygulama yerel üretim derlemesinden çalıştırıldı. Tarayıcıların mikrofon izinleri ve cihaz hataları test profilinde simüle edildi.

## Kayıt ve gizlilik

| Deneme | Sonuç |
|---|---|
| Birim testleri ve derleme | 43 test geçti. 72 karelik görsel karşılaştırma eşleşti. Göreli dosya yolları ve 22 statik dosya doğrulandı. |
| İlk kullanım | Hazır projede tek eylemle kayıt başlatılabiliyor. Tarayıcının izin adımı ayrı. Klavyeden başlatma, izin reddi, yeniden deneme, dosya yükleme seçeneği ve son sahneye dönüş kontrol edildi. 320 ve 390 pikselde yatay taşma görülmedi. |
| Mikrofon | Cihaz değişimi, seviye göstergesi, beş saniyelik provayı dinleme, iptal ve mikrofonun serbest kalması geçti. |
| Depolama | Önceki sürümün veritabanı açıldı. Alan tahmini alınamasa da kayıt düğmesi kullanılabildi. Cihaz kopması, parça yazarken kota hatası ve son proje yazma işleminin geri alınması durumlarında önceki ses korundu. Ham veri indirildi. |
| Gizlilik | Kurgu ad yapıştırıldı, geri alındı, yinelendi. Kod içeren riskli yedek, iki satıra bölünmüş ifade ve model isteği engellendi. Hatalı içerik tarayıcı veritabanına veya günlüklere yazılmadı. Düzeltme ve yenilemeden sonra yeni güvenli metin geri geldi. |
| Diğer özellikler | Yerel HTTPS altında `/studio/` yolunda kayıt, kesme, altyazı, yedek ve MP4/WebM denendi. 5,4 sn ses kesme testinde frekans geçişleri doğrulandı. 1080 × 1920, 25,5 sn Shorts ile SRT/VTT ve proje yedeği üretildi. |

## P1 ile birlikte denenenler

- Kayıt sırasında 1 ve 4 tuşlarıyla eklenen iki işaret yenilemeden sonra korundu. Duraklatma sırasında basılan 2 tuşu işaret eklemedi. Cümle yeniden okundu ve 720p MP4 olarak dışa aktarıldı. İki saniyelik kurgu için oynatıcı 2,005 saniye gösterdi. Geri alma eski iki işareti de geri getirdi.
- Teknik soru, hedef izleyici, açılış, kaynak, kod ve terim sözlüğü için metin denetimleri birleştirildi. Örnek bir API yolu ve herkese açık belge adresi kullanılabildi. Yasaklı ad ve erişim bilgisi içeren girişler engellendi.
- Whisper Tiny yerel dosyalarla iki sentetik kayıtta denendi. İngilizce örnek iki altyazıya dönüştü. Türkçe örnekte ikinci cümle atlandı ve uygulama 00:00:02.200 konumunda eksik konuşma uyarısı verdi. Test sırasında ses ve metin harici bir sunucuya gönderilmedi. Bu örnekler bir doğruluk puanı vermez.

## Kayıt kesintisi

Bir dakikalık sanal mikrofon testinde sekme olağan durdurma işlemi yapılmadan kapatıldı. Test, IndexedDB'deki sıralı parçaları SHA-256 ile ham indirmenin karşılık gelen bölümüyle karşılaştırır. Son denemede 60 saniyenin 59,8 saniyesi ve bir diyagram işareti kurtarıldı. Yeni projenin sesi indirilen dosyanın tamamıyla eşleşti. Önceki projenin ses özeti aynı kaldı. İki kesik kayıttan birini kurtarmanın diğerini silmediği ayrıca doğrulandı.

Yoğun işlem yükü altında bir denemede 60 saniyenin yalnızca 52,2 saniyesi çözülebildi. Ham dosyanın son paket zamanı 59,59 saniyeydi ve paket zamanlarında boşluklar vardı. Veritabanına ulaşan verinin tamamı kurtarıldı. Kaynağın üretmediği veya yazılmamış sesi geri getirmek mümkün olmayabilir. Bu bulgudan sonra, duraklatmalar düşüldüğünde kayıt süresi ile çözülen ses arasında bir saniyeden fazla eksik varsa uygulama önceki sesin üzerine yazmadan kurtarma ekranını açıyor. Yapay kısalma testi bu davranışı doğruladı.

## Beş dakikalık ses ve görüntü ölçümü

| Ölçüm | 1. saniye | 299. saniye |
|---|---:|---:|
| Stüdyo önizlemesi | 0 ms | 0 ms |
| 720p MP4, 30 kare/sn | +7 ms | +7 ms |

`npm run test:sync` ile 48 kHz sentetik bir ses akışı MediaRecorder üzerinden kaydedildi. Kayıt duraklatılıp sürdürüldü. İki ses işareti için görüntüye eşzamanlı altyazılar kondu. Sahne üç yerden bölündü ve ortadaki iki bölüm yer değiştirdi. Önizlemede iki işaretin çevresinde Web Audio sinyali ile tuvalde ilk parlak piksel aynı görüntü yenileme döngüsünde örneklendi. 0 ms bu çözünürlükte ayırt edilebilir fark görülmediğini ifade eder. MP4'te FFmpeg ile çözülen ilk yüksek genlikli ses örneği ile işaretin göründüğü ilk kare karşılaştırıldı. Artı değer sesin daha geç geldiğini gösterir. Dört ölçüm de 100 ms sınırının içinde. Fiziksel mikrofon, hoparlör ve ekran gecikmeleri bu ölçüme dahil değildir.

## Gerçek ortamda kalan denemeler

1. Beş yeni katılımcıya ayrı, boş profillerde “Örnek bir sahneyi kendi sesinle kaydet ve dinle” görevini ver. Yönlendirme yapmadan kayıt başlatmaya kadar eylem sayısını, izin bekleme süresini, sesli önizleme zamanını ve takıldıkları adımı yaz. Hedef en az 4/5 kişinin 60 saniye içinde önizlemeye ulaşması.
2. Gerçek mikrofonla masaüstü Chrome ve Edge'de ayrı ayrı beş dakika kaydet. İlk ve son saniyelere yakın görünür bir hareket ve aynı anda bir klik üret. Duraklat, sürdür, sahneleri böl ve ortadaki iki parçayı değiştir. Hem önizlemede hem de MP4'te ses başlangıcı ile ilk görünür işaret arasındaki farkı ölç. Tarayıcı sürümü, ses aygıtı, örnekleme hızı, ölçüm yöntemi ve dört sonucu kaydet. Her mutlak fark için hedef en çok 100 ms.

---


# Akış Studio 2.0 · Test sonuçları

## Hızlı özet

13 birim testi geçti. Chromium 156 üzerinde üretim derlemesiyle yerel HTTPS ve çevrimdışı konuşma tanıma denendi. Sesler sentetiktir. Gerçek mikrofonla beş dakikalık senkron testi ve canlı GitHub Pages doğrulaması [görev listesinde](TASKS.md) açık.

## 04–06 · Ses düzenleme ve altyazılar

- Yerel HTTPS altında /studio/ yolundan açılan editörde simüle edilmiş mikrofonla kayıt alındı, duraklatıldı ve devam ettirildi. Baştan 0,2 sn kırpıldı, 1,6 saniyelik seçim dinlendi. Altyazı eklendi, sahne çoğaltıldı ve silindi. Geri al, yinele, sayfayı yenileme, kart provası ve yedek taşıma çalıştı. Geri yüklemeden sonra süre ve kesim noktası tekrar okundu.
- Seçilen tek sahnenin MP4 dosyasında 48 video karesi, H.264 ve AAC akışlarında 1,600 sn süre ölçüldü. İki sahne birlikte 720p VP9 ve Opus olarak da çıktı. Süre eşitliği kendi başına gerçek cihazda ses senkronunu kanıtlamaz.
- Üç farklı tondan oluşan bir kaydın ilk 0,8 saniyesi kırpıldı. Oluşturulan 5,4 saniyelik MP4 sesinde başlangıçta ve beş saniyelik işleme sınırının iki yanında 880 Hz, son bölümde 220 Hz tonları ±10 Hz toleransla doğrulandı.
- Whisper Tiny çok dilli Q8 modeli, tarayıcıda yerel WASM üzerinden çalıştı. Testler sırasında uygulama başka bir sunucuya istek göndermedi. İngilizce örnek iki altyazıda tam çıktı. Türkçe sentetik kayıttaki iki cümlenin yalnızca ilki tanındı. Yeni ses kontrolü, kalan ses için 00:00:02.200 konumunda uyarı verdi. Bu deneme doğruluk oranı belirlemek için yeterli değil. Kaydı dinle ve eksik metni elle ekle.
- Riskli bağlantı içeren altyazıda uygulama düğmesi engellendi. Düzeltilen metin yedek ve SRT içinde doğrulandı. Sesin içinde geçen her hassas sözcüğün tanınacağı garanti edilemez.

## 07 · Yerel taslak üretiminin maliyeti

Ollama 0.40.23 ile CPU üzerinde, her konu için birer istek yapıldı. Tam ve kısa biçimlerde aynı genel not kullanıldı. Ücretli bir API çağrısı yapılmadı. Süreler donanıma, eşzamanlı video testine ve modelin yüklenmesine bağlıdır. Tokenlar Ollama tarafından döndürülen giriş ve çıkış sayılarının toplamıdır.

| Model ve biçim              | Şema ve gizlilik | Otomatik kalite kontrolü | Giriş | Çıkış | Toplam | Toplam sn |
| --------------------------- | ---------------: | -----------------------: | ----: | ----: | -----: | --------: |
| Qwen3 0.6B tam              |            10/10 |                     0/10 | 1.472 | 4.623 |  6.095 |     381,3 |
| Qwen3 0.6B kısa             |            10/10 |                     2/10 | 1.172 | 1.576 |  2.748 |     118,0 |
| Qwen3 4B kısa, yalnız Redis |              1/1 |                      1/1 |   111 |   215 |    326 |      72,4 |

Kısa biçimde her taslak için modelden beş alan alındı. Üç sahneyi ve beş kartı uygulama oluşturdu. 0.6B ile giriş ve çıkış toplamı %54,9 azaldı. İlk kısa istem denemesinde 2.570 token harcandı ve on taslak da kalite kontrolünden kaldı. Tabloda iyileştirilmiş istemin sonuçları yer alıyor.

Otomatik kontroller son sürümle kayıtlı yanıtlara yeniden uygulandı. Tekrarlanan soru veya yanıtlar, kopyalanan bazı yönergeler ve belirgin İngilizce metinler elendi. Küçük modelin geçen iki yanıtı da teknik açıdan zayıftı. 4B örneğinde gerekçesiz bir hedef oran vardı. Teknik iddiaları yayından önce kontrol et. Model kapalıyken notların şablona taşınması ayrıca test edildi.

| Konu                 | Tam token | Tam sn | Kısa token | Kısa sn |
| -------------------- | --------: | -----: | ---------: | ------: |
| Redis cache-aside    |       611 |   38,1 |        238 |    14,1 |
| API idempotency      |       631 |   36,9 |        279 |    11,2 |
| SQL indeksleri       |       553 |   28,2 |        258 |     9,9 |
| Eventual consistency |       532 |   26,7 |        211 |     7,0 |
| Rate limiting        |       587 |   34,0 |        233 |     7,1 |
| Retry ve backoff     |       682 |   64,2 |        263 |     9,4 |
| Circuit breaker      |       601 |   37,5 |        268 |    10,1 |
| Yük dengeleme        |       693 |   41,6 |        484 |    30,5 |
| Mesaj kuyrukları     |       660 |   39,0 |        266 |    10,0 |
| Optimistic locking   |       545 |   35,0 |        248 |     8,7 |

## 08 · Uzun video ve bellek

30 adet 30 saniyelik sahneden 1920 × 1080 boyutunda, 30 kare/sn hızında sessiz H.264 video üretildi. İlk deneme bilinçli olarak iptal edildi ve aynı hedefe yeniden yazıldı. Tarayıcı videoyu tekrar açtı ve 900 saniyelik süreyi doğruladı.

| Ölçüm                               |            Sonuç |
| ----------------------------------- | ---------------: |
| Kodlanan kare                       |           27.000 |
| Çıktı                               | 537.016.926 bayt |
| Kodlama süresi                      |         560,7 sn |
| Başlangıç ve tepe toplam RSS        |    756 → 970 MiB |
| Ölçülen en yüksek JavaScript yığını |        123,7 MiB |

Tarayıcı süreçlerinin RSS değerleri iki saniyede bir toplandı. Paylaşılan sayfalar birden fazla kez sayılabilir. Eski sürüm ile karşılaştırma yapılmadı. Dosya, tarayıcıya ayrılmış diskteki bir dosya tanıtıcısına 2 MiB parçalarla yazıldı. İşletim sisteminin dosya seçim penceresi denenmedi. Gizli profille yapılan önceki uzun deneme %90 sonrasında depolama kotasına takıldı. Kalıcı profilde test tamamlandı. Uzun sesli projelerde bellek kullanımı değişebilir.

## 09–12 · Günlük prova, Shorts ve Pages

- İki projedeki kartların zaman sırasına girmesi, yanlış cevap sayacı ve aralıklı tekrar test edildi. Tarayıcıda süreli prova başlatıldı ve bir kart tekrar için işaretlendi.
- İstek kotası, yeniden deneme ve devre kesici için altı akış, 25,5 saniyelik 1080 × 1920 MP4 içinde birleştirildi. 765 kare ve 6 altyazı var. Eşlik eden SRT, VTT ve düzenlenebilir proje dışa aktarıldı. Proje yeniden açıldığında altı sahne ve ilk altyazı doğrulandı.
- Üretim paketindeki 22 dosya izin verilen listeye ve göreceli bağlantı denetimine uydu. Tarayıcı testi 320, 390, 1280 ve 1440 piksel genişliklerinde yatay taşma bulmadı. GitHub deposu erişilebilir olmadığı için canlı alan adı ve Pages planı doğrulanamadı.

## S05–S11 · Teknik anlatım ve kurgu

41 birim testi geçti. Chromium 156 üzerinde üretim derlemesiyle her görev için tarayıcı akışı denendi.

- **S05 · Sahne planı:** "Bir kez tıkladım, neden iki sipariş oluştu?" sorusundan beş kart ve iki açılış çıktı. Prova 00:15'te durdu. Açılış değişince gövde sahneleri değişmedi.
- **S06 · İşaretler:** Geri çekilme diyagramı 2, 7,5 ve 12. saniyede işaretlere göre doğru durumu gösterdi. Kayıtta 1 tuşu işaret ekledi. Geri alma ve yedekten geri yükleme işaretleri korudu. 9:16 düzeni doğrulandı.
- **S07 · Kod ve diyagram:** Kod satırı ile düğüm bağlantısı birlikte vurgulandı. Gizli anahtar içeren kod kaydedilmedi. 16:9, 9:16 ve 360 piksel genişlikte çakışma yok.
- **S08 · Altyazı:** Sessiz olmayan ama altyazısız aralık bulundu ve araya satır eklendi. Sözlük önizlemesi ve toplu geri alma çalıştı. **Doğrulanmadı:** Whisper modeli bu ortamda indirilemediği için gerçek Türkçe ve İngilizce tanıma karşılaştırması yapılmadı.
- **S09 · Cümle düzeltme:** Sesten kesme 3 saniye kısalttı ve geri alındı. Yeniden okuma 1,2 saniyelik kayıt ekledi. Sonraki işaret kaydı. Mikrofon izni reddedilince proje değişmedi. **Doğrulanmadı:** Kesimden sonra tarayıcıda MP4 kodlaması yalnızca birim zamanlama testleriyle denendi.
- **S10 · Stil ve okunurluk:** Tüm sahnelere uygulama ve sahneye özel stil çalıştı. 72 karelik parmak izi karşılaştırması `npm run test:frames` ile eşleşti.
- **S11 · Pilot dersler:** Üç pilot ders 180–300 saniye aralığındadır. Bu aralık birim testiyle denetlenir. Örnek veri içeren sahnelerde "SİMÜLASYON · örnek veri" etiketi görünür. Ölçüm paneli oturumu başlattı, tıklamaları saydı ve Markdown raporu indirdi. **Henüz ölçülmedi:** Üretim süresindeki %30 hedefi ve beş izleyiciden dördünün anlaması insanlarla yapılacak oturumlar gerektirir. Bu sonuçlar uydurulmadı. Rapor her satırda örneklem sayısını gösterir ve n < 5 iken "örneklem yetersiz" yazar.

## S21 · Veriyle tanımlanan sahne şeması

- 17 sahne türü artık `src/diagram.ts` içindeki şemanın hazır ayarı. Renderer düğüm yerleşimini koddan değil, bu tanımdan okuyor. Geçişten sonra `npm run test:frames` 72 karede önceki parmak izleriyle eşleşti.
- Şema zod ile doğrulanıyor: en çok 40 düğüm, 80 bağlantı, 32 karakterlik etiket. Aynı kimlik, olmayan düğüme giden ve kendine dönen bağlantı reddediliyor. Proje kontrolü geçersiz diyagramı kaydetmiyor ve etiketleri gizlilik denetiminden geçiriyor. Yedekte şema sürümü (`v: 1`) saklanıyor. Diyagramı olmayan eski yedekler değişmeden açılıyor.
- Tarayıcıda: geçersiz JSON ve olmayan düğüme giden bağlantı hata mesajıyla reddedildi. 6 düğümlü özel diyagram 16:9 ve 9:16'da çizildi, sayfa yenilendikten sonra korundu. "Hazır ayara dön" 3 düğümlü hazır ayarı geri getirdi.
- Bilinen sınır: kesik bağlantı (`blocked`) hareketli paketi gizliyor, ama sabit çizgi soluk değil. Bu, açık devre ve kota hazır ayarlarında da önceden böyleydi. Kareleri değiştirmemek için korundu.

## S22 · Parametrik düğüm kütüphanesi

- Dört yeni parça eklendi: işçi, kullanıcı, kilit, saat. Toplam 10 parça aynı izometrik stilde çiziliyor. Saatin kolları sabit, böylece kareler her seferinde aynı çıkıyor.
- Düğüm durumu: `slow` ve `fail`. Durum temanın uyarı ve hata rengini alıyor ve "… yavaş", "✕ hata" yazısıyla gösteriliyor, yani yalnızca renge dayanmıyor.
- Etiket rengi kanal temasından geliyor. Etiketlere arka plan renginde kontur eklendi, arkalarından geçen bağlantı çizgisi yazıyı bozmuyor. İki temada kontrast denetimi geçti.
- Okunurluk denetimi düğüm etiketlerinin çakışmasını 16:9 ve 9:16'da yakalıyor. 17 hazır ayarda ve örnek diyagramda çakışma yok.
- Kare testine "tüm parçalar" örneği eklendi: 76 kare. Önceki 72 kare değişmedi.

## S23 · Olay motoru ve çok sayıda istek

- Diyagrama `traffic` eklendi: rota, istek sayısı, başlangıç ve yayılma süresi, hata noktası ve oranı, yeniden deneme (bekleme her denemede ikiye katlanır, üstüne rastgele jitter). Her denemenin her isteği bir olay; ekrandaki durum olay listesinin ve zamanın saf bir fonksiyonu. Zamanlama tohumlu hash ile üretildiği için aynı tanım her seferinde aynı kareleri veriyor.
- İstekler her renk için bir kez üretilen parlak nokta görselinin kopyalanmasıyla çiziliyor (Canvas2D'de örnekleme karşılığı). Aynı anda 300'den fazla istek görünecekse her n. istek çiziliyor ve ekranda "Örnekleme · her 4 istekten 1'i çiziliyor" yazıyor. Sayaçlar ("127/1000 başarılı · 839 yolda · 34 tekrar bekliyor") örneklemeden etkilenmiyor.
- Anlatıcı işaretleri (S06) olduğu gibi çalışıyor; işaret testleri değişmeden geçti.
- `npm run benchmark:traffic`, 1000 istekli 10 saniyelik sahne, Chromium 158 headless, bu bulut ortamı:

| Ölçüm | Sonuç |
|---|---|
| 1920 × 1080 MP4 dışa aktarma, 300 kare | 2,5–2,7 sn · kare başına 8,2–9,1 ms |
| Aynı sahne trafiksiz | kare başına 8,6 ms |
| Renderer tek başına, 1080p ortalama / p95 | 0,4 / 0,6–0,8 ms |

30 fps için kare başına bütçe 33 ms. Trafik dışa aktarma süresine ölçülebilir bir ek getirmedi. Renderer süresi yalnızca CPU tarafını ölçer, tarayıcı çizimi sonra yapabilir; asıl gösterge dışa aktarma süresidir. Ölçüm tek makinede, iki çalıştırmayla yapıldı.
- Kare testi 80 kare: önceki 76 değişmedi, 4 yeni "1000 istek" karesi eklendi.

## S32 · Alanlar, bağlantı etiketleri ve yeni parçalar

- Diyagrama `groups` eklendi: kimliği, etiketi ve rengi olan, düğümleri kapsayan kesik çizgili alanlar ("Yerel makine", "Bulut projesi" gibi). Bir alan başka bir alanın içinde olabilir, en fazla iki seviye. Şema tekrar eden kimliği, olmayan düğümü, iki alana birden giren düğümü, olmayan üst alanı, üçüncü seviyeyi ve boş alanı reddediyor.
- Alan kutusu elle çizilmiyor, içindeki düğümlerden, etiketlerden ve alt alanlardan hesaplanıyor. Düğüm taşınınca alan da onunla geliyor, 9:16 yerleşimi dahil.
- Bağlantılara 28 karakterlik `label` eklendi ("komut", "SQL işleri" gibi). Etiket bağlantının ortasında, okunur bir kapsül içinde duruyor. Kapsül her karede hareketli noktaların üstüne çiziliyor, nokta yazıyı kapatmıyor.
- Üç yeni parça: terminal, dosya, bulut. Toplam 13 parça.
- Okunurluk denetimi alanları da kontrol ediyor: karenin dışına taşan alan, ait olmadığı alanın içinde görünen düğüm, üst üste binen kardeş alanlar. Alan başlıkları ve bağlantı etiketleri etiket çakışması kontrolüne dahil.
- Diyagram penceresine "Örnek · alanlar" eklendi: iki veri deposundan silme akışı, iç içe üç alan, beş etiketli bağlantı. 16:9 ve 9:16'da çakışma ya da alan sorunu yok.
- Kare testi 84 kare: önceki 80 değişmedi, 4 yeni "alanlar" karesi eklendi. 69 birim testi ve tarayıcı uçtan uca testleri geçti.

## S33 · Genel olay sözlüğü

- İşaretlere beş genel olay eklendi: **odak** (düğüm çerçevelenir, diyagramın geri kalanı kararır, başlık olduğu gibi kalır), **veri akışı** (bir bağlantı boyunca, iki yönde de, isteğe bağlı etiketli parlak paket), **durum** (yavaş, hata, tamam ya da normal), **not** (düğümün üstüne iğnelenen kısa açıklama) ve **sayaç** (sağ üstte, yeni değere 0,6 saniyede yuvarlanan sayı).
- Hepsi S06 işaretleriyle aynı zaman çizelgesinde ve aynı şemada duruyor. Her tür kendi alanlarını şemayla doğruluyor: veri akışı için başlangıç ve bitiş, durum için düğüm ve durum, sayaç için ad ve tam sayı değer. Eksik alanlı bir değişiklik kaydedilmiyor.
- Ekrandaki durum olay listesinin ve zamanın saf fonksiyonu. Girdi sırası değişse de sonuç aynı kalıyor. Dondur işareti genel olayları da sonraki işarete kadar donduruyor.
- Eski beş işaret aynen çalışıyor ve aynı zaman çizelgesinde genel olaylarla karışık durabiliyor. Karışık listede istek senaryosunun durumu, tek başına olduğu durumla birebir aynı; bunu test doğruluyor. İşaret penceresinde her eski işaretin genel karşılığı yazıyor. Eski projeler ve yedekler değişmeden açılıyor.
- Kesme, bölme ve cümle düzeltme (S09) olayları işaretlerle aynı kurallarla kaydırıyor ya da kırpıyor. Olayın diğer alanları korunuyor.
- Kısayollar: 6 Odak (sıradaki düğüm), 7 Veri akışı (sıradaki bağlantı), 8 Durum, 9 Not (odaktaki düğüme), 0 Sayaç (+1).
- İşaret penceresinde her olayın düğüm, bağlantı, durum, metin ve değer alanları var. "Örnek · adım adım" düğmesi sahnenin kendi diyagramından düzenlenebilir bir anlatım üretiyor.
- Olmayan bir düğüme ya da bağlantıya işaret eden olaylar okunurluk denetiminde bulgu olarak görünüyor. Not, sayaç ve akış metinleri gizlilik denetiminden geçiyor.
- Düğüm durumlarına "✓ tamam" eklendi.
- Kare testi 88 kare: önceki 84 değişmedi, 4 yeni "olaylar" karesi eklendi. 76 birim testi ve tarayıcı uçtan uca testleri geçti.

## S38 · YAML ile proje

- Projenin tamamı tek bir YAML dosyasıyla yönetilebiliyor: sahneler, diyagram, alanlar, trafik, olaylar, kod paneli, altyazılar, kartlar ve plan. Ses ve demo kayıtları YAML'da adla gösteriliyor (`ses-01.webm`).
- İçe aktarma mevcut şemalarla doğrulanıyor. Hatalar Türkçe ve satır numaralı ("12. satır · Sahne 1 · olay 1 · Odak · "c" düğümü yok"). Yakalananlar:
  - YAML sözdizimi ve tekrar eden anahtar;
  - yanlış değer türü;
  - bilinmeyen olay türü;
  - sahne bittikten sonraki olay;
  - çakışan altyazı;
  - olmayan düğüme ya da bağlantıya işaret eden olay.

  Hata varken hiçbir şey uygulanmıyor.
- Kısa yazımlar:
  - olaylar: `focus: düğüm`, `send: a -> b`, `state: düğüm` + `is`, `note` + `text`, `count` + `value`;
  - bağlantılar: `a -> b`;
  - düğümler için varsayılan parça, renk ve boyut.

  Kimlikler kendiliğinden üretiliyor.
- Gidiş-dönüş testi: dışa aktar → içe aktar aynı projeyi, ikinci dışa aktarma da birebir aynı metni veriyor.
- Stüdyoda **YAML** penceresi var. Yazdıkça hatalar satır bağlantısıyla gösteriliyor ve imlecin olduğu sahne 16:9 ile 9:16'da önizleniyor. Gizlilik ve okunurluk denetimleri çalışıyor. Bulunamayan kayıtlar uygulanmadan önce listeleniyor. Değişiklik geri alınabiliyor.
- Kütüphane `.yaml` dosyasını açıyor ve YAML indirebiliyor. `.akis` yedeği artık `project.yaml` ile adıyla duran kayıtlardan oluşuyor. Açılıp düzenlenen ve yeniden (deflate ile) sıkıştırılan yedek de açılıyor. Eski JSON yedekleri değişmeden açılıyor.
- YAML kodu yalnızca gerektiğinde yükleniyor. Ana paket 12 KB büyüdü, ayrı YAML parçası 104 KB.
- 83 birim testi ve kare testi (88 kare, değişmedi) geçti. Tarayıcı uçtan uca, demo, gizlilik ve Shorts testleri de geçti; bunlar yedek alıp geri açmayı da kapsıyor.

## S34 · Sıralı liste ve transaction kutusu

- Bir düğüme sıralı bir liste eklenebiliyor: başlık, en fazla 12 satır ve yer (sağ, sol ya da alt). Yer verilmezse boş taraf seçiliyor; 9:16'da liste düğümün altına geçiyor.
- Satır durumları: ○ bekliyor, … sürüyor, ✓ bitti, ✕ hata, ↺ geri alındı. Durumu ikonla ve renkle gösteriliyor, yalnızca renge bağlı değil.
- Satırların bir bölümü (ya da hepsi) kesik çizgili bir transaction çerçevesine alınabiliyor. Çerçevenin içinde bir satır hata verirse, önceden biten satırlar kendiliğinden "↺ geri alındı" olup üstü çiziliyor ve çerçevenin etiketi geri alındı oluyor. Hepsi bitince etiket "✓ commit" oluyor.
- Yeni olay türü **adım** (☰, YAML'da `step: düğüm, satır, durum`). Kısayolla eklenen adım çalışan satırı bitiriyor ya da sıradaki satırı başlatıyor. Olmayan liste ya da satır okunurluk denetiminde bulgu olarak görünüyor. "Örnek · adım adım" artık listeleri de satır satır yürütüyor.
- Diyagram penceresinde "Örnek · transaction" düğmesi var: iki depo, biri tablo tablo, öteki tek transaction içinde siliniyor; üçüncü satırda hata ve geri alma. Örnek olaylarıyla birlikte geliyor.
- Okunurluk denetimi listenin kareden taşmasını, başka bir düğümün üstüne binmesini ve sığmayan satırları buluyor. Odak çerçevesi listeyi de içine alıyor. Gruplar üyelerinin listelerini kapsıyor.
- Genel adlarla örnek bir silme aracı videosu (8 sahne, 77 saniye) hazırlanırken çıkan hatalar düzeltildi:
  - not, durum etiketinin ve komşu etiketlerin üstüne biniyordu; artık boş yere, gerekirse etiketin altına yerleşiyor;
  - altyazının kapattığı düğüm etiketi ve liste denetlenmiyordu; artık bulgu olarak görünüyor;
  - aynı saniyedeki olayların sırası rastgele kimliklere bağlıydı; YAML'dan gelen olaylar artık dosyadaki sırayı koruyor;
  - hazır 9:16 yerleşimi, aynı sayıda düğümü olan her özel diyagrama da uygulanıyordu (S21'den beri); artık yalnızca hazır diyagramlarda uygulanıyor.
- Kare testi 92 kare: önceki 88 değişmedi, 4 yeni "transaction" karesi eklendi. 89 birim testi ve tarayıcı uçtan uca testleri geçti.

## S26 · Sahne başına kamera yönetmenliği

- Yeni olay türü **kamera** (⌖, kısayol K, YAML'da `camera: düğüm` ve isteğe bağlı `zoom`). Kamera düğüme 1 ile 2,5 kat arasında yaklaşıyor; düğümsüz kamera olayı geniş plana dönüyor. Kısayol önce odaktaki düğüme yaklaşıyor, sonra geniş plana dönüyor.
- `camera.follow` açıkken kamera Odak olaylarını ve kod satırı bağlantılarını (S07) kendiliğinden izliyor. Aynı anda elle konmuş bir kamera olayı varsa o geçerli. Kod bağlantısının çizgisi ve halkası, düğümün kameradaki yerini gösteriyor.
- Geçiş 0,9 saniye sürüyor ve zamanın saf fonksiyonu. Önizleme, küçük görsel ve dışa aktarma aynı kareyi veriyor. Dondur işareti kamerayı da donduruyor. Hareket sırasında gelen yeni çekim kameranın o anki yerinden başlıyor, sıçrama olmuyor.
- Hareketi azaltmayı seçen kullanıcıda geçişler kesme oluyor ve yavaş nefes yakınlaşması duruyor. Herkes için kesme isteyen sahnede `camera.cut` var.
- Kamera düğümü, durum etiketini, adını ve listesini birlikte kadraja alıyor. Başlık bandının ve altyazının arasında kalıyor ve diyagram alanının dışını göstermiyor. Konu sığmazsa yakınlık azaltılıyor. Bunu bütün hazır diyagramlarda her düğüm için, iki formatta, kodlu ve kodsuz test ediyor.
- Başlık ve arka plan yerinde duruyor; yalnızca diyagram katmanı hareket ediyor. Bunun için önbellekteki kare üç katmana ayrıldı (arka plan, diyagram, başlık). Önceki 92 kare birebir aynı kaldı.
- Kare testi 96 kare: önceki 92 değişmedi, 4 yeni "kamera" karesi eklendi. 95 birim testi geçti. Tarayıcı uçtan uca, demo, gizlilik ve Shorts testleri de geçti. Hareketi azaltma tarayıcıda ayrıca denendi: çekimden bir kare sonra görüntü son kareyle aynı.

## S39 · Komut satırından video üretimi

- `npm run render -- bolum.yaml` (ya da `.akis`) stüdyoyu açmadan 16:9 ve 9:16 MP4'ü, SRT ve VTT altyazıyı üretiyor. Video, stüdyonun dışa aktarmasıyla aynı kodla görünmez bir tarayıcıda kodlanıyor.
- YAML'ın adını verdiği kayıtlar aynı klasörde aranıyor; bulunamayanlar listeleniyor ve video sessiz üretiliyor. `.akis` yedeğindeki kayıtlar doğrudan kullanılıyor.
- Seçenekler: `--out`, `--format`, `--height 720`, `--scene`, `--plain` (altyazısız video), `--sheet` (kare sayfaları), `--webm`, `--check`, `--strict`, `--force`.
- Denetimler stüdyodakiyle aynı. YAML hataları satır numarasıyla yazılıyor ve video üretilmiyor. Gizlilik bulgusu varsa video üretilmiyor; `--force` ile geçiliyor. Okunurluk bulguları listeleniyor; `--strict` ile komut hata veriyor.
- `--block adlar.txt` videoda geçmemesi gereken adları dosyadan alıyor; adlar ne komut geçmişine ne repoya giriyor.
- Yerel sunucu yalnızca 127.0.0.1'de açılıyor. Sayfa yalnızca girdi dosyasını ve yanındaki `ses-NN` / `demo-NN` kayıtlarını okuyabiliyor; yalnızca girdinin adıyla başlayan çıktıları yazabiliyor.
- Hız (bu ortamda): 11 saniyelik bir sahne iki formatta, 720p, 5 saniyede; 77 saniyelik 8 sahnelik proje yalnızca denetimle 6 saniyede. Playwright'ın tam Chromium'u ve headless shell'i ile H.264 üretimi denendi.
- README'ye kullanım ve isteğe bağlı GitHub Actions örneği eklendi.
- Yeni uçtan uca test (`npm run test:render`): YAML ve `.akis` girdisi, kayıtlı ve kayıtsız ses, altyazı dosyaları, kare sayfaları, satır numaralı YAML hatası, gizlilik ve yasaklı ad, `--force`, `--strict`, `--check` ve yanlış kullanım. 95 birim testi ve tarayıcı uçtan uca testleri geçti.

## S36 · Terminal paneli ve uyarı notları

- Yeni olay türü **terminal** (❯, kısayol T). Satır türleri: komut, çıktı, onay istemi (cevabıyla) ve çıkış kodu. YAML'da `cmd`, `out`, `ask` + `reply`, `exit` diye yazılıyor.
- Terminal, kod panelinin yerinde duruyor; diyagram yanında (16:9) ya da altında (9:16). Komutlar saniyede en az 30 karakterle yazılıyormuş gibi görünüyor ve hiçbir satır 1,2 saniyeden uzun sürmüyor. Cevap, onay isteminden yarım saniye sonra yazılıyor. `typed: false` ile satır tek seferde geliyor. Sahne başında ve çıkış kodundan sonra yanıp sönen bir istem bekliyor. Hepsi zamanın saf fonksiyonu.
- Çıkış kodu renge ek olarak simgeyle gösteriliyor: "✓ çıkış kodu 0" ya da "✕ çıkış kodu N". Uzun satırlar girintiyle kırılıyor; ekrana sığmayan eski satırlar yukarı kayıyor.
- 9:16'da terminal yazısı 28 birim; 360 piksel genişlikte 11 pikselin üstünde.
- Terminal metni hiçbir zaman çalıştırılmıyor. Kod paneli gibi gizli anahtar ve yasaklı ad denetiminden geçiyor; yollar ve bayraklar serbest.
- Notlar genişledi: en çok 80 karakter, iki satıra kırılıyor, üç tür (ℹ bilgi, ⚠ uyarı, ⛔ tehlike; renge ek olarak simge). Not artık bir bağlantıya da iliştirilebiliyor (`note: a -> b`).
- Not yerleşimi yeniden yazıldı: düğümler, etiketler, listeler, bağlantı etiketleri, grup başlıkları ve önceki notlar engel sayılıyor. Yakında boş yer yoksa not uzağa konup kesik çizgiyle bağlanıyor. Bu, kamera sahnesinde grup başlığının üstüne binen notu da düzeltti.
- Okunurluk denetimi yeni bulgular veriyor: aynı sahnede kod paneli ve terminal; 9:16'da üç satırdan fazlasına kırılan terminal satırı; iki satıra sığmayan not. Kod sahnelerine uygulanan altyazı kuralları terminal sahnelerine de uygulanıyor.
- Kare testi 100 kare: 4 yeni "terminal" karesi; kamera sahnesinin 9:16 karesi not yerleşimi nedeniyle değişti, diğer 95 kare aynı. 101 birim testi, tarayıcı uçtan uca, demo, gizlilik, Shorts ve komut satırı testleri geçti.
- Bilinen sınır: 9:16'da terminal ve diyagram birlikteyken diyagram yarım ölçekte kalıyor; buradaki notlar küçük. S41'deki gerçek bölümde ele alınacak.

## S37 · Belgeden taslak ve yerel model

- `npm run draft -- belge.md` bir Markdown belgesinden stüdyoda açılan bir YAML projesi üretiyor; `--render` ile hemen video. Stüdyoda **YAML → Belgeden taslak** aynı işi yapıyor (GitHub Pages'te modelsiz, localhost'ta yerel modelle de).
- Modelsiz dönüşüm: başlıklar sahne, `bash` blokları terminal (komut, çıktı, onay istemi ve cevabı, çıkış kodu), listeler adım listesi, `[!NOTE]`/`[!WARNING]`/`[!CAUTION]` ve `Not:`/`Uyarı:`/`Dikkat:` satırları bilgi, uyarı ve tehlike notu. Bir araç birden çok depoya gidiyorsa araç solda, depolar sağda üst üste diziliyor. Bölüm parça adı vermiyorsa önceki sahnenin parçaları sürüyor. Kod blokları sayılıyor, gösterilmiyor.
- İç adlar: kod biçimindeki adlar (snake_case, nokta ve tireli adlar, CamelCase, büyük harfli sabitler, ters tırnak içindekiler) aynı biçimde genel adlarla değiştiriliyor; bayraklar (`--dry-run`), yaygın kısaltmalar ve uyarı işaretleri ad sayılmıyor. Asıl adlar yasaklı listeye giriyor: komut satırında render'a, stüdyoda ayarlardaki listeye ekleniyor.
- Yerel model (Ollama `/api/chat`): bölüm başına bir istek, JSON şeması, sıcaklık 0, sabit tohum, 4096 bağlam, 15 dakika bellekte tutma. Model anlatımı ve parçaları seçiyor; konum, zaman, komut ve adımlar belgeden. Yanıt denetimi: şema, akış uçları, Türkçe, yönergeyi kopyalama, gizlilik, belgede olmayan sayı. Bir düzeltme turu, sonra belgeye dönüş. İçerik özetiyle önbellek. Kurulu modellerden tercih sırasıyla seçim; bulut modelleri ve 127.0.0.1 dışındaki adresler reddediliyor.
- Testler: 10 yeni birim testi (ayrıştırma, adlar, yerleşim, model seçimi, yanıt denetimi, düzeltme turu ve önbellek); `npm run test:draft` sahte bir Ollama sunucusuyla 5 senaryo (modelsiz, iç adlar ve `--keep`, düzeltilen yanıt, uydurma sayının reddi, önbellekten ikinci çalıştırma, uzak adres, başlıksız belge). Tarayıcıda: yapıştırma, taslak, sahte yerel modelle yazım, uygulama ve değiştirilen adın sonradan YAML'da engellenmesi. 111 birim testi, 100 kare, tarayıcı uçtan uca, demo, gizlilik, Shorts ve komut satırı testleri geçti.
- Örnek belge `examples/oturum-temizligi.md`: 4 bölüm, 2 komut, 3 adım, 3 uyarı → 5 sahnelik, 48 saniyelik taslak, okunurluk bulgusu yok. Modelsiz anlatım belgenin cümleleri olduğu için kısa; araç bunu "hedef için kısa" diye bildiriyor.
- Gerçek bir modelle denenmedi: bu ortamdan model indirilemiyor. Model davranışı sahte sunucuyla, denetim ve düzeltme yolları birim testleriyle doğrulandı. Gerçek modelle ilk deneme S41'de.

## S40 · Konuşma metni, okuma ekranı ve metinden altyazı

- Sahnenin konuşma notları okunacak metin olarak kullanılıyor; YAML'da `say` adıyla da yazılabiliyor (aynı alan, ikisi birden hata). Gizlilik denetimi zaten bu alanı kapsıyordu.
- Okuma ekranı cümle cümle: o anki cümle vurgulu, okunmuşlar soluk, kayıt sırasında konuşma hızıyla ilerliyor (kayıtlardan ölçülen hız, yoksa planın hızı, yoksa 130 sözcük/dk). ↑ ↓ ve tıklama yeri düzeltiyor.
- Metinden altyazı: cümlelere ayırma (kısaltma ve ondalık sayıda bölmüyor), her altyazı telefonda en çok iki satır. Uzun cümleler en az parçaya, yakın uzunlukta ve tercihen virgülden ya da bağlaçtan önce bölünüyor.
- Sese hizalama: sesin şiddetinden konuşma aralıkları çıkarılıyor (kısa nefesler birleştiriliyor, tık sesleri atılıyor). Cümle sonları duraklamalarla birlikte eşleniyor; uzun bir duraklama yakın bir tahmine üstün geliyor. Cümle içindeki parçalar cümlenin konuşma süresini uzunluklarına göre paylaşıyor. Cihazda, ağ olmadan.
- Kayıt bitince altyazı kendiliğinden üretiliyor (önceden boş kalıyordu). Altyazı paneline **Konuşma metninden**, notların altına **Metinden altyazı** eklendi.
- Kayıtsız sahnede süre önerisi; uygulanınca olaylar ve altyazılar ölçekleniyor. Süre değişikliği önceden olayları yalnızca kırpıyordu; ölçeklenen olaylar artık korunuyor.
- Komut satırı altyazısı olmayan sahnelere metinden altyazı ekliyor (kayıt varsa hizalı), metni sahneden uzun olanları listeliyor; `--fit` süreleri metne uyduruyor, `--no-say` kapatıyor. `npm run draft -- belge.md --render` böylece altyazılı taslak video veriyor.
- 9:16 kod/terminal sahnelerinde diyagram kutusu altyazının üstünde bitecek kadar küçülüyor; önceden iki satırlık altyazı alttaki düğümleri örtüyordu.
- Testler: 8 yeni birim testi (cümleler, bölme, okuma hızıyla dağıtım, duraklamalara hizalama, süre ve ölçekleme, okuma ekranı, `say`, diyagram kutusu). Komut satırı testi sentetik bir WAV ile: altyazılar 0,3 ve 4,0 saniyedeki konuşma başlangıçlarına oturdu; `--fit` ve `--no-say` denendi. Tarayıcıda sahte mikrofonla kayıt, okuma ekranının ilerlemesi ve ↑ ile düzeltme, kayıt sonrası altyazı, süre önerisinin olayları ölçeklemesi denendi. 119 birim testi, 100 kare, tarayıcı uçtan uca, stüdyo, kurtarma, eşzamanlama, demo, gizlilik, Shorts, komut satırı ve taslak testleri geçti.
- Gerçek bir sesle denenmedi; hizalama şiddete dayalı olduğu için gürültülü ortamda ya da müzik altında kayabilir. Gerçek kayıtla ilk deneme S41'de.

## S41 · İlk gerçek bölüm (üretim aşaması)

Konu: "Tekrar deneme neden her şeyi bozabilir?" Kaynak, taslak ve bölüm [`examples/bolum-01`](examples/bolum-01) altında; tüm adlar genel.

| Adım | Süre | Not |
|---|---|---|
| Belge → taslak (`npm run draft --no-model`) | 0,5 sn | 7 bölüm, okunurluk ve gizlilik temiz |
| Taslaktan bölüme düzenleme | ölçülmedi | Trafik, sayaç ve devre kesici durumları elle eklendi; 9:16 konumları elle verildi |
| Denetim (`--check --fit`) | ~5 sn | 9 sahne, 181 sn; okunurluk 0, gizlilik 0 |
| 16:9 1080p üretim | 102 sn | 3:01, 87 MB, SRT ve VTT |
| 9:16 Shorts (`--scene 1,4-6`) | 16 sn | 4 sahne, 82 sn |

Makine süreleri bu ortamda ölçüldü; insan adımları (düzenleme, seslendirme, yükleme) kanal sahibi tarafından ölçülecek.

Üretim sırasında bulunan ve düzeltilenler:

- Taslak "ağ geçidi/gateway" ve "devre kesici" kavramlarını tanımıyordu; artık tanıyor. Metinde adı geçen servis ("sipariş servisi") etiket oluyor.
- Büyük harfle başlayan Türkçe sözcükler ("İstemci") rollerle eşleşmiyordu (`/i` noktalı İ'yi katlamıyor); arama Türkçe küçük harfle de yapılıyor.
- Taslak notları iki satıra sığmayabiliyordu; not uzunluğu okunurluk denetiminin sınırıyla kesiliyor. Açılış cümleleri yarıda kesilmiyor.
- Liste sahibi ortadaysa liste komşu düğümün üstüne biniyordu; sahibi başa alınıp yıldız yerleşimi kullanılıyor.
- `--fit` sahneleri kısaltabiliyordu; artık yalnızca uzatıyor. `--scene` aralık kabul ediyor (`4-6`, `1,4-6`); bulgular özgün sahne numarasıyla yazılıyor.
- Not balonu kameranın nefes yakınlaşmasında kare kenarında kesiliyordu; kenar payı eklendi.

Açık kalanlar issue oldu: [S42 · Taslak hazır animasyonları seçsin](https://github.com/tahircivann/akis-studio/issues/59), [S43 · 9:16 kod ve terminal sahnelerinde diyagram küçük](https://github.com/tahircivann/akis-studio/issues/60), [S44 · Altyazı bölmede anlam birliği](https://github.com/tahircivann/akis-studio/issues/61).

Testler: 2 yeni birim testi (ağ geçidi, devre kesici, adı geçen servis, büyük İ, not uzunluğu; liste yerleşimi), komut satırı testinde sahne aralıkları. 121 birim testi, 100 kare, komut satırı ve taslak testleri geçti.

Bekleyenler: seslendirme, kanala yükleme ve bir hafta sonra YouTube Studio'dan izlenme süresi ve izleyici tutma. Sayılar gelmeden yazılmayacak.

## S42 · Taslak hazır animasyonları seçiyor

- Belgedeki cümleler artık hazır animasyonlara dönüşüyor (`src/animate.ts`, model gerekmez):
  - **Durum:** "yavaşlar", "hata döner", "çöker", "toparlanır" gibi fiiller, cümlede fiile en yakın parçanın rengini değiştiriyor. "Zaman aşımına düşen istek" parçayı düşürmüyor. Devre kesici "açılır" deyince kırmızı, "kapanır" deyince normal oluyor.
  - **Sayaç:** büyüyen bir dizi ("10, 100, 1000") ya da çarpılan denemeler ("her katman üç kez … yirmi yedi istek" → 0, 3, 9, 27). Sayılar rakamla ya da Türkçe sözcükle okunuyor; "yüzde on" ve tek başına "bir" sayılmıyor.
  - **Trafik:** "herkes, aynı anda, binlerce, dalga" geçen ve parçaları zincir olan sahne yüzlerce istek alıyor. Hata, metnin bir şeyin düştüğünü söylediği parçada. "Rastgele/dağıt" geçiyorsa tekrar denemeler dağıtılıyor. Önceki sahnenin hatasını düzelten sahne aynı yükü yarım hatayla gösteriyor. Metin hata söylemiyorsa hata uydurulmuyor.
  - Her animasyon, anlatımda geçtiği anda başlıyor (metindeki yeri, okuma hızıyla zamana çevriliyor).
- Resim sahneler arasında korunuyor: iki eski parçayı anıp en çok bir yeni parçayı geçen bölüm, önceki dört parçalı zinciri sürdürüyor ("Kuyruk uzar" diye yeni bir kuyruk çizilmiyor). Daha önce görülen parça adını koruyor ("Sipariş servisi" yerine çıplak "Servis" yazılmıyor).
- Düzeltilen hatalar: "bekle" sözcüğü zamanlayıcı sanılıyordu. Listeli bir sahne parçaların sırasını değiştirdiğinde sonraki sahneler bu sırayı devralıp zinciri ters bağlıyordu. Listeli sahnede bağlantılar artık liste sahibinden çıkıyor.
- Örnek belgede (`examples/bolum-01/tekrar-deneme.md`) S41'de elle eklenen animasyonların çoğu artık taslakta geliyor: veritabanı yavaşlıyor ve ağ geçidi hata dönüyor; 0→3→9→27 sayacı; "Herkes aynı anda dener" sahnesinde sipariş servisinde düşen 400 istek. Gelmeyenler: listeli "Bekle, dağıt, sınırla" sahnesinde trafik yok (liste öncelikli), devre kesici önceki zincire eklenmiyor, ayrı iki parçalı sahne oluyor.
- Testler: 6 yeni birim testi (sayılar, sayaç, durum, trafik, zamanlama, örnek belge). 127 birim testi ve taslak testleri geçti; örnek taslak okunurluk ve gizlilik denetiminden temiz geçti, kare sayfaları gözle kontrol edildi.
- Görülen: 9:16'da trafik sayaç şeridi en üstteki düğümün üstüne biniyor; [S43](https://github.com/tahircivann/akis-studio/issues/60) kapsamında.

## S43 · 9:16 kod ve terminal sahnelerinde büyük diyagram

- 9:16'da kod ya da terminal paneli olan sahnelerde diyagram artık yalnızca çizdiği şeye göre sığdırılıyor: parçalar, durum etiketleri, adlar, listeler, alan çerçeveleri ve bağlantı etiketleri. Panelin altındaki tam genişlik kullanılıyor; ölçek altyazının üstünde kalacak kadar büyüyor (en çok 0,85). Önceden diyagram her zaman 0,5 ölçekle, karenin yarı genişliğine çiziliyordu.
- Örnek terminal sahnesinde (8 parça, 3 alan) etiketler yaklaşık 1,6 kat büyüdü; uyarı notları artık birbirine ve kenara dayanmıyor. Diyagramın 0–900 genişliği karede tutuluyor, böylece kenara itilen notlar da kesilmiyor.
- Trafik ya da durum şeridi olan türetilmiş 9:16 düzenlerde sütun yukarıdan aşağı sıkıştırılıyor; ilk parça artık şeridin altında kalmıyor (S42 taslağının "Herkes aynı anda dener" sahnesinde görülmüştü). Hazır düzenlerde bu zaten vardı; ikisi de artık aynı yerden hesaplanıyor (`positions`), okunurluk denetimi çizimle aynı konumları görüyor.
- 16:9 değişmedi. Kare testinde yalnızca iki 9:16 terminal karesi değişti (beklenen); referanslar güncellendi.
- Testler: 2 yeni birim testi (büyük ve karede kalan diyagram kutusu, şeridin altındaki ilk parça). 129 birim testi, 100 kare, tarayıcı uçtan uca, stüdyo, demo, Shorts, komut satırı ve taslak testleri geçti.
- Görülen, küçük: 9:16'da "Örnekleme" etiketi sahne numarasına yakın duruyor.

## S47 · Voicebox ile kendi klon sesinle anlatım (kod)

- `npm run voice -- bolum.yaml`: kaydı olmayan her sahnenin konuşma metni cümle cümle yerel Voicebox'a gönderiliyor (`/v1/audio/speech`, OpenAI uyumlu). Gelen WAV'ların başındaki ve sonundaki sessizlik kırpılıyor, cümleler 0,3 sn giriş, 0,45 sn ara ve 0,7 sn çıkışla birleştiriliyor. Farklı örnekleme hızları ve çok kanallı ses tek kanala çevriliyor.
- Altyazılar cümlelerin kesin konumundan üretiliyor. Olaylar ve trafik başlangıçları, planlanan cümle zamanlarından gerçek cümle başlangıçlarına parça parça doğrusal bir eşlemeyle kayıyor; sıra korunuyor, hiçbir olay sahne dışına düşmüyor. Sahne süresi sese uyuyor.
- Çıktı: `<ad>-sesli/` klasöründe yeni YAML ve `ses-NN.wav` kayıtları; `npm run render` bunları doğrudan okuyor. Kendi sesinle kaydedilmiş sahneler olduğu gibi kalıyor.
- Yalnızca 127.0.0.1'deki Voicebox. Cümleler ses profili, motor ve metinle önbelleğe alınıyor; ikinci çalıştırmada hiçbir istek gitmiyor.
- Hata mesajları: Voicebox kapalı, profil yok, birden çok profil, olmayan profil, Türkçe olmayan profil dili, yerel olmayan adres.
- Testler: 4 birim testi (zaman çizelgesi, WAV okuma/kırpma/birleştirme ve yeniden örnekleme, olayların kayması, ses seçimi ve istemci). Sahte bir Voicebox sunucusuyla uçtan uca test: örnek bölümün 53 cümlesi 53 istekle okundu. Her cümlenin ilk altyazısı konuşma başlangıcına en çok 0,05 sn yakın, olay sırası dokuz sahnenin hepsinde korundu, önbellekli ikinci çalıştırma sıfır istek gönderdi. Seslendirilmiş proje komut satırı denetiminden bulgusuz geçti. Bir sahnenin videosunda ses ve görüntü aynı uzunlukta (23 sn).
- **Ölçülmedi:** gerçek Voicebox ve Türkçe ses kalitesi. Bu ortamda GPU ve model yok; sahte sunucu ton üretiyor. Türkçe kalite kanal sahibinin bilgisayarında denenecek ve buraya yazılacak.
- Görülen: elle yerleştirilmiş olaylar, ilk planlandıkları cümlenin içindeki yerlerini koruyor. Bir olayı söylendiği sözcüğe ("yirmi yedi") bağlamak [S45](https://github.com/tahircivann/akis-studio/issues/65) kapsamında.

## S49 · Olaylara bağlı ses efektleri

- Olaylar dokuz sese dönüşüyor: veri akışı ve eski "istek/tekrar" işaretleri hışırtı, hata ve zaman aşımı vuruş, yavaşlama ve geri alma inen ton, düzelme ve başarılı yanıt iki nota, sayaç ve tamamlanan adım tık, not "pop", kamera yumuşak hışırtı, terminal komutu ve onay cevabı tuş sesleri, çıkış kodu 0 ise düzelme, değilse hata sesi. Kalabalık trafikte başarısız istekler en çok 0,15 sn'de bir yumuşak tıkla duyuluyor. Aynı türden 0,08 sn içinde gelen sesler tek ses sayılıyor.
- Sesler kodla üretiliyor (gürültü, süpürülen filtre, sönen sinüsler); ses dosyası yok. Her ses sonunda 5 ms içinde sönüyor, tık bırakmıyor.
- Konuşma altında kısma: efektin çaldığı aralıkta (±0,05 sn) kaydın tepe değeri −34 dBFS'i geçiyorsa efektin tepesi bu değerin 0,22 katıyla (−13 dB) sınırlanıyor. Kesim (trim) ve kayıt düzeyi (gain) hesaba katılıyor.
- Önizleme ve dışa aktarma aynı kazancı kullanıyor. Dışa aktarma beş saniyelik parçalarla karışıyor; iki parçada karıştırmak tek seferdeki örneklerin aynısını veriyor (birim testi).
- 7 yeni birim testi (toplam 140): olay → ses eşlemesi, terminal, kalabalık seyreltme, seslerin tepe ve sonu, kare doğruluğu ve parça sınırları, konuşma altında −12 dB ve düzey 0, YAML.
- **Videoda ölçüm** (`tests/render.mjs`, 720p MP4, AAC, FFmpeg ile çözülerek): üç efektin başlangıcı 1, 2,5 ve 7. saniyede, beklenen zamandan 0 ms sapmayla (sınır 33 ms, bir kare). Konuşma sırasındaki hata sesi, efektli ve efektsiz iki çıktının farkıyla ölçüldü: konuşmanın tepesinin 13,0 dB altında. Sessiz anda aynı ses 0,18 tepe değerli (−15 dBFS) sentetik konuşmadan 5 dB yüksek. `sfx: false` ile `sfx` hiç yazılmamış proje örnek örnek aynı sesi verdi.
- Kare testleri (100 kare), stüdyo, taslak, Voicebox, Shorts ve ses senkronu testleri değişmeden geçti.
- **Ölçülmedi:** gerçek bir konuşmada efekt düzeylerinin kulağa nasıl geldiği ve izleyici tutmaya etkisi. Varsayılan düzey gerçek kayıtla dinlenip gerekirse ayarlanacak.

## S45 · Sese kilitlenen hareketler

- Altyazı hizalaması artık her cümlenin kayıttaki başlangıcını da veriyor (`alignText`). Yeni bir kayıt eklenince olaylar ve trafik başlangıçları, eski cümle zamanlarından yenilerine parça parça doğrusal bir eşlemeyle kayıyor (S47'deki eşlemenin aynısı).
- Eski cümle zamanları sırasıyla: sahnenin sakladığı başlangıçlar (`said`), yoksa önceki kaydın hizalaması, kayıt hiç yoksa taslağın eşit okuma hızıyla yerleştirdiği zamanlar. Cümle sayısı tutmazsa olaylar yerinde kalıyor.
- Kayıt sırasında tuşla eklenen işaretler gerçek zamanda olduğu için kaydırılmıyor. Sahne bölününce iki yarı da başlangıçları bırakıyor; baştan kırpma başlangıçları kırpılan kadar geri çekiyor. Voicebox ile seslendirme (S47) de başlangıçları saklıyor.
- Komut satırı: kaydı olup `said` taşımayan sahnelerde kilit varsayılan; `--fit` kayıtlı sahneyi kaydın süresine uzatıyor; `--no-lock` kapatıyor.
- 5 yeni birim testi (toplam 145): duraklardan cümle başlangıcı, cümle başındaki ve ortasındaki olayların kayması (en çok 0,3 sn), sıra ve sahne sınırları, trafik, yeniden kayıt ve aynı kayıt, cümle sayısı uyuşmazlığı, Voicebox, bölme, YAML.
- **Videoda ölçüm** (`tests/render.mjs`): taslak cümleleri 0,3 / 4 / 8,7 sn'ye yerleştirmiş, sentetik konuşma 0,8 / 5,6 / 11,5 sn'de başlıyor. İkinci cümlenin hata olayı, efektli ve efektsiz iki çıktının farkıyla bulundu: kilitliyken 5,60 sn, `--no-lock` ile 4,00 sn. Sahne kaydın süresine (15 sn) uzadı.
- Tarayıcıda stüdyo kayıt yolu (`withRecording`): olay 4,0 → 5,6 sn; kayıt sırasında basılan işaret 2,0 sn'de kaldı; aynı kayıt yeniden verilince olay 5,6 sn'de kaldı; başlangıçları saklanmamış eski kayıtta olay yerinden oynamadı.
- Kare (100), stüdyo, e2e, taslak ve Voicebox testleri değişmeden geçti.
- **Ölçülmedi:** gerçek bir konuşma kaydında cümle başlangıçlarının ne kadar isabetli bulunduğu. Hizalama yalnızca duraklara bakıyor; cümle arasında nefes almadan okunursa iki cümle tek parça görünebilir ve o aradaki olay tahmini yerinde kalır. Sözcük düzeyinde kilit (ör. "yirmi yedi" dendiği an) bu görevin dışında; önerilen Voicebox sözcük zamanlarıyla yapılabilir.

## S48 · Otomatik soğuk açılış

- An seçimi (`src/hook.ts`): her olayın çevresindeki 3 saniyelik pencereye puan veriliyor. Hata 5, zaman aşımı, başarısız adım ve sıfırdan farklı çıkış kodu 4, tehlike notu 3, uyarı notu ve yavaşlama 2, sayaç 1,5 × log10(değer), kalabalık trafikte 2 × log10(1 + hata) + log10(1 + hareket eden istek). En yüksek puanlı pencere seçiliyor. Penceredeki en güçlü olay açılışın 1,4. saniyesine getiriliyor; son 0,8 saniyede ekran kararıp "Nasıl buraya geldik?" yazıyor. Kararmanın altında başlayacak altyazılar atlanıyor.
- Açılış ayrı bir sahne olarak kaydedilmiyor; dışa aktarmada kaynak sahnenin bir penceresi olarak öne ekleniyor. Görüntü, ses (kesim kaydırılarak), efektler ve altyazı aynı pencereden geliyor; sahne numaraları değişmiyor.
- Örnek bölüm: 4. sahne ("Tekrar denemeler çarpılır"), 13,6. saniyeden 3 sn. Ekranda sayaç 27, veritabanı kırmızı ve "Üç katman, üçer deneme" tehlike notu sorudan önce görünüyor (16:9 ve 9:16 kareleri elle incelendi). İlk denemede hata anı kararmanın altında kalıyordu; pencere bunun üzerine en güçlü olaya göre kaydırıldı.
- 6 yeni birim testi (toplam 151): örnek bölümde seçim ve süre, okunurluk denetiminin kaynak sahneyle aynı sonucu vermesi (16:9 ve 9:16), kapalıyken sahnelerin ve altyazının aynen kalması, sahne numarasıyla seçim, sakin projede açılış olmaması, puan sırası, ses kesimi, altyazı penceresi, numara ve YAML.
- **Videoda** (`tests/render.mjs`): 8 sn'lik iki sahneli proje açılışla 11 sn; açılışta efektler duyuluyor; birinci sahnenin ilk olayı 3 sn sonra, bir kare içinde (4,0 sn) geliyor. `--no-hook` çıktısının sesi açılışsız projeyle örnek örnek aynı. Olaysız projede "çarpıcı bir an bulunamadı" yazıyor.
- Stüdyo: Dışa aktar ekranında **Soğuk açılış** seçeneği, 390 piksel genişlikte taşmadan, sayfa hatası olmadan çalıştı. Kare (100), stüdyo, e2e, taslak ve Voicebox testleri değişmeden geçti.
- **Ölçülmedi:** soğuk açılışın izleyici tutmaya etkisi. YouTube Studio'daki ilk 30 saniye tutma oranı, açılışlı ve açılışsız bölümlerle karşılaştırılmalı.

## S53 · Okuma süresi denetimi

- Kural (`src/readability.ts`, `readingIssues`): not, başlık ve terminal yanıtı harf sayısı / 15 + 1,5 sn ekranda kalmalı; terminal yanıtına yazılmadan önceki 0,5 sn düşünme payı eklenir. Altyazı sesle okunduğu için saniyede en çok 17 harf. Not, aynı düğümdeki ya da bağlantıdaki bir sonraki not onu değiştirene ya da sahne bitene kadar görünür sayılır. Soğuk açılış denetlenmez.
- Bulgular okunurluk denetimine **Süre** başlığıyla eklendi; stüdyonun Stil ve YAML panellerinde ve render raporunda görünüyor. `--strict` ile render duruyor, olmadan yalnızca listeleniyor.
- Taslak testi ilk çalıştırmada gerçek bir sorun buldu: belgeden üretilen bir sahnede 45 harflik uyarı notu 8 sn'lik sahnenin 4,4. saniyesinde geliyor, 3,6 sn kalıyordu (gereken 4,5 sn). Taslak artık notu okunacak kadar erken koyuyor; aynı parçaya ikinci bir not ilkini kısaltacaksa ikincisi konmuyor. Beş taslak senaryosu bulgusuz geçti.
- Örnek bölüm (`examples/bolum-01`): 8 notun hepsi yeterli kalıyor, bulgu yok. Altyazılar kayıtla üretildiği için örnekte altyazı yok; metinden planlanan sürelerle üretilen altyazılarda 8. sahne saniyede 17,6 harfe çıkıyor ve uyarılıyor (kayıt sahne süresini kendi belirleyecek).
- 6 yeni birim testi (toplam 157): kuralın kendisi, kısa not ve sahne uzayınca uyarının kalkması, aynı yerde değiştirilen not, başka düğümdeki not, boş notla silme, hızlı altyazı ve sahne sonunda kesilen altyazı, terminal yanıtı, başlık, denetimde **Süre** başlığı, soğuk açılışın atlanması.
- **Videoda** (`tests/render.mjs`): 2 sn'lik sahnede 1. saniyede gelen not raporda "Sahne 1 · Süre · Not 1,0 sn'de 1,0 sn kalıyor, okumak 3,4 sn ister" olarak çıkıyor, render başarılı. Stüdyo ve taslak testleri geçti.
- **Ölçülmedi:** 15 harf/sn ve 17 harf/sn eşiklerinin Türkçe teknik metinde izleyiciye uygunluğu. Eşikler yaygın altyazı kurallarından alındı, kanalda denenmedi.

## S55 · İzometrik görünüm (1/3)

- Yeni kanal stili `izometrik` (`src/theme.ts`) ve çizim modülü `src/iso.ts`. Lemo-Opuscar'ın izometrik infografik stilinden esinlenildi; metni ya da kodu kopyalanmadı, çizim kendi kodumuz.
- İzdüşüm: x sağ-aşağı, y sol-aşağı, z yukarı, eksenler 30°. Her yüzün tonu tek renkten türetiliyor: üst %32 açık, sağ %24 koyu, kenar çizgisi %50 koyu. Neon renkler açık zeminde aynı tonun sakin karşılığına çevriliyor.
- 13 parça türünün hepsi ayrı çiziliyor (sunucu rafı, üç katlı veritabanı silindiri, kuyruk bandı, ekranlı istemci ve terminal, insan, kilit, saat, dosya yığını, bulut…). Her parça kesik çizgili soluk bir plakanın üzerinde; bütün sistem kesit kenarı görünen tek bir zemin plakasında. 9:16'da plaka tam genişlikte, çünkü etiketler parçaların yanında.
- Yerleşim, etiket kutuları, not yerleşimi, kamera ve okunurluk denetimi değişmedi; görünüm yalnızca çizimi değiştiriyor. Bütün yazı renkleri 4,5:1 kontrastı geçiyor (en düşük: sahne numarası 4,8:1).
- Kare testi: 25 sahne türü × 2 format yeni görünümde referansa eklendi (toplam 150 kare). Gece mavisi ve yüksek kontrast karelerinin parmak izleri değişmedi. 16:9 ve 9:16 kare sayfaları elle incelendi; ilk denemede parçalar küçüktü (1,35 kat büyütüldü) ve 9:16'da etiketler plakanın dışına taşıyordu (plaka tam genişliğe çıkarıldı).
- **İzometrik · gece mavisi** (`izometrik-gece`): gece mavisi temanın renkleri, koyu plaka ve istasyon zeminleri, canlı parça renkleri. Kare testi 200 kareye çıktı; önceki 150 karenin parmak izi aynı kaldı. Bu görünümle 1. bölüm (Knight Capital, 1 Ağustos 2012) için 23,5 sn'lik bir deneme üretildi; 9:16'da sekiz sunucu önce tek sütuna dizilip etiketlerin üstüne biniyordu, 4 × 2 dikey yerleşim tanımlandı.
- Örnek bölüm `theme: izometrik` ile 2, 4 ve 8. sahnelerde 16:9 ve 9:16 üretildi ve kareleri incelendi.
- 1 yeni birim testi (toplam 158). Stüdyo ve e2e testleri geçti.
- **Kalan (S55):** renk kodlu mekanizma ve plan çizimi görünümleri. **Ölçülmedi:** izleyicinin açık mı koyu mu görünümü daha anlaşılır bulduğu.

## Tekrarlama

Derleme için [kurulum adımlarını](README.md) izle. Tarayıcı testleri için Chromium gerekir. Ton testi FFmpeg gerektirir. Bellek ölçümü Linux ve ps kullanır. Yerel model ölçümleri Ollama ve ilgili modelin yüklü olmasını gerektirir. Her ölçüm çağrısı on istek gönderir ve arayüzün günlük sayacından bağımsızdır.

```sh
npm test
npm run build
npm run test:frames
npm run test:draft
npm run benchmark:traffic
npm run e2e
npm run test:shorts
npm run test:audio
npm run benchmark:video -- 900
npm run benchmark:ai -- qwen3:0.6b
npm run benchmark:ai -- qwen3:0.6b --brief
```

Konuşma testi için kendi sentetik Türkçe ve İngilizce kayıtlarını test-output/tr.wav ve test-output/en.wav yollarına yerleştirip `node tests/speech.mjs tr en` çalıştır. Otomatik testler geçici çıktıları test-output dizinine yazar. Bu dizin Git ve site paketinin dışındadır.
