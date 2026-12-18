# Akış Studio görev listesi

İlk hedef, bir günlük nottan kendi sesinle 3–5 dakikalık bir ders videosu hazırlayıp aynı konuyu mülakatta tekrar edebilmek. Her madde, yanındaki koşul doğrulandığında kapatılabilir.

## P0 · İlk gerçek kayıt öncesi

- [ ] **01 · Hassas metni otomatik kayıttan önce durdur.** Yasaklı ad veya erişim bilgisi içeren bir değişiklik IndexedDB'ye, yedeğe veya modele ulaşmamalı. Kullanıcı metni düzeltene kadar son güvenli sürüm korunmalı.
- [ ] **02 · Mikrofonu ve ses senkronunu gerçek cihazda doğrula.** Chrome ve Edge'de 5 dakikalık kaydı duraklat, böl, yeniden sırala ve MP4 olarak çıkar. Başta ve sonda görüntüyle ses arasındaki fark 100 ms'yi geçmemeli. Mikrofon izni reddedildiğinde önceki kayıt korunmalı.
- [ ] **03 · Kayıt kaybını önle.** Depolama kotasını kayıttan önce göster. Kesilen kayıtların son tamamlanmış ses parçalarını sayfa yenilendikten sonra geri getir. Başarısız kayıtta kullanıcıya indirilebilir bir kopya sun.

## P1 · Günlük üretim

Beş görev uygulandı. [Ölçümler ve test sınırları](RESULTS.md) Türkçe altyazı ve model yanıtlarının neden elle kontrol edilmesi gerektiğini gösteriyor.

- [x] **04 · Ses dalga biçimi ve hassas kırpma ekle.** Seçili aralığı dinle, 100 ms hassasiyetle kes ve önizleme ile video çıktısında aynı aralığı kullan.
- [x] **05 · Geri al ve yinele.** Silme, bölme, sıralama ve ses değiştirme işlemlerinden sonra sahne süresi, kayıt ve notlar birlikte geri yüklenmeli.
- [x] **06 · Yerel altyazı ve gizlilik kontrolü ekle.** Türkçe ve İngilizce sesleri cihazda yazıya dök. Riskli sözcükleri zaman koduyla işaretle. Düzeltilen altyazı SRT ve VTT olarak indirilebilmeli.
- [x] **07 · Gerçek Ollama modeliyle maliyeti ölç.** 10 genel teknik konuda geçerli taslak sayısını, süreyi ve token tüketimini raporla. Model kapalıyken notlar kaybolmadan şablonlara dönülebilmeli.
- [x] **08 · Uzun videolarda bellek tüketimini düşür.** 15 dakikalık 1080p projeyi ölç, desteklenen tarayıcılarda dosyaya parça parça yaz ve iptalden sonra tekrar dışa aktarmayı test et.

## P2 · Mülakat ve içerik çeşitliliği

- [x] **09 · Günlük tekrar ekranı ekle.** Tüm projelerde zamanı gelen kartları tek sırada göster. Örnek cevabı açmadan önce sesli prova için süre tut ve zorlanılan konuları listele.
- [x] **10 · Yeni animasyonlar hazırla.** Rate limiting, retry/backoff ve circuit breaker örneklerinde normal akış ile hata senaryosunu ayrı ayrı göster.
- [x] **11 · Shorts düzeni ekle.** Seçilen sahnelerden 1080 × 1920 video üret. Dikey önizlemede başlık, diyagram ve altyazılar çakışmamalı.
- [ ] **12 · GitHub Pages dağıtımını doğrula.** Yayın kararı verildiğinde hedef deponun Pages desteğini kontrol et. HTTPS altında mikrofon, yedek taşıma, alt dizindeki varlıklar ve video indirmeyi test et. Kullanıcı projeleri site paketine girmemeli.

### 12 için doğrulama adımları

- [x] Üretim paketini statik dosya listesiyle sınırla. Yerel HTTPS altında bir depo alt yolunda kayıt, yedek taşıma, altyazı ve video indirmeyi doğrula.
- [x] Elle başlatılan Pages iş akışına yayın öncesi ve sonrası tarayıcı testleri ekle.
- [ ] Yetkili bir hedef depoda Pages desteğini kontrol et, yayın seçildiğinde canlı adresi doğrula. Canlı test sentetik mikrofon kullanır. Kişisel bir kayıtla ayrıca P0 / 02 kontrolünü yap.
