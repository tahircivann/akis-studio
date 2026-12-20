# Akış Studio

[Durum özeti](DURUM.md) · [Görev listesi](TASKS.md) · [Test ve ölçüm sonuçları](RESULTS.md)

Bir yazılım problemini diyagramlarla ve kendi sesinle anlat. Yatay YouTube videosu ve dikey Shorts hazırlayabilirsin. Mikrofon kaydı, dosyadan ses ekleme, sahne düzenleme, animasyon, önizleme ve kodlama tarayıcıda çalışır.

## Hazır ZIP'ten çalıştırma

1. ZIP dosyasını çıkar. Node.js 24 LTS kullanılması önerilir.
2. Çıkardığın `akis` klasöründe terminal açıp `node start.mjs` çalıştır. Windows'ta `Baslat.cmd`, macOS'ta `sh Baslat.command` da aynı komutu çalıştırır.
3. Güncel masaüstü Chrome veya Edge ile **http://127.0.0.1:4173/** adresini aç. Terminali açık tut. Durdurmak için Ctrl+C kullan.

Hazır pakette derlenmiş `dist` dizini bulunur. Bu yüzden ilk çalıştırma için npm kurulumu, internet, FFmpeg, hesap veya API anahtarı gerekmez. HTML dosyasını çift tıklamak yerine yerel sunucuyu kullan. Sunucu yalnızca bu bilgisayarın ağ arayüzünde dinler ve sadece derlenmiş statik dosyaları sunar. Farklı bir port kullanmak istersen PORT ortam değişkenini ayarla.

## İlk video

1. İlk açılışta beş sahnelik bir örnek hazırdır. **Ses kaydet** ile ilk sahneyi anlat. Kamera ve model kurulumu gerekmez. Kendi konuna geçmek için **Boş proje** seç.
2. **Kaydı durdur → Kaydı dinle** ile o sahneyi kontrol et. Notlarını büyük görmek için kayıt sırasında genişlet simgesini kullan. Duraklatabilir ve sürdürebilirsin. Sahne süresi ses uzunluğuna göre yukarı yuvarlanır.
3. **Ayarları aç** ile başlığı, animasyonu ve süreyi değiştir. **Odaklan** ile seslendirmeye dön. Zaman çizelgesinde bir sonraki sahneyi seç. Uygulama yeniden açıldığında son projenin son seçili sahnesine döner.

### Kayıttan önce

- İstersen **Prova** ile mikrofon seçip beş saniyelik deneme kaydı al. Dinle ve **Kayda geç** seç. Prova sesi projeye eklenmez. Mikrofon iznini reddedersen yeniden deneyebilir veya **Ses yükle** ile mevcut bir ses dosyası seçebilirsin.
- Seviye göstergesi kısa aralıklarla örneklenen tepe değerini dBFS cinsinden verir. Sessizlikte giriş aygıtını, taşma riskinde giriş düzeyini kontrol et. Gösterge kayıt boyunca her tepeyi yakalayamayabilir.

### Kayıt kesilirse

- Tarayıcının bildirdiği boş alan yaklaşıktır. Kayıt sırasında parçalar numaralanarak bu tarayıcıya yazılır. Önceki ses, yeni kayıt başarıyla kaydedilene kadar korunur.
- Sekme kapanırsa aynı adresi ve tarayıcı profilini aç. **Yarım kalan kaydı incele → Yeni projeye kurtar** ile sesi ayrı bir projeye al. Süre, birlikte çözülebilen ses verisinden ölçülür. Son yazılmamış veya eksik bölüm kaybolabilir. Ses parçalarıyla birlikte kaydedilen diyagram işaretleri de kurtarılır.
- Kayıt süresine kıyasla bir saniyeden fazla ses eksikse yeni ses otomatik uygulanmaz. Mikrofon koparsa ya da yer biterse **Ham sesi indir** ile eldeki veriyi sakla. Bellekteki kısmı indirmeden sekmeyi kapatma. Eksik ses dosyaları her oynatıcıda açılmayabilir. Kurtarma veya onaylı silme yalnızca seçili geçici kaydı temizler.

### Kurgu ve çıktı

- **Kaydı düzenle** ile baştan istediğin kadar saniye kes, sahne süresini ayarlayıp sondan kırp veya ses düzeyini değiştir. Kayıt kısa ise kalan kısım sessizdir. Yeni bir kayıt eskisinin yerini alır. İlk kaydı saklamak istiyorsan önce orijinali indir.
- Oynatma çubuğundan sahnenin içindeki bir noktaya git. Makas düğmesi en yakın 0,1 saniyede böler. İki bölüm aynı orijinal kaydın ardışık kısımlarını kullanır. Bir cümleyi çıkarmak için iki kesim yapıp aradaki sahneyi sil. Kopyalama ve sıralama düğmeleri veya sürükle bırak ile düzenle.
- **Dışa aktar** ekranında sesini ve görüntüdeki yazıları kontrol ettikten sonra 720p veya 1080p seç. **Videoyu oluştur** bittiğinde videoyu indir. Kapak görseli ilk sahneden alınır. Bölüm listesi düz metindir. YouTube'a yükleme sana aittir.
- Klavye odağı bir form kontrolünde değilken boşluk oynatır veya duraklatır. Sol ve sağ oklar bir saniye ilerler veya geri gider.

