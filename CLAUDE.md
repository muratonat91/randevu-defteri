# Randevu Defteri (PRJ-004)

Mod: fullstack. Uygulama kodu `app/` klasöründedir; npm komutlarını orada çalıştır.

## Kurallar
- Kullanıcıya asla soru sorma. Eksik detaylarda en mantıklı tasarım ve mimari varsayımı yap.
- Sadece bu proje klasörü içinde çalış; üst dizinlere veya .env şifrelerine dokunma.
- Bitirmeden önce `cd app && npm run build` komutunun hatasız çalıştığından emin ol.
- Gereksiz paket yükleme; minimum token ve temiz modüler kod yaz.
- Vite `base: './'` ayarını koru. Varlık adreslerini ve API adreslerini göreli yaz (`api/...`, başında / yok); site hem kök domainde hem /preview/<slug>/ altında çalışır. Sayfa yönlendirmesi gerekirse hash (#/) kullan.
- localStorage ve cookie önizlemede kapalı olabilir; erişimi try/catch ile sar ve belleğe düş.
- Git commit atma; fabrika kendisi atar.
- İletişim/teklif formları için harici SMTP kurma, .env'deki FACTORY_LEAD_URL ucuna sunucudan POST at (project_code alanı PROJECT_CODE olmalı). `app/server/index.js` içindeki /api/contact örneğini koru.
- Sunucu PORT ve 127.0.0.1 üzerinde dinlesin; başlangıç komutu `node server/index.js` kalsın.
- Sunucuyu sen başlatma veya arka planda bırakma; fabrika yönetir.
- Veritabanı DATABASE_URL (PostgreSQL) üzerindendir; `server/db.js` adaptörünü kullan, tabloları CREATE TABLE IF NOT EXISTS ile aç.
- İstekte verilmeyen hiçbir somut bilgiyi yazma: adres, telefon, kuruluş yılı, deneyim süresi, müşteri sayısı, puan, müşteri yorumu. "15+ yıl", "10k+ müşteri" gibi sayaçlar koyma; bilgi yoksa o bölümü hiç ekleme. Temsili/örnek diye de uydurma.
- Yönetim paneli hazırdır: `app/server/yonetim/` (admin.<site> ve /yonetim/ adresinde açılır, giriş ADMIN_KEY). Silme, yenisini yazma; index.js içindeki `app.use(await yonetim(...))` satırını rotalardan önce, giriş rotasındaki `engelli(user.id)` denetimini de yerinde tut. Tablolar kendiliğinden listelenir; her tabloda `id` ve `created_at` olsun, bağlar `<tekil>_id` diye adlandırılsın.
- Yeni tablo, sütun veya durum eklediğinde `app/server/yonetim/ayar.js` içine Türkçe adlarını yaz; projeye uygun 3–6 özet kartı, en az 3 rapor ve duruma uygun toplu işlemler ekle (sorgular PostgreSQL için).

## Güvenlik (pazarlıksız; yayından önce otomatik saldırı testi yapılır, geçmeyen sürüm yayınlanmaz)
- `app/server/guvenlik/index.js` dosyasına dokunma; index.js içindeki `guvenlik(app)` satırı bütün rotalardan önce kalsın.
- SQL: değerler yalnızca $1, $2 parametreleriyle gider. Sorgu metnine değişken yapıştırma; sıralama veya sütun adı gerekiyorsa sabit bir izin listesinden seç.
- Sahiplik: giriş gerektiren her uçta oturum denetimi, kullanıcıya ait her SELECT/UPDATE/DELETE sorgusunda `AND user_id = $n` olsun. Etkilenen satır yoksa 404 dön. Bağlanan kayıtların (`<tekil>_id`) da o kullanıcıya ait olduğunu denetle.
- Girdi: gelen her alanın türünü, uzunluğunu ve aralığını sunucuda denetle; yanlış tür 400 dönsün, 500 değil. Kimlikleri sorgudan önce biçim olarak doğrula. Fiyat, rol, sahip gibi alanları istemciden alma.
- Şifre: yalnızca guvenlik modülündeki `sifrele`/`sifreDogru`; giriş, kayıt, kod ve form uçlarında `asildi(...)` sınırı. Kod ve jeton için crypto.randomBytes/randomInt; Math.random kullanma.
- Yanıtlarda şifre özeti, jeton özeti veya hata ayrıntısı (yığın, SQL) gönderme; SELECT * sonucunu olduğu gibi dönme.
- İçerik güvenliği (CSP) açıktır: satır içi betik, dış adresten betik, eval, dangerouslySetInnerHTML ve innerHTML kullanma.
- Ziyaretçinin verdiği adrese sunucudan istek atma, o adrese yönlendirme yapma, dosya yolu olarak kullanma. Komut çalıştırma (child_process) yasak.
- Disk salt okunurdur: yüklenen dosyalar veritabanında dursun, türü ve boyutu denetlensin. Gizli değerler yalnızca process.env üzerinden okunur, arayüz koduna girmez.
