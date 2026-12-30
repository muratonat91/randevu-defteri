// Yonetim panelinin projeye ozel ayarlari. Tablolar veritabanindan kendiliginden bulunur; burada yalnizca adlandirma ve ek kart/rapor/islem yazilir.
export default {
  kullaniciTablosu: 'users',
  gizli: [],                    // panelde hic gorunmeyecek tablolar
  saltOkunur: ['sessions', 'subscriptions', 'payment_events'], // abonelik onayi sitedeki odeme onayi ekranindan yapilir; yalnizca izlenen tablolar
  baglar: { sender_id: 'users' }, // adi <tekil>_id kuralina uymayan baglar
  tablolar: { users: 'Kullanıcılar', sessions: 'Oturumlar', tasks: 'Görevler', payment_events: 'Ödeme bildirimleri', messages: 'Mesajlar', customers: 'Müşteriler', appointments: 'Randevular', products: 'Ürünler', orders: 'Siparişler', payments: 'Ödemeler', subscriptions: 'Abonelikler', plans: 'Planlar', categories: 'Kategoriler', listings: 'İlanlar', favorites: 'Favoriler', reviews: 'Yorumlar', posts: 'Yazılar', comments: 'Yorumlar', invoices: 'Faturalar', settings: 'Ayarlar', notifications: 'Bildirimler', teams: 'Ekipler', members: 'Üyeler', projects: 'Projeler', files: 'Dosyalar', images: 'Görseller', bookings: 'Rezervasyonlar', services: 'Hizmetler' },
  sutunlar: { id: 'No', provider: 'Ödeme yolu', reference: 'Referans', event_id: 'Bildirim no', user_id: 'Kullanıcı', email: 'E-posta', name: 'Ad', full_name: 'Ad soyad', title: 'Başlık', phone: 'Telefon', message: 'Mesaj', note: 'Not', status: 'Durum', role: 'Rol', done: 'Tamamlandı', active: 'Etkin', price: 'Fiyat', amount: 'Tutar', total: 'Toplam', quantity: 'Adet', stock: 'Stok', description: 'Açıklama', category: 'Kategori', category_id: 'Kategori', type: 'Tür', city: 'Şehir', address: 'Adres', plan: 'Plan', plan_id: 'Plan', customer_id: 'Müşteri', product_id: 'Ürün', order_id: 'Sipariş', service: 'Hizmet', service_id: 'Hizmet', appt_date: 'Tarih', appt_time: 'Saat', date: 'Tarih', time: 'Saat', starts_at: 'Başlangıç', ends_at: 'Bitiş', paid_at: 'Ödeme zamanı', created_at: 'Eklenme', updated_at: 'Güncelleme', expires_at: 'Bitiş', company: 'Firma', image: 'Görsel', image_url: 'Görsel', url: 'Adres', slug: 'Kısa ad', method: 'Yöntem', currency: 'Para birimi' },
  degerler: { pending: 'Bekliyor', active: 'Etkin', cancelled: 'İptal', canceled: 'İptal', completed: 'Tamamlandı', paid: 'Ödendi', failed: 'Başarısız', approved: 'Onaylı', rejected: 'Reddedildi', draft: 'Taslak', published: 'Yayında', admin: 'Yönetici', user: 'Kullanıcı', tamamlandi: 'Tamamlandı', bekliyor: 'Bekliyor', iptal: 'İptal' },
  // Ozet kartlari: tek sayi donduren sorgu. birim: 'kurus' yazilirsa TL gosterilir.
  kartlar: [
    { ad: 'Bugünkü randevu', sql: "SELECT count(*) FROM appointments WHERE appt_date = to_char(now() AT TIME ZONE 'Europe/Istanbul', 'YYYY-MM-DD') AND status <> 'iptal'" },
    { ad: 'Bekleyen randevu', sql: "SELECT count(*) FROM appointments WHERE status = 'bekliyor'" },
    { ad: 'Onay bekleyen ödeme', sql: "SELECT count(*) FROM subscriptions WHERE status = 'bekliyor'" },
    // { ad: 'Bekleyen sipariş', sql: "SELECT count(*) FROM orders WHERE status = 'pending'" },
  ],
  // Raporlar sayfasi: sutun adlari sorgudaki AS adlaridir.
  raporlar: [
    { ad: 'En çok randevu alan işletmeler', sql: `SELECT coalesce(nullif(u.name, ''), u.email) AS "İşletme", count(*) AS "Randevu", count(*) FILTER (WHERE a.status = 'iptal') AS "İptal" FROM appointments a JOIN users u ON u.id = a.user_id GROUP BY 1 ORDER BY 2 DESC LIMIT 50` },
    { ad: 'Hizmetlere göre randevu', sql: `SELECT service AS "Hizmet", count(*) AS "Randevu" FROM appointments GROUP BY 1 ORDER BY 2 DESC LIMIT 50` },
    { ad: 'Aylara göre randevu', sql: `SELECT substr(appt_date, 1, 7) AS "Ay", count(*) AS "Randevu", count(*) FILTER (WHERE status = 'tamamlandi') AS "Tamamlanan" FROM appointments GROUP BY 1 ORDER BY 1 DESC LIMIT 24` },
    // { ad: 'En çok randevu alanlar', sql: 'SELECT c.name AS "Müşteri", count(*) AS "Randevu" FROM ... GROUP BY 1 ORDER BY 2 DESC LIMIT 50' },
  ],
  // Secilen kayitlara tek dokunusla uygulanan islemler.
  islemler: {
    appointments: [{ ad: 'Tamamlandı yap', degerler: { status: 'tamamlandi' } }, { ad: 'İptal et', degerler: { status: 'iptal' } }],
    // orders: [{ ad: 'Tamamlandı yap', degerler: { status: 'completed' } }],
  },
};