## Ses, altyazı ve dikey video

**Konuşma metni.** Sahnenin konuşma notları (YAML'da `notes` ya da `say`) okunacak metindir. Okuma ekranı kayıt sırasında metni cümle cümle gösterir: o anki cümle vurgulanır ve kendi okuma hızınla ilerler (kayıtların varsa onlardan ölçülür, yoksa dakikada 130 sözcük). Geride ya da ileride kalırsan ↑ ↓ tuşları veya cümleye tıklama yerini düzeltir. Kayıt bitince altyazılar bu metinden üretilir ve kayıttaki konuşmaya hizalanır: cümle sonları sesteki duraklamalara oturur, her altyazı telefonda en çok iki satırdır. Hizalama sesin yalnızca şiddetine bakar, cihazda çalışır, ağ kullanmaz. Notların altındaki **Metinden altyazı** düğmesi bunu istediğin an yeniden yapar. Kayıt yoksa **Metin ~N sn · süreyi uydur** sahne süresini okuma hızına göre önerir; olaylar ve altyazılar sahneyle birlikte ölçeklenir.

1. **Kaydı düzenle** ekranında ses dalgasının iki kenarını sürükle veya başlangıç ve süreyi 0,1 saniye adımlarla yaz. Dinle ile seçimi kontrol et. Geri al ve yinele düğmeleri ya da Ctrl/Cmd+Z ve Ctrl/Cmd+Shift+Z son 40 düzenlemeyi kapsar. Düzenleme geçmişi proje kapanınca sıfırlanır.
2. **Altyazılar → Türkçe / English → Yazıya dök** seç. Paketteki Whisper Tiny modeli tarayıcıda çalışır. Kayıt veya metin sunucuya gönderilmez. Her satırın metnini ve sahneye göre zamanını düzenle. Algılanan risklerin proje içindeki konumu uyarıda görünür. Otomatik dökümden sonra altyazı dışında belirgin ses kalırsa ilk boşluğun zamanını gösterir. Gürültü de bu uyarıyı tetikleyebilir. Hatalı tanımalar ve eksik cümleler olabilir. Kaydı mutlaka dinle. Ses ve altyazı birbirinden bağımsızdır.
3. **Uygula** ile satırları sahneye ekle. Seçilen sahne için SRT veya VTT indirebilirsin. Tüm video için **Dışa aktar** ekranında gizlilik onayı verince seçili sahnelerin birleşik altyazılarını indirebilirsin. Videoya gömmek isteğe bağlıdır.
4. Oynatıcının **16:9** düğmesi **9:16** önizlemesine geçer. **Dışa aktar → Shorts** altında sahneleri seç. Dikey çıktı 1080 × 1920 veya 720 × 1280 olur. Azami süre 180 saniye. Başlık, diyagram ve altyazı için ayrı alanlar ayrılır.
5. **Yeni proje → Hazır konu seç → Dayanıklı API tasarımı** ile istek kotası, yeniden deneme ve devre kesici animasyonlarını hem normal akışta hem hata durumunda incele.

### Soğuk açılış

Video, bölümün en çarpıcı anıyla açılır: üç saniye boyunca bir parça kırmızıya döner, sayaç 27'ye çıkar ya da istek dalgası gelir; ekran kararır, "Nasıl buraya geldik?" yazar ve bölüm baştan başlar. An olaylardan seçilir: hata en ağır basar, sonra uyarı notları, büyük sayılar ve kalabalık trafik. En güçlü olay sorunun gelmesinden önce tam görünür.

- YAML'da en üstte `hook: true`. Yalnızca bir sahneden almak için `hook: 4`. Belgeden üretilen taslaklarda açık gelir; eski projelerde kapalıdır.
- Stüdyoda **Dışa aktar → Soğuk açılış**. Seçilen anı yanında gösterir (ör. "Sahne 4, 13,6. saniyeden 3 sn"). Shorts'ta an seçili sahnelerden aranır.
- Açılış, kaynak sahnenin görüntüsünü, sesini, efektlerini ve altyazısını o andan itibaren kullanır. Sahne numaraları değişmez; SRT ve VTT açılışı da içerir.
- Hiç olay yoksa açılış konmaz ve bu söylenir. Komut satırında `--no-hook` kapatır.

### Sese kilitlenen hareketler

Bir sahneyi kaydettiğinde hareketler konuşmana uyar. Taslak her hareketi anlatıldığı cümleye göre yerleştirir; kayıttan sonra uygulama her cümlenin sesteki başlangıcını bulur ve hareketleri cümleleriyle birlikte kaydırır. "Herkes aynı anda tekrar dener" cümlesini 5,6. saniyede söylersen sayaç ve kırmızı servis de 5,6. saniyede gelir, taslaktaki 4. saniyede değil. Bir cümlenin ortasındaki hareket, iki cümle arasındaki payını korur. Trafik başlangıçları da kayar.

- Kayıt sırasında 1–5 tuşlarıyla bastığın işaretler zaten doğru yerdedir; onlara dokunulmaz.
- Sahne her cümlenin başladığı yeri saklar (YAML'da `said`). Yeniden kaydedersen hareketler eski kayıttan yenisine kayar; aynı kayıt hiçbir şeyi oynatmaz.
- Metni değiştirip cümle sayısı tutmazsa hareketler olduğu yerde kalır; elle düzelt.
- Komut satırında: YAML'ın adını verdiği bir kayıt varsa ve sahnede `said` yoksa hareketler kayda kilitlenir. `--fit` sahneyi kaydın süresine uzatır. İstemiyorsan `--no-lock`.
- Cümleleri bulmak için yalnızca sesin şiddetine bakılır (duraklar). Cümle aralarında kısa bir nefes payı bırakmak kilidi kesinleştirir.

### Ses efektleri

Ekranda olan şey kulağa da gelir. Veri akışı kısa bir hışırtı, hata boğuk bir vuruş, düzelme iki notalı bir ton, sayaç ve tamamlanan adım tık, not küçük bir "pop", kamera geçişi yumuşak bir hışırtıdır. Terminal komutları yazılırken tuş sesi duyulur, çıkış kodu sonucu söyler. Kalabalık trafikte başarısız istekler seyrek ve yumuşak bir tıkla duyulur (en çok 0,15 sn'de bir).

- **Stil → Ses efektleri** ile aç, **Düzey** ile ayarla. YAML'da en üstte `sfx: true` ya da `sfx: 0.5`. Belgeden üretilen taslaklarda açık gelir; eski projelerde kapalıdır.
- Önizleme, stüdyonun dışa aktarması ve `npm run render` aynı sesi verir.
- Sesler dosyadan değil, koddan üretilir: lisans sorunu yok, aynı proje her seferinde aynı sesi verir.
- Anlatım sürerken her efektin tepesi, o andaki konuşmanın tepesinin en az 12 dB altında tutulur. Sessiz anlarda efekt kendi düzeyinde çalar.
- Kaydı olmayan sahneler de efektleri taşır; böylece sessiz taslak bile canlı duyulur.

### Okuma süresi

Okunurluk denetimi yazının boyutunun yanında ekranda ne kadar kaldığına da bakar. Kısa kalan yazı, sahnesi ve saniyesiyle **Süre** başlığı altında listelenir: stüdyoda Stil ve YAML panellerinde, `npm run render` raporunda.

- **Not, başlık ve terminal yanıtı:** harf sayısı / 15 + 1,5 saniye ekranda kalmalı. Not, aynı yerdeki bir sonraki not onu değiştirene ya da sahne bitene kadar görünür sayılır.
- **Altyazı:** sesle birlikte okunduğu için saniyede en çok 17 harf.
- Uyarıdır, video yine üretilir. `--strict` ile render durur.
- Belgeden üretilen taslak, notları okunacak kadar erken yerleştirir.
- Soğuk açılış bilinçli bir kısa bakıştır, denetlenmez; kaynak sahnesi kendi yerinde denetlenir.

### İzometrik görünüm

"Nasıl çalışır" anlatımı için açık zeminli, düz renkli bir görünüm. Sistem tek bir plakanın üzerinde durur. Her parça izometrik bir bloktur: üst yüzü açık, sol yüzü kendi rengi, sağ yüzü koyu ve her parça kendi renginin koyu tonuyla çevrelenir. Parlama ve degrade yoktur. Bağlantılar kesik mürekkep çizgisi, istekler mürekkep halkalı düz noktalardır. Odak dışındaki parçalar zemine doğru solar, hata ve yavaşlama renkle ve yazıyla gösterilir.

- **Stil → İzometrik · açık zemin** ile seç. YAML'da en üstte `theme: izometrik`, ya da tek sahnede `theme: izometrik`.
- Koyu zemin isteyenler için **İzometrik · gece mavisi** (`theme: izometrik-gece`): aynı parçalar ve plaka, gece mavisi zemin ve renkler; parçalar kendi canlı renklerini korur.
- Bütün parça türleri (istemci, sunucu, veritabanı, önbellek, kuyruk, yük dengeleyici, işçi, kullanıcı, kilit, saat, terminal, dosya, bulut) bu görünümde ayrı çizilir. Yerleşim, etiketler, notlar, kamera ve okunurluk denetimi aynı kalır.
- Kod ve terminal panelleri koyu kalır; açık zeminde ekran gibi durur.

## Bir teknik soruyu videoya dönüştür

1. **Yeni proje → Teknik sorudan sahne planı** ile sorunu ve kime anlatacağını yaz. **Pilot ders** seçeneğinde çift sipariş, eşzamanlı yeniden deneme ve eski önbellek verisi örnekleri bulunur.
2. **Sahne planı** içinde iki açılışı dene. Gözlem, neden, çalışır örnek, çözümün bedeli ve son karar kartlarını düzenle. Prova sonrası süre tahminini güncelle. Sahnelere uygularken mevcut seslendirmelerin değişeceğini belirten uyarıyı oku.
3. Kayıt veya oynatma sırasında 1 ile isteği, 2 ile zaman aşımını, 3 ile tekrarı, 4 ile başarılı yanıtı işaretle. 5 hareketi dondurur. **İşaretler** panelinde zamanı düzelt. Kayıt duraklatıldığında tuşlar işaret eklemez.
4. **Kod** ile satırı ve diyagram düğümünü bağla. **Altyazılar** içinde konuşmayı dinle, eksik aralıkları ve terimleri kontrol et. **Cümle düzelt** ile bir bölümü kes veya seçtiğin mikrofonla yeniden oku. Uygulamadan önce iki sürümü dinleyebilirsin.
5. **Stil** bölümünde telefon ve TV görünümünü kontrol et. İstersen **Projelerim → Ölçümler** bölümünden üretim süresini ve izleyicinin konuyu anlayıp anlamadığını takip et.

## Ekran demosu

1. Zaman çizelgesinde **Ekran demosu** düğmesini aç. **Ekran seç** ile tarayıcının paylaşım penceresinden sekme veya pencere seç. **Video yükle** de MP4 ve WebM dosyalarını kabul eder.
2. Özel bilgilerin bulunduğu sabit alanın üzerine bir dikdörtgen çiz. Maske, video kaydedilirken veya içe aktarılırken görüntüye işlenir. Hareket eden özel bilgiler için demoyu ayrıca izle. Tek klip en fazla 60 saniye ve 32 MB olabilir.
3. **Yumuşak kamera hareketi** seçeneğini aç. Kaynak görüntüde başlangıç ve bitiş odaklarını seç veya kaydırıcılarla ayarla. Geçişin zamanını ve yakınlaştırmayı düzenle. Ardından görüntüyü kontrol edip **Araya ekle** ile demoyu bir sonraki sahneye yerleştir.
4. Diyagramlarda olduğu gibi sahneye mikrofonla anlatım ve altyazı ekleyebilir, sahneyi bölebilir ve 16:9 veya 9:16 düzeninde dışa aktarabilirsin. Ekran ve yüklenen dosya yalnız görüntü sağlar. Paylaşım işlevi güncel masaüstü tarayıcılarda kullanılabilir.

## Günlük öğrenim ve mülakat

**Yeni proje → Günlük notlarımdan oluştur** ile her satır bir sahne olur. Başlık ile konuşma notunu dikey çizgiyle ayırabilirsin.

```text
İstek | Bir API isteği neden tekrar gönderilir?
Çözüm | Aynı işlemin iki kez yazılmasını önlemek için bir anahtar kullanabiliriz.
Veri katmanı | Veritabanında benzersizlik kısıtı eşzamanlı istekleri nasıl etkiler?
```

Şablon seçimi anahtar sözcüklerle yapılır. Otomatik seçimi sahne ayarlarında değiştirebilirsin. Hazır konu havuzunda önbellekleme, yük dengeleme, asenkron mesajlaşma, idempotency ve dayanıklı API tasarımı var. Sıfırdan başlamak için boş proje seç. 17 sahne türü projeler arasında yeniden kullanılır.

**Mülakat → Bugünkü tekrar** tüm projelerde zamanı gelen kartları tek sırada gösterir. Provayı başlatınca cevap süren ölçülür. Mikrofon kaydı yapılmaz. Zorlandığın konular tekrar sayılarına göre sıralanır. Tek projeyle çalışmak için aşağıdan proje seç, kendi cevabını sözlü veya yazılı ver, örnek cevabı aç ve kendini değerlendir. Yazdığın deneme cevabı saklanmaz. Biliyorum seçimi 1, 3, 7, 14, 30, 60 günlük tekrar aralıklarını uygular. Tekrar et seçimi kartı bugüne alır. Kartları ekleyebilir, düzenleyebilir veya silebilirsin.

## Gizlilik ve yedekleme

- Yalnızca kamuya açık ve genelleştirilmiş teknik bilgileri gir. Ham iş notu, kişisel veri, özel isim, adres veya erişim bilgisi kullanma. Engellemek istediğin adları **Ayarlar → Ek yasaklı sözcükler** alanına virgülle ayırarak yaz. Liste yalnızca ayarladığın tarayıcı ve site adresinde saklanır.
- Metin filtresi bazı adları, belirteçleri, bağlantıları ve adresleri yakalar. Otomatik kontrol eksiksiz değildir. **Kayıt bekliyor** uyarısında düzenleme yalnızca bellekte kalır. İlgili alanı düzelt veya **Taslağı geri al** ile son güvenli düzenlemeye dön. Önceden kaydedilmiş projeler ve indirilmiş dosyalar yeni kurallar eklenince kendiliğinden temizlenmez. Yalnızca Yazıya dök seçilen sahneler konuşma tanımadan geçirilir. Dışa aktarmadan önce her sahneyi izle ve dinle. Metin taraması görüntüyü ve sesi denetlemez.
- Projeler ve sesler IndexedDB'de, tercihler ve günlük sayaç localStorage'da tutulur. Şifreleme veya hesap eşitlemesi yoktur. Tarayıcı verileri silinirse veya depolama kotası aşılırsa kayıtlar kaybolabilir. Gizli pencere kullanma.
- **Projelerim → Yedek indir** ile `.akis` dosyası al. **Yedek aç** içeriği ayrı proje olarak ekler. Yedekler konuşma notlarını, orijinal sesleri ve kartları içerir. Bunları herkese açık bir depoya koyma.
- Her tarayıcı ve site kökeninin deposu ayrıdır. localhost, 127.0.0.1, farklı portlar ve GitHub Pages arasında taşımak için yedek kullan. Aynı alan adındaki farklı GitHub Pages yolları depolamayı paylaşabilir. Başka uygulamaların erişmesinden endişe ediyorsan yerel sürümü kullan.

## YAML ile proje

Projenin tamamı tek bir YAML dosyasıyla yönetilebilir: sahneler, diyagram, alanlar, trafik, olaylar, kod paneli, altyazılar ve kartlar.

- Stüdyoda **YAML** düğmesi projeyi metin olarak açar. Yazdıkça hatalar satır numarasıyla gösterilir ve imlecin bulunduğu sahne 16:9 ile 9:16'da önizlenir. Gizlilik ve okunurluk denetimleri burada da çalışır. Geçersiz metin uygulanmaz.
- **Projelerim → YAML indir** yalnızca metni indirir. **Yedek aç** `.yaml` dosyasını da açar; kayıtlar bu durumda gelmez.
- `.akis` yedeği artık bir `project.yaml` ve yanında adıyla duran kayıtlardan oluşur (`ses-01.webm`, `demo-02.webm`). Zip açılıp YAML düzenlenebilir ve tekrar sıkıştırılabilir. Eski yedekler de açılır.
- Elle yazmak için kısa yazımlar var. Kimlikler kendiliğinden üretilir; düğümde `item`, `hue` ve `scale` verilmezse `rack`, `blue` ve `0.6` kullanılır.

```yaml
name: İki depodan güvenli silme
scenes:
  - title: Önce kuru çalıştır
    kind: flow
    seconds: 10
    voice: ses-01.webm        # isteğe bağlı, yedekteki dosyanın adı
    diagram:
      nodes:
        - { id: tool, item: worker, hue: green, x: 450, y: 450, label: Silme aracı }
        - { id: db, item: data, x: 1150, y: 450, label: Veritabanı }
      edges:
        - tool -> db
      groups:
        - { id: cloud, label: Bulut projesi, hue: purple, nodes: [db] }
    events:
      - { t: 0.5, focus: tool }
      - { t: 1.0, note: tool, text: Önce kuru çalıştır }
      - { t: 2.0, send: tool -> db, text: SQL }
      - { t: 3.0, count: Silinecek satır, value: 1240 }
      - { t: 4.0, state: db, is: ok }   # slow, fail, ok ya da none
      - { t: 5.0, camera: db, zoom: 1.8 } # yaklaş; camera: null geniş plana döner
      - { t: 6.0, focus: null }         # odağı kaldır
      - { t: 7.0, type: hold }          # istek senaryosu işaretleri: request, timeout, retry, success, hold
cards:
  - { q: Neden önce kuru çalıştırma?, a: Silinecekleri önce görmek için. }
```

### Terminal ve uyarı notları

Komut satırı araçlarını anlatırken terminal satırları olay olarak yazılır. Terminal, kod panelinin yerinde durur; komutlar yazılıyormuş gibi görünür, onay isteminden yarım saniye sonra cevap yazılır, çıkış kodundan sonra yeni bir istem bekler. Metin hiçbir zaman çalıştırılmaz; gizli anahtar ve yasaklı ad denetiminden geçer.

```yaml
    events:
      - { t: 0.3, cmd: "temizle --kuru" }                 # typed: false ile tek seferde
      - { t: 1.2, out: "Veritabanı · 860 satır silinecek" }
      - { t: 1.8, ask: "Ortam adını yaz:", reply: uretim }
      - { t: 3.0, exit: 0 }                                # 0 dışında kırmızı ✕
      - { t: 1.0, note: tool -> db, text: Sayılar farklıysa araç durur, tone: danger }
      - { t: 4.0, note: db, text: Silinenler geri gelmez } # tone: info, warn (varsayılan), danger
```

Not en çok 80 karakterdir ve iki satıra kırılır. Bir düğüme ya da bağlantıya iliştirilir; boş yer bulamazsa uzağa konup kesik bir çizgiyle bağlanır.

## Komut satırından video

YAML ya da `.akis` dosyası, stüdyoyu açmadan tek komutla videoya dönüşür. Komut, stüdyonun dışa aktarmasıyla aynı kodu görünmez bir tarayıcıda çalıştırır. Yerel sunucu yalnızca 127.0.0.1'de açılır; hiçbir dosya bilgisayardan çıkmaz.

```bash
npx playwright install chromium
```

```bash
npm run render -- bolumler/kuyruk.yaml
```

- Çıktılar girdinin yanına yazılır: `kuyruk-16x9.mp4`, `kuyruk-9x16.mp4`, `kuyruk.srt`, `kuyruk.vtt`.
- YAML'ın adını verdiği kayıtlar (`ses-01.webm`, `demo-02.webm`) aynı klasörde aranır. Bulunamayanlar listelenir; video sessiz üretilir.
- YAML hataları satır numarasıyla yazılır ve video üretilmez.
- Gizlilik denetiminde bulgu varsa video üretilmez. Okunurluk bulguları listelenir.

| Seçenek | Ne yapar |
|---|---|
| `--out klasör` | Çıktı klasörü |
| `--format 16x9` / `9x16` | Yalnızca bir format (varsayılan ikisi) |
| `--height 720` | 720p (varsayılan 1080p) |
| `--scene 3` | Yalnızca 3. sahne; `4-6` ya da `1,4-6` gibi aralıklar Shorts için sahne seçer |
| `--plain` | Altyazısı videoya yazılmamış video; SRT ve VTT yine yazılır |
| `--sheet` | Her sahneden iki kare içeren kare sayfaları (PNG) |
| `--block adlar.txt` | Videoda geçmemesi gereken adlar, her satıra bir ad |
| `--check` | Yalnızca denetle, dosya yazma |
| `--no-say` | Konuşma metninden altyazı üretme (altyazısı olmayan sahneler metinden altyazı alır) |
| `--fit` | Metni sahneden uzun olan kayıtsız sahneleri uzat; olaylar birlikte ölçeklenir (kısaltmaz). Kayıtlı sahne kaydın süresini alır. |
| `--no-lock` | Hareketleri kayda kilitleme; YAML'da yazıldıkları zamanda bırak |
| `--no-hook` | Projede `hook` olsa da soğuk açılış koyma |
| `--strict` | Okunurluk bulgusu (okuma süresi dahil) varsa hata ver |
| `--force` | Gizlilik bulgusu olsa da üret |
| `--webm` | MP4 yerine WebM |

Çıkış kodu: 0 tamam, 1 proje ya da denetim hatası, 2 yanlış kullanım. Tarayıcı başka bir yerdeyse `CHROMIUM_PATH` ile gösterilir.

Projeler bir depoda duruyorsa, YAML her değiştiğinde videoları yeniden üreten bir iş akışı şöyle olabilir:

```yaml
on:
  push:
    paths: ['bolumler/**.yaml']
jobs:
  render:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 24 }
      - run: npm ci && npx playwright install --with-deps chromium
      - run: for f in bolumler/*.yaml; do npm run render -- "$f" --strict --out videolar; done
      - uses: actions/upload-artifact@v4
        with: { name: videolar, path: videolar }
```

### Örnek bölüm

[`examples/bolum-01`](examples/bolum-01) gerçek bir bölümün kaynağıdır: genel adlarla yazılmış belge (`tekrar-deneme.md`), ondan çıkan taslak ve elle düzenlenmiş bölüm (`bolum.yaml`, dokuz sahne, konuşma metni `say` alanında).

```bash
npm run render -- examples/bolum-01/bolum.yaml --check --fit
```

```bash
npm run render -- examples/bolum-01/bolum.yaml --fit --format 16x9
```

```bash
npm run render -- examples/bolum-01/bolum.yaml --fit --format 9x16 --scene 1,4-6 --out shorts
```

Seslendirme stüdyonun okuma ekranıyla kaydedilir; kayıt bitince altyazı sese hizalanır.

## Kendi klon sesinle anlatım (Voicebox)

Kayıt yapmadan, kendi sesinin bilgisayarındaki klonuyla seslendirme. [Voicebox](https://github.com/jamiepine/voicebox) açık kaynaklı, yerel çalışan bir ses stüdyosu. Metin ve ses bilgisayardan çıkmaz; yalnızca `127.0.0.1` üzerindeki Voicebox kullanılır.

1. Voicebox'ı kur ve aç. 10–20 saniyelik net bir Türkçe kayıtla kendi ses profilini oluştur. Profilin dilini Türkçe (tr) yap ve Türkçe bilen bir motor seç (Chatterbox Multilingual). Ana motor Qwen3-TTS'in dil listesinde Türkçe görünmüyor.
2. Bölümü seslendir:

```bash
npm run voice -- examples/bolum-01/bolum.yaml
```

3. Videoları üret (ya da 2. adımda `--render` ekle):

```bash
npm run render -- examples/bolum-01/bolum-sesli/bolum.yaml
```

- Her cümle ayrı okunur ve cümleler eşit duraklarla birleştirilir (`ses-NN.wav`). Cümlelerin sesteki yeri kesin bilindiği için altyazılar konuşmaya tam oturur. Hareketler, sayaçlar ve trafik de anlatıldıkları cümleyle birlikte kayar. Sahne süresi sese uyar.
- Sonuç `<ad>-sesli/` klasörüne yazılır: yeni YAML ve kayıtlar. Özgün dosya değişmez.
- Kendi sesinle kaydettiğin sahneler olduğu gibi kalır; yalnızca kaydı olmayan sahneler seslendirilir.
- Okunan cümleler `~/.cache/akis/ses` altında önbelleğe alınır. Metni değiştirip özgün dosyada yeniden çalıştırınca yalnızca değişen cümleler yeniden okunur.
- Birden çok profil varsa `--voice Ad`, başka bir motor için `--model chatterbox`, belirli sahneler için `--scene 4-6`, önbelleği atlamak için `--fresh`.
- Voicebox kapalıysa, profil yoksa ya da profilin dili Türkçe değilse komut ne yapılacağını söyler.

Dikkat: Chatterbox her çıktıya duyulmayan bir filigran ekler. OmniVoice motorunun lisansı ticari kullanıma kapalıdır; para kazanan bir kanalda kullanma. YouTube'a yüklerken gerçekçi yapay ses için "değiştirilmiş veya yapay içerik" bildirimi gerekebilir. Yalnızca kendi sesini klonla.

## Belgeden video

Bir Markdown runbook ya da not, iki komutla videoya dönüşür. Model gerekmez; yerel bir Ollama modeli varsa anlatım daha doğal olur.

```bash
npm run draft -- runbook.md
```

```bash
npm run render -- runbook.yaml
```

İkisini tek seferde yapmak için `npm run draft -- runbook.md --render`. Stüdyoda aynı iş **YAML → Belgeden taslak** ile yapılır: belgeyi yapıştır, **Taslağa çevir** de.

| Belgede | Videoda |
|---|---|
| `## Başlık` | Bir sahne. İlk `# Başlık` ve altındaki paragraf açılış sahnesi olur. |
| `bash`/`sh` bloğu, `$ komut` satırları | Terminal: komut, çıktı; `Ortam adını yaz: uretim` gibi satırlar onay istemi ve cevabı. |
| Numaralı ya da madde listesi | Düğümün altında adım listesi; adımlar sırayla "sürüyor" ve "bitti" olur. |
| `> [!NOTE]`, `> [!WARNING]`, `> [!CAUTION]`, `Not:`, `Uyarı:`, `Dikkat:` | Bilgi, uyarı ve tehlike notları. |
| Veritabanı, önbellek, kuyruk, servis, araç… sözcükleri | Diyagramdaki parçalar. Bir bölüm parça adı vermiyorsa önceki sahnenin parçaları sürer; iki eski parçayı anıp en çok bir yenisini geçen bölümde de resim korunur. |
| "yavaşlar", "çöker", "hata döner", "toparlanır", "devre kesici açılır/kapanır" | Fiilin yanındaki parça sarı, kırmızı ya da normal olur; anlatımda geçtiği anda. |
| "üç kez … yirmi yedi istek", "10, 100, 1000" | Sayaç: 0 → 3 → 9 → 27. Sayı metinde yoksa sayaç da yok. |
| "herkes", "aynı anda", "binlerce", "dalga" | Zincir boyunca yüzlerce istek; metin bir hata söylüyorsa hata orada, "rastgele/dağıt" geçiyorsa tekrar denemeler dağıtılır. Bir önceki sahnenin hatasını düzelten sahne aynı yükü yarım hatayla gösterir. |

**İç adlar.** Kod gibi yazılmış adlar (`user_sessions_v2`, `OrderService`, `cache-main`, `MAX_ROWS`) belge okunmadan önce aynı biçimde genel adlarla değiştirilir (`tablo_a`, `ServisA`…). Eşleme yalnızca ekranda gösterilir, dosyaya yazılmaz; asıl adlar yasaklı listeye girer ve videoda geçerlerse üretim durur. Genel bir terimi korumak için `--keep dry-run,json_path`.

**Yerel model.** `ollama pull qwen3:4b` yeterli. Komut kurulu modellerden uygun olanı kendisi seçer (`--model gemma3:4b` ile değiştirilebilir, `--no-model` ile kapatılır). Küçük modellerin iyi yaptığı küçük işler verilir:

- Her bölüm ayrı bir istek; model yalnızca o bölümü görür. İstekte JSON şeması, sıcaklık 0 ve sabit tohum var: aynı belge aynı taslağı verir.
- Model yalnızca anlatım metnini ve ekrandaki parçaları seçer. Konumlar, zamanlama, komutlar, çıktılar ve adımlar belgeden gelir; model komut uyduramaz.
- Her yanıt denetlenir: şema, var olmayan parçaya akış, Türkçe olması, gizlilik ve belgede olmayan sayı. Hatalı yanıt, hataları gösterilerek bir kez düzelttirilir; yine olmazsa o bölüm belgeden kalır.
- Yanıtlar içerikle önbelleğe alınır (`~/.cache/akis/taslak.json`, stüdyoda oturum boyunca). Bir bölümü değiştirip yeniden çalıştırınca yalnızca o bölüm modele gider. `--fresh` önbelleği atlar.
- Model bellekte 15 dakika tutulur; bölümler arasında yeniden yüklenmez. Komut sonunda token, önbellek ve düzeltme sayısı yazılır.
- Yalnızca bu bilgisayardaki Ollama (127.0.0.1) ve yerel modeller kullanılır; adı `cloud` içeren modeller seçilmez.

Sonuç süresi 3–5 dakikalık hedefle karşılaştırılır; kısa ya da uzunsa söylenir. Taslak yazılmadan önce stüdyonun YAML ve gizlilik denetiminden geçer, okunurluk bulguları listelenir.

## İsteğe bağlı Ollama

Sadece localhost ve 127.0.0.1 üzerinden açılan sürümde etkin. Şablonlarla çalışmak hiçbir token harcamaz. Yerel model gerekiyorsa güncel Ollama kur, `ollama pull qwen3:4b` ile modeli indir ve Ollama servisini başlat. **Ayarlar** bölümünde model adıyla günlük token hedefini belirle. **Yeni proje → Ollama ile taslak oluştur** seç. Yalnızca cihazda çalışan modelleri kullan. Onayladığın başlık ve notlar yerel Ollama servisine gider. Ses gönderilmez.

**Kısa** biçimde model beş alan üretir, uygulama bunları üç sahneye ve beş karta dönüştürür. Çıktı sınırı 420 tokendır. **Tam** biçimde tüm taslağı model üretir ve sınır 850 tokendır. Giriş tokenları ayrıca sayılır. Ayarlarda son isteğin süresini ve tokenlarını kontrol et. Model çalışmaz veya yanıt tekrar içerirse notlarını koruyarak şablona geçebilirsin.

Adres sabittir (`http://127.0.0.1:11434/api/generate`). Tarayıcı kökeni engellenirse Ollama'nın OLLAMA_ORIGINS ayarında sadece kullandığın yerel arayüz adresine izin ver. Sayaç, başarıyla alınan yanıtların prompt_eval_count ve eval_count değerlerini toplar. İstek öncesinde tahmini pay ve çıktı sınırı kullanılır. Bu bir faturalandırma garantisi değildir. Modelin teknik doğruluğunu kontrol et.

## GitHub Pages

Statik derlemenin adresleri görecelidir. Bir repo alt dizininde de çalışır.

1. Proje kökünü, gizli `.github/workflows/pages.yml` dosyasıyla birlikte kendi GitHub deposuna ekle. Sesleri, yedekleri, yerel ayarları ve test dosyası çıktılarını ekleme. `.gitignore` bu amaçla dahil edildi.
2. Deponun **Settings → Pages → Build and deployment → Source** alanından **GitHub Actions** seç.
3. **Actions → Pages → Run workflow** çalıştır. Kod gönderimi tek başına siteyi yayınlamaz. İş akışı birim testlerini çalıştırır, derler, yerel HTTPS testini yapar ve yalnızca `dist` içeriğini yayınlar. Son adım yayınlanan URL’yi sentetik mikrofonla ayrı bir tarayıcı profilinde test eder. Erişimi kısıtlı sitelerde bu test oturum açamaz.
4. Oluşan HTTPS adresini aç. Mikrofon iznini bu alan adına ayrıca ver. GitHub Pages sürümünde Ollama seçeneği yoktur. Whisper tarayıcıda çalışır. Statik dosyalara API anahtarı koyma.

## Kaynaktan geliştirme

Node.js 24 ve curl gereklidir. İlk derlemede npm bağımlılıklarına ek olarak sabit sürümlü Whisper Tiny dosyaları Hugging Face üzerinden alınır ve SHA-256 ile doğrulanır. Model ağırlıkları Git geçmişine dahil edilmez. Hazır uygulama ZIP dosyası model dahil çevrimdışı çalışır.

Kaynak kodundan başlamak için aşağıdaki komutları kullan. Geliştirme sunucusunu son komutla açabilirsin.

```sh
npm ci --ignore-scripts
npm test
npm run build
npm run dev
```

`npm run build` çıktıyı yeniler. Üretim derlemesini test etmek için `npm run e2e` çalıştır. Test, sistemdeki /usr/bin/chromium, CHROMIUM_PATH ortam değişkeni veya `npx playwright install chromium` ile kurulan tarayıcıyı kullanır. Test profili ayrıdır. Mikrofon ve Ollama API yanıtı simüle edilir. Gerçek video dosyaları test-output altında oluşur. Test kendi geçici HTTPS sunucusuyla /studio/ alt yolunu kullanır. Test sertifikası için OpenSSL gereklidir. `npm run test:shorts` ile dikey örnek videoyu, altyazılarını ve düzenlenebilir .akis yedeğini oluşturabilirsin.

React + TypeScript + Vite arayüzü, Three.js ortografik kamerası ve sahne dönüşümleri, Canvas 2D çizimi, Web Audio ve WebCodecs / Mediabunny kodlama. AAC desteklenmediğinde yerel WASM kodlayıcısı gerektiğinde yüklenir. Üçüncü taraf lisansları public/NOTICE.txt içindedir.

### Sınırlar

- Proje başına 40 sahne ve 25 kart. Sahne başına 0,1–600 saniye, içe aktarılan ses başına en fazla 80 MB. Tek videoda en fazla 15 dakika, yedek içe aktarmada 300 MB.
- Doğrudan diske yazma desteklenen tarayıcılarda kullanılabilir. 3 dakika ve üzerindeki projelerde varsayılan olarak açıktır. Diğer durumlarda çıktı bellekte hazırlanır. Uzun videolarda sekmeyi açık tut ve gerektiğinde 720p seç. MP4 için H.264, WebM için VP9 kodlama desteği gerekir. Cihazına bağlı olarak tarayıcı her ikisini de sunmayabilir.
- Kendi sesini kaydetme ve sahne temelli video düzenleme odaklıdır. Kamera çekimi, harici videoyu içe aktarma ve otomatik yayınlama dahil değildir.

### Kayıt ve gizlilik testleri

Üretim derlemesinden sonra aşağıdaki testler ayrı tarayıcı profillerinde, yerel sunucu üzerinde çalışır.

| Komut | Doğruladığı davranış |
|---|---|
| `npm run test:studio` | Mobil kullanım, mikrofon provası, izin reddi, cihaz kaybı, depolama hataları ve önceki veritabanının yükseltilmesi |
| `npm run test:recovery` | 60 saniye sonra sekmeyi kapatma, tek kopya kurtarma, ham dosya indirme, önceki sesi koruma |
| `npm run test:privacy` | Yapıştırma, geri alma, bölünmüş altyazı, yerel model girişleri, yedek ve yeniden yükleme |
| `npm run test:demo` | Ekran paylaşımı iptali, maskeli kayıt ve içe aktarma, iki odak, proje yedeği ve MP4. FFmpeg gerekir. |
| `npm run test:sync` | Beş dakikalık yapay ses, duraklatma, bölme, sıralama ve MP4 ölçümü. FFmpeg gerekir. |

Kısa bir senkron denemesi için `SYNC_DURATION=10 npm run test:sync` kullanabilirsin. Ölçümün kapsamı ve fiziksel cihaz kontrolü [test raporunda](RESULTS.md).
