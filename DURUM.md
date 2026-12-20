# Akış Studio · Durum

**20 Aralık 2026** · [Canlı stüdyo](https://tahircivann.github.io/akis-studio/) · [Kullanım](README.md) · [Görev sırası](TASKS.md) · [Test ve ölçüm sonuçları](RESULTS.md) · [Açık görevler](https://github.com/tahircivann/akis-studio/issues?q=is%3Aissue%20is%3Aopen%20sort%3Acreated-asc)

Bu sayfa projenin tek bakışta özetidir: bir video bugün nasıl üretilir, hangi özellik hangi görevle geldi, ne bitti, ne sırada, senden ne bekleniyor. Ayrıntı için bağlantılı belgelere bak. Her görev bittiğinde README, RESULTS ve TASKS ile birlikte bu sayfa da güncellenir.

İşaretler: ✅ otomatik ya da hazır · 🟡 araç var, elle adım gerekiyor · ❌ henüz yok.

## Bir video nasıl üretilir?

| Adım | Nasıl | Otomasyon |
|---|---|:---:|
| 1. Konu ve belge | Markdown runbook ya da not yaz. Ya da stüdyoda **Teknik sorudan sahne planı** ile başla. | 🟡 |
| 2. Taslak | `npm run draft -- belge.md`. Sahneler, diyagram, terminal, adım listesi, notlar, durum değişimleri, sayaç ve trafik belgeden çıkar. Yerel Ollama varsa anlatım daha doğal olur. | ✅ |
| 3. Kontrol | Stüdyoda **YAML** ile aç, sahneleri izle. Gizlilik ve okunurluk denetimi her adımda çalışır. | 🟡 |
| 4a. Ses: kendi kaydın | Stüdyoda okuma ekranıyla cümle cümle kaydet. Altyazılar metinden üretilip sese hizalanır, hareketler cümlelerle birlikte kayar. | 🟡 |
| 4b. Ses: klon sesin | `npm run voice -- bolum.yaml`. Voicebox ile her cümle okunur; altyazı, hareket ve süre sese göre ayarlanır. Türkçe kalitesi henüz denenmedi. | ✅ |
| 5. Video | `npm run render -- bolum.yaml` ya da stüdyoda **Dışa aktar**. Aynı kaynaktan 16:9, 9:16, SRT ve VTT. Olaylar ses efektiyle duyulur (`sfx: true`), video en çarpıcı anla açılır (`hook: true`). | ✅ |
| 6. Yayın | YouTube'a yükleme, başlık, kapak, açıklama. | ❌ elle |
| 7. Ölçüm | YouTube Studio'da izlenme süresi ve izleyici tutma. Stüdyoda **Ölçümler** paneli insanlı pilotlar içindir. | ❌ elle |

Tek bölümün tam örneği: [examples/bolum-01](examples/bolum-01) (tekrar deneme konusu, 9 sahne). Adım adım anlatım README'de: [Belgeden video](README.md#belgeden-video), [Kendi klon sesinle anlatım](README.md#kendi-klon-sesinle-anlatım-voicebox), [Komut satırından video](README.md#komut-satırından-video).

## Özellikler

### Kayıt ve güvenlik

| Özellik | Görev | Durum |
|---|---|---|
| Hazır örnekle tek eylemde kayıt, mikrofon provası ve seviye göstergesi | S01, S03 | Kod bitti; insanlı ilk kullanım ve gerçek mikrofon denemesi açık |
| Kesilen kaydı parçalardan kurtarma, ham sesi indirme | S02 | Kod bitti; sanal mikrofonla 60 sn'nin 59,8 sn'si kurtarıldı |
| Hassas metni kayıttan ve dışa aktarmadan önce durdurma, ek yasaklı sözcükler | S04 | Kod bitti |
| Belgedeki iç adları genel adlarla değiştirme (`tablo_a`, `ServisA`) | S37 | ✅ |

### Anlatım ve kurgu

| Özellik | Görev | Durum |
|---|---|---|
| Tek sorudan sahne planı, iki açılış | S05 | ✅ |
| Anlatıcının işaretleriyle oynayan diyagram (1–5 tuşları) | S06 | ✅ |
| Kod satırı ile diyagram düğümünü birlikte vurgulama | S07 | ✅ |
| Tarayıcıda Whisper ile altyazı, eksik konuşma uyarısı, terim sözlüğü | S08 | ✅ (Türkçe tanıma doğruluğu ölçülmedi) |
| Cümle seçip kesme ya da yeniden okuma | S09 | ✅ |
| Kanal stili, telefonda ve TV'de okunurluk denetimi | S10 | ✅ |
| Üretim süresi ve anlaşılırlık ölçüm paneli | S11 | Panel var; insanlı ölçüm yapılmadı |
| Konuşma metni, okuma ekranı, metinden altyazı | S40 | ✅ |
| Klon sesle seslendirme, cümleye göre altyazı ve hareket | S47 | Kod bitti; gerçek Voicebox ile Türkçe denemesi açık |

### Diyagram ve sahneler

| Özellik | Görev | Durum |
|---|---|---|
| Veriyle tanımlanan sahne şeması | S21 | ✅ |
| Parametrik düğüm kütüphanesi | S22 | ✅ |
| Olay motoru, 1000 isteğe kadar trafik | S23 | ✅ |
| Alanlar, bağlantı etiketleri, yeni parçalar | S32 | ✅ |
| Genel olay sözlüğü (odak, gönderim, durum, not, sayaç, adım, kamera, terim) | S33 | ✅ |
| Sıralı liste ve transaction kutusu | S34 | ✅ |
| Sahne başına kamera yönetmenliği | S26 | ✅ |
| İzometrik görünüm: açık ya da gece mavisi zemin, üç tonlu parçalar, zemin plakası | S55 | İzometrik ✅; mekanizma ve plan çizimi açık |
| Terminal paneli ve uyarı notları | S36 | ✅ |
| 9:16'da kod ve terminal sahnelerinde büyük diyagram | S43 | ✅ |

### Otomatik üretim

| Özellik | Görev | Durum |
|---|---|---|
| Bütün proje tek YAML dosyasında | S38 | ✅ |
| Komut satırından video (`render`, `--scene`, `--fit`) | S39, S41 | ✅ |
| Belgeden taslak, isteğe bağlı yerel model | S37 | ✅ |
| Taslak metne göre animasyon seçiyor: durum, sayaç, trafik, zamanlama | S42 | ✅ |
| Voicebox ile seslendirme ve cümle önbelleği | S47 | Kod bitti |
| Kayıttan sonra hareketler cümlelerin sesteki yerine kayar | S45 | ✅ (gerçek konuşmada isabet ölçülmedi) |
| En çarpıcı anla açılış, "Nasıl buraya geldik?" | S48 | ✅ (izleyiciye etkisi ölçülmedi) |
| Olaylara bağlı ses efektleri, konuşma altında kısma | S49 | ✅ (kulakla dinleme ve izleyiciye etkisi ölçülmedi) |
| Yazılar okunacak kadar ekranda kalıyor mu, denetim | S53 | ✅ (eşikler kanalda denenmedi) |

### Yayın

| Özellik | Görev | Durum |
|---|---|---|
| Aynı projeden Shorts (1080 × 1920) | 2.0, S12 | Dikey çıktı var; bağımsız Shorts kurgusu (S12) açık |
| Kapak görseli ilk sahneden | 2.0 | ✅; başlık, kapak ve açılış karşılaştırması (S13) açık |
| Ekran demosu, maske, yumuşak kamera | 2.0, S16 | Stüdyoda var; S16 kabul denemesi kapatılmadı |
| Yayın öncesi tek seferde teslim paketi | S14 | ❌ |
| İzleyici kaybını sahneye bağlama | S15 | ❌ |

## İlerleme

| Görev | Konu | Durum |
|---|---|---|
| S01–S04 | İlk kullanım, kurtarma, mikrofon, gizlilik | Kod bitti, issue açık: gerçek cihaz ve insan denemeleri bekliyor |
| [S05–S11](RESULTS.md#s05s11--teknik-anlatım-ve-kurgu) | Sahne planı, işaretler, kod, altyazı, cümle düzeltme, stil, ölçüm paneli | Tamamlandı (S11'in insanlı ölçümü yapılmadı) |
| S12–S20 | Shorts kurgusu, kapak, teslim paketi, izleyici kaybı, ekran demosu, WebGPU, uzun video, ses temizleme, kurgu asistanı | Açık |
| [S21](RESULTS.md#s21--veriyle-tanımlanan-sahne-şeması), [S22](RESULTS.md#s22--parametrik-düğüm-kütüphanesi), [S23](RESULTS.md#s23--olay-motoru-ve-çok-sayıda-istek) | Sahne şeması, düğümler, olay motoru | Tamamlandı |
| [S32](RESULTS.md#s32--alanlar-bağlantı-etiketleri-ve-yeni-parçalar), [S33](RESULTS.md#s33--genel-olay-sözlüğü), [S34](RESULTS.md#s34--sıralı-liste-ve-transaction-kutusu) | Alanlar, olay sözlüğü, transaction | Tamamlandı |
| [S38](RESULTS.md#s38--yaml-ile-proje) | YAML ile proje | Tamamlandı |
| [S26](RESULTS.md#s26--sahne-başına-kamera-yönetmenliği) | Kamera | Tamamlandı |
| [S39](RESULTS.md#s39--komut-satırından-video-üretimi) | Komut satırından video | Tamamlandı |
| [S36](RESULTS.md#s36--terminal-paneli-ve-uyarı-notları) | Terminal ve notlar | Tamamlandı |
| [S37](RESULTS.md#s37--belgeden-taslak-ve-yerel-model) | Belgeden taslak, yerel model | Tamamlandı |
| [S40](RESULTS.md#s40--konuşma-metni-okuma-ekranı-ve-metinden-altyazı) | Okuma ekranı, metinden altyazı | Tamamlandı |
| [S41](RESULTS.md#s41--ilk-gerçek-bölüm-üretim-aşaması) | İlk gerçek bölüm | Üretim bitti; seslendirme, yükleme ve ölçüm sende |
| [S42](RESULTS.md#s42--taslak-hazır-animasyonları-seçiyor) | Taslak animasyon seçiyor | Tamamlandı |
| [S43](RESULTS.md#s43--916-kod-ve-terminal-sahnelerinde-büyük-diyagram) | 9:16 büyük diyagram | Tamamlandı |
| [S47](RESULTS.md#s47--voicebox-ile-kendi-klon-sesinle-anlatım-kod) | Voicebox ile klon ses | Kod bitti; Türkçe kalite denemesi sende |
| [S49](RESULTS.md#s49--olaylara-bağlı-ses-efektleri) | Ses efektleri | Tamamlandı |
| [S45](RESULTS.md#s45--sese-kilitlenen-hareketler) | Sese kilitlenen hareketler | Tamamlandı |
| [S48](RESULTS.md#s48--otomatik-soğuk-açılış) | Soğuk açılış | Tamamlandı |
| [S53](RESULTS.md#s53--okuma-süresi-denetimi) | Okuma süresi denetimi | Tamamlandı |
| [S55](RESULTS.md#s55--izometrik-görünüm-13) | İzometrik görünüm | 1/3: izometrik bitti |
| S24, S25, S27–S31, S35, S44, S46, S50–S52, S54–S57 | Sıradaki işler | Açık |

Test durumu: `npm test` 158 birim testi geçiyor. Kare karşılaştırması, stüdyo, demo, Shorts, render, taslak ve ses için ayrı tarayıcı testleri var ([Kaynaktan geliştirme](README.md#kaynaktan-geliştirme)).

## Sırada ne var?

| Sıra | Görev | Neden |
|:---:|---|---|
| 1 | [S41 · İlk gerçek bölüm](https://github.com/tahircivann/akis-studio/issues/55) | Aracı gerçek bir yayında denemek; sonraki işleri gerçek eksikler belirler |
| 2 | [S47 · Klon sesle anlatım](https://github.com/tahircivann/akis-studio/issues/68) | Kayıt yapmadan bölüm; Türkçe kalitesi iyiyse en büyük zaman kazancı |
| 3 | [S54 · Sabit ses seviyesi](https://github.com/tahircivann/akis-studio/issues/81) | Her bölüm YouTube'un -14 LUFS düzeyinde; bölümler arasında ses farkı kalmaz |
| 4 | [S46 · Tek kayıtla bütün bölüm](https://github.com/tahircivann/akis-studio/issues/66) | Bütün bölümü tek seferde okuyup sahnelere otomatik bölmek |
| 5 | [S52 · Hareket kalitesi ve derinlik](https://github.com/tahircivann/akis-studio/issues/75) | Yaylı geçişler, odak, parallax: daha az sunum, daha çok motion design |
| 6 | [S55 · Nasıl çalışır görünümleri](https://github.com/tahircivann/akis-studio/issues/82) | İzometrik bitti; kalan renk kodlu mekanizma ve plan çizimi |
| 7 | [S50 · Simülasyondan canlı grafik](https://github.com/tahircivann/akis-studio/issues/73) | Gecikme ve hata oranı diyagramla aynı saatte; doğruluğu simülasyondan |
| 8 | [S56 · Sözcüğe kilitli hareketler](https://github.com/tahircivann/akis-studio/issues/83) | "Zaman aşımı" denildiği anda kırmızı yanar |
| 9 | [S44 · Altyazı bölmede anlam birliği](https://github.com/tahircivann/akis-studio/issues/61) | Altyazı satırları anlam ortasından kırılmasın |
| 10 | [S35 · Senaryo varyantları](https://github.com/tahircivann/akis-studio/issues/41) | Aynı diyagramda hata ve çözüm akışı |
| 11 | [S51 · Yan yana iki dünya](https://github.com/tahircivann/akis-studio/issues/74) | Önce ve sonra aynı ekranda, ortak saatle |
| 12–13 | [S24](https://github.com/tahircivann/akis-studio/issues/27), [S25](https://github.com/tahircivann/akis-studio/issues/28) · Konu paketleri | Sık konular için hazır parçalar |
| 14 | [S57 · Paralel render](https://github.com/tahircivann/akis-studio/issues/84) | Uzun bölümlerde bekleme kısalır |
| 15–19 | [S27](https://github.com/tahircivann/akis-studio/issues/30)–[S31](https://github.com/tahircivann/akis-studio/issues/34) | 3B çizim, model, ışık, sahne başına model, görsel editör (P3). Ölçüm olumlu çıkmadan gerçek 3B'ye girilmez. |

**Önerilen, onay bekliyor** (henüz görev olarak eklenmedi):

- Tek düğmeyle ses temizleme (DeepFilterNet), S19 ile birleşebilir.
- Mermaid diyagramından taslak.
- İkinci seslendirme motoru olarak dots.tts.

## Senden beklenenler

Bu adımlar yalnızca senin bilgisayarında, sesinle ya da hesabınla yapılabilir. Sonuçlar uydurulmaz; sen bildirene kadar "ölçülmedi" yazar.

1. **S41:** [Örnek bölümü](examples/bolum-01) seslendir (kendi kaydın ya da S47), YouTube'a yükle, bir hafta sonra YouTube Studio'dan ortalama izlenme süresini ve izleyici tutma eğrisini bildir.
2. **S47:** Voicebox'ı kur, Türkçe profil ve Chatterbox Multilingual ile `npm run voice -- examples/bolum-01/bolum.yaml` çalıştır. Telaffuz, teknik terimler, doğallık ve süre için kısa not ver.
3. **S01–S04:** Gerçek mikrofonla Chrome ve Edge'de beş dakikalık senkron denemesi, beş yeni kişiyle ilk kullanım denemesi ([adımlar](RESULTS.md#gerçek-ortamda-kalan-denemeler)).
4. **S48 ve S49:** Örnek bölümü açılış ve efektlerle izle; efekt düzeyi rahatsız ediyor ya da az geliyorsa söyle, varsayılanı ayarlayayım. Yayınladığında ilk 30 saniyedeki izleyici tutmayı bildir.
5. **S11:** Üç pilot derste üretim süresi ve beş izleyiciden kaçının konuyu anladığı.

## Açık kaynak araç notu

Kanal para kazanabileceği için yalnızca ticari kullanıma açık lisanslar seçilir. Lisanslar değişebilir; kullanmadan önce projenin kendi lisans dosyasını yeniden kontrol et. "Kaynaktan" kodu ya da model kartını okuyarak, "bilgiden" ise kaynağa bakılmadan yazılanlardır.

| Araç | İş | Lisans | Karar | Kontrol |
|---|---|---|---|---|
| [Voicebox](https://github.com/jamiepine/voicebox) | Yerel ses klonlama stüdyosu | Açık kaynak; motorlara göre değişir | Kullanılıyor (S47) | Kaynaktan |
| Chatterbox Multilingual | Türkçe bilen TTS motoru (Voicebox içinde) | MIT; çıktıya duyulmayan filigran ekler | Önerilen motor | Kaynaktan |
| dots.tts | 24 dil, Türkçe dahil, ses klonlama, GPU ister | Apache-2.0 | İkinci motor adayı | Kaynaktan |
| VoxCPM2 | TTS | Apache-2.0 | Türkçe desteği doğrulanmadı | Kaynaktan |
| Whisper (whisper.cpp, faster-whisper), WhisperX | Konuşma tanıma, sözcük zamanları | MIT, BSD | Aday (sözcük kilidi S56, S46) | Bilgiden |
| DeepFilterNet, RNNoise | Gürültü temizleme | MIT/Apache-2.0, BSD | Aday (S19) | Bilgiden |
| Ollama + Qwen3 | Yerel taslak modeli | MIT, Apache-2.0 | Kullanılıyor (S37) | Bilgiden |
| [Lemo-Opuscar](https://github.com/lemomo-ai/lemo-opuscar) | Claude Code için kodla yazılmış film stilleri | Kod MIT; stil belgeleri ve promptlar CC BY-NC (ürüne konamaz) | Fikir kaynağı (S53–S57); metni kopyalanmaz | Kaynaktan |
| XTTS-v2 | TTS | Coqui Public Model License, ticari değil | Kullanma | Kaynaktan |
| F5-TTS | TTS | Ağırlıklar CC-BY-NC | Kullanma | Kaynaktan |
| OmniVoice | TTS (Voicebox motoru) | CC-BY-NC | Kullanma | Kaynaktan |
| Piper Türkçe sesi | TTS, klon yok | CC BY-NC-SA | Kullanma | Kaynaktan |
| Fish Speech | TTS | Araştırma lisansı | Kullanma | Kaynaktan |
| MusicGen | Müzik üretimi | Ağırlıklar ticari değil | Kullanma | Kaynaktan |
| Seed-VC | Ses dönüştürme | GPL-3.0 olduğu yalnızca bir aynada görüldü | Doğrulanmadı | — |

Yayın için: YouTube, gerçekçi yapay ses kullanan videolarda "değiştirilmiş veya yapay içerik" bildirimi isteyebilir. Yalnızca kendi sesini klonla.
