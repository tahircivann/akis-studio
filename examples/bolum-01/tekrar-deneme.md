# Tekrar deneme neden her şeyi bozabilir?

Bir servis yavaşladı ve istekler zaman aşımına düştü. İstemci işini yaptı ve yeniden denedi. Birkaç saniye sonra yavaş olan servis tamamen çöktü. Sorun yavaşlık değil, iyi niyetli tekrar denemelerdi.

## Bir istek, üç katman

İstemci, ağ geçidi ve sipariş servisi arka arkaya duruyor. Sipariş servisi de veritabanına gidiyor. Her katman kendi zaman aşımını ve kendi tekrar deneme kuralını taşıyor.

1. İstemci ağ geçidine istek gönderir
2. Ağ geçidi sipariş servisine iletir
3. Sipariş servisi veritabanını sorgular
4. Yanıt aynı yoldan geri döner

## Zaman aşımı ne söyler?

Veritabanı yavaşladığında sipariş servisi yanıt bekler. Ağ geçidi beklemekten vazgeçer ve hata döner. Ama veritabanı işi hâlâ yapıyor. Zaman aşımı sadece beklemeyi bıraktığımızı söyler, işin durduğunu söylemez.

> [!NOTE]
> Zaman aşımı, sunucuda ne olduğunu tek başına söylemez.

## Tekrar denemeler çarpılır

Her katman üç kez denerse, istemcinin tek isteği veritabanına yirmi yedi istek olarak ulaşır. Yavaşlayan veritabanı, tam en zayıf anında yirmi yedi kat yük alır. Kuyruk uzar, yanıt süresi artar, daha çok istek zaman aşımına düşer ve daha çok tekrar deneme başlar.

> [!WARNING]
> Üç katman, üçer deneme: bir istek yirmi yedi istek olur.

## Herkes aynı anda dener

Bütün istemciler aynı kuralla, aynı anda bekleyip aynı anda yeniden denerse yük dalgalar hâlinde gelir. Servis biraz toparlanır, dalga gelir, yine düşer.

## Bekle, dağıt, sınırla

Çözüm tekrar denemeyi yasaklamak değil, onu terbiye etmek. Her denemede bekleme süresini katla. Bekleme süresine rastgelelik ekle ki istemciler aynı anda gelmesin. Tekrar denemeyi tek bir katmanda yap. Toplam tekrar sayısına bir bütçe koy: istekler yüzde onu geçerse yeniden deneme.

1. Üstel bekleme
2. Rastgele sapma
3. Tek katmanda deneme
4. Tekrar bütçesi

## Devre kesici

Hatalar belirli bir oranı geçtiğinde devre kesici açılır ve istekleri hemen reddeder. Böylece yavaşlayan servis nefes alır. Kısa bir süre sonra birkaç deneme isteği geçer, servis toparlandıysa devre kapanır.

> [!CAUTION]
> Para veya stok değiştiren bir isteği yeniden deniyorsan aynı işlem anahtarını gönder.

## Ne öğrendik?

Tekrar deneme bir güvenlik ağı, ama ağ herkesi aynı anda taşımaya çalışırsa yırtılır. Bekle, dağıt, sınırla ve yük çok artınca kapıyı kapat.
