# Eski oturumları güvenle temizleme

Bu belge, 90 günden eski oturum kayıtlarını hem veritabanından hem önbellekten silmeyi anlatır. Yanlış ortamda çalıştırılırsa kayıtlar geri gelmez.

## Önce kuru çalıştır

Araç önce hiçbir şey silmeden sayım yapar. Veritabanındaki ve önbellekteki kayıt sayısını yan yana gösterir.

```bash
$ temizle --kuru --gun 90
Veritabanı · 1240 kayıt silinecek
Önbellek · 1240 anahtar silinecek
```

> **Not:** Kuru çalıştırma hiçbir kaydı değiştirmez.

## Sayıları karşılaştır

1. Veritabanı sayısını not al
2. Önbellek sayısını not al
3. İki sayı eşit değilse dur ve ekibe haber ver

> [!WARNING]
> Sayılar farklıysa iki depo arasında tutarsızlık var demektir.

## Gerçek silme

Sayılar eşitse aynı komutu kuru bayrağı olmadan çalıştır. Araç ortam adını yazmanı ister ve önce veritabanından, sonra önbellekten siler.

```bash
$ temizle --gun 90
Ortam adını yaz: uretim
Veritabanı · 1240 kayıt silindi
Önbellek · 1240 anahtar silindi
```

> [!CAUTION]
> Silinen kayıtlar geri gelmez. Yedeği önceden kontrol et.

## Sonucu doğrula

Kuru çalıştırmayı tekrar et. İki depoda da sıfır kayıt görmelisin. Görmüyorsan işi yarım bırakma, tekrar çalıştır.
