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

## Tekrarlama

Derleme için [kurulum adımlarını](README.md) izle. Tarayıcı testleri için Chromium gerekir. Ton testi FFmpeg gerektirir. Bellek ölçümü Linux ve ps kullanır. Yerel model ölçümleri Ollama ve ilgili modelin yüklü olmasını gerektirir. Her ölçüm çağrısı on istek gönderir ve arayüzün günlük sayacından bağımsızdır.

```sh
npm test
npm run build
npm run test:frames
npm run e2e
npm run test:shorts
npm run test:audio
npm run benchmark:video -- 900
npm run benchmark:ai -- qwen3:0.6b
npm run benchmark:ai -- qwen3:0.6b --brief
```

Konuşma testi için kendi sentetik Türkçe ve İngilizce kayıtlarını test-output/tr.wav ve test-output/en.wav yollarına yerleştirip `node tests/speech.mjs tr en` çalıştır. Otomatik testler geçici çıktıları test-output dizinine yazar. Bu dizin Git ve site paketinin dışındadır.
