# Akış Studio · YouTube üretim planı

**18 Aralık 2026** · [Canlı stüdyo](https://tahircivann.github.io/akis-studio/) · [Durum özeti](DURUM.md) · [Açık görevler](https://github.com/tahircivann/akis-studio/issues?q=is%3Aissue%20is%3Aopen%20sort%3Acreated-asc) · [2.0 ölçümleri](https://github.com/tahircivann/akis-studio/blob/2fe08dd/RESULTS.md)

**Hedef** bir teknik soruyu kendi sesinle 3–5 dakikada anlatmak, hatalı bir cümleyi kolayca düzeltmek ve aynı projeden telefonda anlaşılabilen bir Shorts üretmek. Bu dönemde geliştirme önceliği stüdyoda. Temel akış GitHub Pages üzerinde hesap, model kurulumu ve ücretli API gerekmeden çalışmalı.

## İlk teslim

Yeni kullanıcı [hazır örnekten kayda](https://github.com/tahircivann/akis-studio/issues/1) geçer, [ses seviyesini](https://github.com/tahircivann/akis-studio/issues/3) kontrol eder ve kısa bir prova dinler. [Kesilen kayıt](https://github.com/tahircivann/akis-studio/issues/2) geri getirilebilir. [Hassas metin kontrolü](https://github.com/tahircivann/akis-studio/issues/4) son güvenli sürümü korur. S02, S03 ve S04 önceki 03, 02 ve 01 numaralı açık işlerin devamıdır.

| Başarı ölçütü | Hedef | Nasıl ölçülür? |
|---|---|---|
| İlk kullanım | En fazla 3 eylemle kayıt, 5 kişiden en az 4’ü 60 sn içinde sesli önizleme | Tarayıcı izin ekranını ayrıca kaydet. İlk kez kullananlara müdahale etme. |
| Kayıt | Başta ve sonda en fazla 100 ms kayma | 5 dk fiziksel mikrofon, Chrome ve Edge, duraklatma, bölme, MP4 |
| Kurgu | Tek cümle düzeltmesi en fazla 30 sn, medyan aktif kurgu süresi %30 daha kısa | Aynı kişi, konu ve cihazla 2.0 karşılaştırması. Render ve bekleme süresini ayır. |
| Anlaşılabilirlik | Her pilotta 5 kişiden en az 4’ü nedeni ve çözümün sınırını açıklayabilsin | Önce serbest anlatım al. Sorulan teknik problemi veya cevabı ipucu olarak verme. |

Bunlar ürün için önerilen kabul hedefleri. İlk denemelerde sonuçları örneklem sayısıyla kaydet. Bu ölçüler YouTube tarafından belirlenmiş eşikler değildir.

## Uygulama sırası

Her bağlantıda kullanım adımları, kabul testleri, ilgili dosyalar ve kaynaklar bulunur. GitHub Issues güncel durumu gösterir. M orta, L büyük göreli eforu ifade eder.

### P0 · Hızlı ve güvenli kayıt

**2.1 uygulama durumu** · Hazır örnek, mikrofon provası, kesinti kurtarma ve gizlilik denetimi P1 araçlarıyla birleştirildi. [Test sonuçları ve pilot adımları](RESULTS.md) otomatik kontroller ile cihaz ve kullanıcı denemelerini ayrı gösterir. Beş yeni kullanıcıyla ilk kullanım ve fiziksel mikrofonla Chrome ve Edge denemeleri açık.

| Görev | Önkoşul | Efor |
|---|---|:---:|
| [S01 · Hazır bir konudan üç adımda ilk kayda başla](https://github.com/tahircivann/akis-studio/issues/1) | — | M |
| [S02 · Kayıt kesildiğinde son sağlam ses parçasını geri getir](https://github.com/tahircivann/akis-studio/issues/2) | — | L |
| [S03 · Mikrofon seviyesini göster ve beş dakikalık ses senkronunu doğrula](https://github.com/tahircivann/akis-studio/issues/3) | — | M |
| [S04 · Hassas metni otomatik kayıttan ve yayın dosyalarından önce durdur](https://github.com/tahircivann/akis-studio/issues/4) | — | M |

### P1 · Teknik anlatım ve kurgu

[P1 değişiklikleri](https://github.com/tahircivann/akis-studio/pull/21) ana dala alındı. Sahne planı, diyagram işaretleri, kod vurguları, terim sözlüğü, cümle düzenleme, stil ve pilot ölçümü mevcut. Üretim süresi ve anlaşılabilirlik için insanlı pilotlar bekliyor. Sıradaki geliştirme [S12 · Bağımsız Shorts kurgusu](https://github.com/tahircivann/akis-studio/issues/12).

| Görev | Önkoşul | Efor |
|---|---|:---:|
| [S05 · Tek sorudan çekime hazır bir sahne planı çıkar](https://github.com/tahircivann/akis-studio/issues/5) | [S01](https://github.com/tahircivann/akis-studio/issues/1), [S04](https://github.com/tahircivann/akis-studio/issues/4) | M |
| [S06 · Three.js diyagramını anlatıcının işaretlerine göre oynat](https://github.com/tahircivann/akis-studio/issues/6) | [S02](https://github.com/tahircivann/akis-studio/issues/2) | L |
| [S07 · Kod satırını ve mimari diyagramı aynı anda vurgula](https://github.com/tahircivann/akis-studio/issues/7) | [S04](https://github.com/tahircivann/akis-studio/issues/4), [S06](https://github.com/tahircivann/akis-studio/issues/6) | L |
| [S08 · Türkçe teknik altyazıyı dinleyerek hızla düzelt](https://github.com/tahircivann/akis-studio/issues/8) | [S04](https://github.com/tahircivann/akis-studio/issues/4) | M |
| [S09 · Hatalı cümleyi seçerek kes veya yeniden seslendir](https://github.com/tahircivann/akis-studio/issues/9) | [S02](https://github.com/tahircivann/akis-studio/issues/2), [S06](https://github.com/tahircivann/akis-studio/issues/6), [S08](https://github.com/tahircivann/akis-studio/issues/8) | L |
| [S10 · Tek tıkla kanal stilini uygula ve küçük ekranda okunurluğu denetle](https://github.com/tahircivann/akis-studio/issues/10) | [S01](https://github.com/tahircivann/akis-studio/issues/1) | M |
| [S11 · Üç örnek dersle üretim süresini ve izleyicinin ne anladığını ölç](https://github.com/tahircivann/akis-studio/issues/11) | [S03](https://github.com/tahircivann/akis-studio/issues/3), [S05](https://github.com/tahircivann/akis-studio/issues/5), [S07](https://github.com/tahircivann/akis-studio/issues/7), [S09](https://github.com/tahircivann/akis-studio/issues/9), [S10](https://github.com/tahircivann/akis-studio/issues/10) | M |

### P2 · YouTube yayını ve ölçüm

Aynı kayıttan bağımsız kısa video, kapak seçenekleri ve yüklemeye hazır dosyalar üret. Sonucu yayınladığın sürümle karşılaştır.

| Görev | Önkoşul | Efor |
|---|---|:---:|
| [S12 · Uzun videodan bağımsız, yeniden düzenlenebilir Shorts çıkar](https://github.com/tahircivann/akis-studio/issues/12) | [S06](https://github.com/tahircivann/akis-studio/issues/6), [S08](https://github.com/tahircivann/akis-studio/issues/8), [S10](https://github.com/tahircivann/akis-studio/issues/10) | M |
| [S13 · Başlık, kapak ve açılışı aynı ekranda karşılaştır](https://github.com/tahircivann/akis-studio/issues/13) | [S05](https://github.com/tahircivann/akis-studio/issues/5), [S10](https://github.com/tahircivann/akis-studio/issues/10) | M |
| [S14 · Yayın öncesi hataları bul ve tek seferde teslim dosyalarını hazırla](https://github.com/tahircivann/akis-studio/issues/14) | [S04](https://github.com/tahircivann/akis-studio/issues/4), [S08](https://github.com/tahircivann/akis-studio/issues/8), [S10](https://github.com/tahircivann/akis-studio/issues/10) | M |
| [S15 · İzleyici kaybını sahneye bağla ve sonraki bölümde tek değişikliği dene](https://github.com/tahircivann/akis-studio/issues/15) | [S13](https://github.com/tahircivann/akis-studio/issues/13), [S14](https://github.com/tahircivann/akis-studio/issues/14) | M |

### P3 · İleri üretim araçları

Bu özellikler isteğe bağlıdır. Cihaz desteği, zaman kazancı ve kalite ölçümleri olumluysa varsayılan akışa al.

| Görev | Önkoşul | Efor |
|---|---|:---:|
| [S16 · Kod demosunu ekran kaydı ve yumuşak yakınlaştırmayla anlat](https://github.com/tahircivann/akis-studio/issues/16) | [S04](https://github.com/tahircivann/akis-studio/issues/4), [S06](https://github.com/tahircivann/akis-studio/issues/6), [S10](https://github.com/tahircivann/akis-studio/issues/10) | L |
| [S17 · Türkçe konuşma tanımada WebGPU ve WASM seçeneklerini ölç](https://github.com/tahircivann/akis-studio/issues/17) | [S08](https://github.com/tahircivann/akis-studio/issues/8) | M |
| [S18 · Uzun videoyu işlerken editörün yanıt vermesini sağla](https://github.com/tahircivann/akis-studio/issues/18) | [S06](https://github.com/tahircivann/akis-studio/issues/6), [S14](https://github.com/tahircivann/akis-studio/issues/14) | L |
| [S19 · Tek düğmeyle konuşma sesini temizle ve önceki hâliyle dinlet](https://github.com/tahircivann/akis-studio/issues/19) | [S03](https://github.com/tahircivann/akis-studio/issues/3) | M |
| [S20 · İsteğe bağlı yerel kurgu asistanını şablonlarla karşılaştır](https://github.com/tahircivann/akis-studio/issues/20) | [S04](https://github.com/tahircivann/akis-studio/issues/4), [S05](https://github.com/tahircivann/akis-studio/issues/5), [S11](https://github.com/tahircivann/akis-studio/issues/11) | M |

### Konuya özel sahneler

Sabit sahne türleri yerine veriyle tanımlanan diyagramlar. **Tamamlandı:** [S21 · Sahne şeması](https://github.com/tahircivann/akis-studio/issues/24), [S22 · Düğüm kütüphanesi](https://github.com/tahircivann/akis-studio/issues/25), [S23 · Olay motoru ve 1000 istek](https://github.com/tahircivann/akis-studio/issues/26), [S32 · Alanlar ve bağlantı etiketleri](https://github.com/tahircivann/akis-studio/issues/38), [S33 · Genel olay sözlüğü](https://github.com/tahircivann/akis-studio/issues/39), [S38 · YAML ile proje](https://github.com/tahircivann/akis-studio/issues/48), [S34 · Sıralı liste ve transaction kutusu](https://github.com/tahircivann/akis-studio/issues/40), [S26 · Kamera yönetmenliği](https://github.com/tahircivann/akis-studio/issues/29), [S39 · Komut satırından video üretimi](https://github.com/tahircivann/akis-studio/issues/52), [S36 · Terminal paneli ve uyarı notları](https://github.com/tahircivann/akis-studio/issues/42), [S37 · Belgeden taslak ve yerel model](https://github.com/tahircivann/akis-studio/issues/43), [S40 · Konuşma metni, okuma ekranı ve metinden altyazı](https://github.com/tahircivann/akis-studio/issues/54), [S42 · Taslak hazır animasyonları seçiyor](https://github.com/tahircivann/akis-studio/issues/59), [S43 · 9:16 kod ve terminal sahnelerinde büyük diyagram](https://github.com/tahircivann/akis-studio/issues/60), [S49 · Olaylara bağlı ses efektleri](https://github.com/tahircivann/akis-studio/issues/72), [S45 · Sese kilitlenen hareketler](https://github.com/tahircivann/akis-studio/issues/65), [S48 · Otomatik soğuk açılış](https://github.com/tahircivann/akis-studio/issues/71), [S53 · Okuma süresi denetimi](https://github.com/tahircivann/akis-studio/issues/80).

Sıradaki işler aşağıdaki sırayla yapılır. Önce operasyon ve altyapı konularının temeli gelir: alanlar, genel olaylar ve transaction kutusu. Konu paketleri bunların üzerine yazılır, yoksa paketler HTTP odaklı sözlükle sınırlı kalır. Örnekler genel tutulur, gerçek kurum, tablo veya ortam adı içermez. Araç önce kendi kanalım için geliştirilir.

**Kanal hedefi.** Her görev şu üç soruyla seçilir ve değerlendirilir:

1. **Kolay mı?** Bir teknik konu, bir günden kısa sürede bölüme ve Shorts'a dönüşmeli. Elle yapılan her adım (sahne kurmak, seslendirme, altyazı, dışa aktarma) azaltılır.
2. **Kaliteli mi?** Diyagram doğru, metin okunur, iki formatta da kadraj temiz olmalı. Denetimler bunu üretimden önce yakalar; gerçek bir bölümde bulunan her eksik bir göreve dönüşür.
3. **Kimsede yok mu?** Başka araçların veremediği şeylere yatırım yapılır: doğruluğu denetlenen diyagram, operasyon dili (işlem, geri alma, tekrar deneme), aynı kaynaktan bölüm ve Shorts, belge bilgisayardan çıkmadan üretim. Avatar, genel yapay zekâ videosu ve sınırsız animasyon esnekliği hedef değildir.

| Sıra | Görev | Öncelik | Önkoşul | Efor |
|:---:|---|:---:|---|:---:|
| 1 | [S41 · İlk gerçek bölüm: üretim, yayın ve ölçüm](https://github.com/tahircivann/akis-studio/issues/55) (üretim bitti; kalan: seslendirme, yükleme, bir haftalık ölçüm) | P1 | [S36](https://github.com/tahircivann/akis-studio/issues/42), [S37](https://github.com/tahircivann/akis-studio/issues/43), [S40](https://github.com/tahircivann/akis-studio/issues/54) | M |
| 2 | [S47 · Voicebox ile kendi klon sesinle anlatım](https://github.com/tahircivann/akis-studio/issues/68) (kod bitti; kalan: kanal sahibinin bilgisayarında Türkçe kalite denemesi) | P1 | [S40](https://github.com/tahircivann/akis-studio/issues/54), [S42](https://github.com/tahircivann/akis-studio/issues/59) | M |
| 3 | [S54 · YouTube'a uygun sabit ses seviyesi (-14 LUFS)](https://github.com/tahircivann/akis-studio/issues/81) | P1 | [S39](https://github.com/tahircivann/akis-studio/issues/52), [S49](https://github.com/tahircivann/akis-studio/issues/72) | S |
| 4 | [S46 · Tek kayıtla bütün bölüm](https://github.com/tahircivann/akis-studio/issues/66) | P2 | [S45](https://github.com/tahircivann/akis-studio/issues/65) | L |
| 5 | [S52 · Hareket kalitesi ve derinlik](https://github.com/tahircivann/akis-studio/issues/75) | P2 | [S26](https://github.com/tahircivann/akis-studio/issues/29) | M |
| 6 | [S55 · Nasıl çalışır görünümleri: renk kodlu mekanizma, izometrik, plan çizimi](https://github.com/tahircivann/akis-studio/issues/82) (izometrik bitti; kalan: mekanizma ve plan çizimi) | P2 | [S10](https://github.com/tahircivann/akis-studio/issues/10), [S52](https://github.com/tahircivann/akis-studio/issues/75) | M |
| 7 | [S50 · Simülasyondan canlı grafik](https://github.com/tahircivann/akis-studio/issues/73) | P2 | [S23](https://github.com/tahircivann/akis-studio/issues/26) | M |
| 8 | [S56 · Hareketleri sözcüğe kilitlemek](https://github.com/tahircivann/akis-studio/issues/83) | P2 | [S45](https://github.com/tahircivann/akis-studio/issues/65), [S47](https://github.com/tahircivann/akis-studio/issues/68) | M |
| 9 | [S44 · Altyazı bölmede anlam birliği](https://github.com/tahircivann/akis-studio/issues/61) | P3 | [S40](https://github.com/tahircivann/akis-studio/issues/54) | S |
| 10 | [S35 · Aynı diyagramın senaryo varyantları](https://github.com/tahircivann/akis-studio/issues/41) | P2 | [S33](https://github.com/tahircivann/akis-studio/issues/39), [S34](https://github.com/tahircivann/akis-studio/issues/40) | M |
| 11 | [S51 · Yan yana iki dünya](https://github.com/tahircivann/akis-studio/issues/74) | P2 | [S35](https://github.com/tahircivann/akis-studio/issues/41) | M |
| 12 | [S24 · Konu paketi yapısı](https://github.com/tahircivann/akis-studio/issues/27) | P2 | [S32](https://github.com/tahircivann/akis-studio/issues/38), [S33](https://github.com/tahircivann/akis-studio/issues/39), [S34](https://github.com/tahircivann/akis-studio/issues/40) | M |
| 13 | [S25 · İlk altı konu paketi](https://github.com/tahircivann/akis-studio/issues/28) | P2 | [S24](https://github.com/tahircivann/akis-studio/issues/27) | L |
| 14 | [S57 · Paralel render](https://github.com/tahircivann/akis-studio/issues/84) | P3 | [S39](https://github.com/tahircivann/akis-studio/issues/52) | M |
| 15 | [S27 · Gerçek WebGL/WebGPU çizimi için ölçüm](https://github.com/tahircivann/akis-studio/issues/30) | P3 | [S21](https://github.com/tahircivann/akis-studio/issues/24) | M |
| 16 | [S28 · İsteğe bağlı GLB model desteği](https://github.com/tahircivann/akis-studio/issues/31) | P3 | [S21](https://github.com/tahircivann/akis-studio/issues/24), [S27](https://github.com/tahircivann/akis-studio/issues/30) | L |
| 17 | [S29 · Işık, malzeme ve kenar yumuşatma](https://github.com/tahircivann/akis-studio/issues/32) | P3 | [S27](https://github.com/tahircivann/akis-studio/issues/30) | M |
| 18 | [S30 · Ollama ile sahne taslağı](https://github.com/tahircivann/akis-studio/issues/33) (bölüm başına taslak S37'de geldi; kalan: tek sahneyi stüdyoda modelle yeniden yazma) | P3 | [S21](https://github.com/tahircivann/akis-studio/issues/24), [S20](https://github.com/tahircivann/akis-studio/issues/20) | M |
| 19 | [S31 · Görsel sahne editörü](https://github.com/tahircivann/akis-studio/issues/34) | P3 | [S21](https://github.com/tahircivann/akis-studio/issues/24), [S22](https://github.com/tahircivann/akis-studio/issues/25), [S23](https://github.com/tahircivann/akis-studio/issues/26), [S32](https://github.com/tahircivann/akis-studio/issues/38) | L |

## İlk pilot · Bir kez tıkladım, neden iki sipariş oluştu?

**Açılış cümlesi** “Burada tek bir tıklama var. Peki veritabanındaki ikinci siparişi kim oluşturdu?” İlk karede tek tık ve iki ayrı satır görünür. Aynı işlem boyunca istemci, servis ve veritabanı yerini korur.

| Zaman | Anlatıcının amacı | Görüntü ve hareket |
|---|---|---|
| 00:00–00:12 | Sonucu ve soruyu göster | Bir tıklama, iki sipariş. İkinci satırı işaretle. |
| 00:12–00:45 | İstek başarılıyken yanıtın kaybolabileceğini göster | İlk kayıt oluşur. Dönüş oku kesilir. İstemcinin zaman aşımı ile sunucunun sonucunu yan yana tut. |
| 00:45–01:20 | İkinci kaydın nedenini bul | Tekrar gönderilen POST’u adım adım yürüt. İkinci INSERT sırasında diyagramı durdur. |
| 01:20–02:15 | Aynı koşullarda çözümü göster | İstemci aynı işlem için aynı anahtarı kullanır. Sunucu işlemi anahtarla ilişkilendirir, tamamlanan işlemin sonucunu döndürür. Sayaç birde kalır. |
| 02:15–03:05 | Çözümün sınırını anlat | Yeni bir sipariş yeni anahtar alır. Aynı anahtar ve farklı içerik, eşzamanlı istekler ve saklama süresi için sunucu sözleşmesini göster. |
| 03:05–03:30 | Kararı özetle | “Zaman aşımı, sunucuda ne olduğunu tek başına söylemez.” Son karede iki akışı karşılaştır ve bitiş öğeleri için alan bırak. |

**35 saniyelik Shorts** · İlk 3 saniyede iki sipariş, 3–12 arası kaybolan yanıt, 12–27 arası aynı anahtarla tekrar, son 8 saniyede tek kayıt ve sunucu desteği koşulu. Örnekteki sayılar simülasyondur. Anahtarın nasıl işlendiği API sözleşmesine bağlıdır. [Stripe · Yinelenen istekler](https://docs.stripe.com/api/idempotent_requests)

**Sonraki iki pilot** · “Neden bütün istemciler aynı anda tekrar deniyor?” için eşit bekleme ile rastgele gecikmeyi aynı yükte karşılaştır. “Önbellek neden eski fiyatı döndürdü?” için güncelleme, geçersizleştirme ve süre aşımını göster. [AWS · Yeniden deneme ve jitter](https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/) · [Redis · Cache-aside](https://redis.io/docs/latest/develop/use-cases/cache-aside/)

## Tasarım kararlarının dayanağı

| İncelenen kaynak | Stüdyodaki karşılığı |
|---|---|
| [3Blue1Brown](https://www.3blue1brown.com/lessons/neural-networks) · [ByteByteGo](https://bytebytego.com/guides/explaining-8-popular-network-protocols-in-1-diagram/) · [Red Blob Games](https://www.redblobgames.com/pathfinding/a-star/introduction.html) | Önce gözle görülür bir sonuç, sonra sabit diyagram üzerinde adım adım mekanizma. S05–S07 |
| [Descript](https://www.descript.com/video-editing) · [Screen Studio](https://screen.studio/) · [Motion Canvas](https://motioncanvas.io/docs/code/) | Metinden kesim, seçilebilir kamera odağı, satırla eşzamanlı vurgu. S07, S09, S16 |
| [Eğitim videosu araştırması](https://pmc.ncbi.nlm.nih.gov/articles/PMC5132380/) · [W3C altyazı rehberi](https://www.w3.org/WAI/media/av/captions/) · [W3C ses ve görüntü rehberi](https://www.w3.org/WAI/media/av/av-content/) | Bir sahnede bir karar, anlaşılır ses, elle kontrol edilen teknik terimler ve okunur etiketler. S03, S08, S10 |
| [YouTube · Kısa kurgu](https://blog.youtube/creator-and-artist-stories/transitioning-your-long-form-content-to-youtube-shorts/) · [Kapak güncellemesi, Temmuz 2026](https://blog.youtube/news-and-events/youtube-studio-custom-thumbnail-updates/) | Tek başına anlamlı dikey kurgu ve iyi bir ilk kare. Özel Shorts kapağı yükleme seçeneği kanala göre değişebilir. S12 |
| [YouTube Studio, Eylül 2026](https://blog.youtube/news-and-events/made-on-youtube-new-tools-power-creation-journey/) · [Başlık, kapak ve açılış, Aralık 2026](https://blog.youtube/creator-and-artist-stories/chucky-mrbeast-dynamic-thumbnails-video-ab-youtube-algorithm/) | Başlıkla verilen sözü açılışta göster. Videonun farklı kurgularını yerelde dene. YouTube’daki deneyler hesapta etkinse elle başlatılır. S05, S13 |
| [YouTube · Kanal metrikleri](https://blog.youtube/creator-and-artist-stories/master-these-4-metrics/) · [Metrikler, Kasım 2026](https://developers.google.com/youtube/analytics/metrics) · [Boyutlar, Aralık 2026](https://developers.google.com/youtube/analytics/dimensions) | Tıklama, izleyici tutma ve trafik kaynağını birlikte değerlendir. Bir düşüşü neden ilan etmeden sonraki videoda tek bir değişikliği dene. S15 |

## 2.0 sürümünden devralınan durum

[Önceki görevlerin kabul koşulları](https://github.com/tahircivann/akis-studio/blob/2fe08dd/TASKS.md) · 01–03 için güncel kapsam S04, S03 ve S02 içinde takip edilir.

- **04–08 tamamlandı.** Dalga biçimi, hassas kesim, geri al ve yinele, yerel altyazı, model maliyeti ve uzun video testi mevcut. Türkçe sentetik örnekte ikinci cümle atlandı. Uzun video testi sessizdi. S08, S17 ve S18 bu sınırları ele alır.
- **09–11 tamamlandı.** Günlük tekrar, altı ek animasyon ve dikey çıktı kullanıma sunuldu.
- **12 tamamlandı.** 18 Aralık 2026 tarihinde `gh-pages` dalından yayınlandı. Canlı HTTPS testinde simüle edilmiş mikrofon, yedek taşıma, MP4 ve WebM indirme doğrulandı. Gerçek cihaz senkronu S03 kapsamında. [Dağıtım kaydı](https://github.com/tahircivann/akis-studio/actions/runs/50257448949)
