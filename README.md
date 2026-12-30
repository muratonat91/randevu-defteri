# Randevu Defteri

Berber, kuaför ve güzellik salonları için müşteri ve randevu takip uygulaması.

![Giriş ekranı](ekran.png)

| | |
| --- | --- |
| Canlı adres | https://randevu-defteri.87-192-37-55.sslip.io/ |
| Tür | Uygulama (üyelik ve veritabanı var) |
| Kod | PRJ-004 |

## Neler var

- Bugünün randevularını ve sayıları gösteren panel
- Müşteri ekleme, düzenleme ve silme
- Randevu oluşturma; aynı saate ikinci randevu verilmez
- Randevu durumu: bekliyor, tamamlandı, iptal
- İki plan: ücretsiz Başlangıç ve sınırsız Profesyonel (havale ile, elle onaylı)
- Yönetim paneli

## Klasörler

- `app/src`: arayüz (React, Tailwind)
- `app/server`: sunucu (Express)
- `app/server/payments`: ödeme yöntemleri
- `app/server/yonetim`: yönetim paneli

## Bilgisayarda çalıştırma

```
cd app
npm install
npm run build
npm start
```

PostgreSQL adresi (`DATABASE_URL`) verilmezse kendi küçük SQLite dosyasıyla açılır (Node 22 veya üstü gerekir). Adres: http://localhost:5100

## Notlar

- Her üye yalnızca kendi müşteri ve randevularını görür.
