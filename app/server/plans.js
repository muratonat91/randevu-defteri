// Planlar kodda sabittir; fiyat kuruş cinsinden tam sayıdır.
// sinirlar: null = sinirsiz.
export const PLANS = [
  {
    id: 'baslangic', ad: 'Başlangıç', fiyat_kurus: 0, sure: 'ay',
    ozellikler: ['En çok 20 müşteri', 'Ayda 50 randevu'],
    sinirlar: { musteri: 20, randevu_ay: 50 },
  },
  {
    id: 'profesyonel', ad: 'Profesyonel', fiyat_kurus: 29900, sure: 'ay',
    ozellikler: ['Sınırsız müşteri', 'Sınırsız randevu'],
    sinirlar: { musteri: null, randevu_ay: null },
  },
];

export const FREE_PLAN_ID = 'baslangic';
export const getPlan = (id) => PLANS.find((p) => p.id === id) || PLANS.find((p) => p.id === FREE_PLAN_ID);

export const fmtTL = (kurus) => `${(kurus / 100).toLocaleString('tr-TR', { minimumFractionDigits: kurus % 100 ? 2 : 0 })} TL`;
