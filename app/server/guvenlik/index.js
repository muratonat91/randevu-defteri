// Ortak guvenlik katmani: baslik, hiz siniri, saldiri taramasi, govde denetimi ve sifre ozeti. Rotalardan once cagrilir; kaldirmayin.
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import express from 'express';

// ---- Olay kaydi (yonetim panelindeki Sistem sayfasinda gorunur)
const olaylar = [], basladi = Date.now(); let toplam = 0;
export const guvenlikOzeti = () => ({ toplam, basladi, son: olaylar.slice(-30).reverse() });
export const adres = (req) => {
  const yakin = req.socket.remoteAddress || '';
  return (/^(::1|127\.|::ffff:(127|172\.(1[6-9]|2\d|3[01]))\.|172\.(1[6-9]|2\d|3[01])\.)/.test(yakin) && String(req.headers['x-real-ip'] || '').slice(0, 60)) || yakin;
};
const yaz = (req, neden) => { toplam++; olaylar.push({ zaman: new Date().toISOString(), neden, ip: adres(req), yol: String(req.originalUrl || req.url).slice(0, 160) }); if (olaylar.length > 200) olaylar.shift(); };

// ---- Hiz siniri
const sayac = new Map();
setInterval(() => { const t = Date.now(); for (const [k, v] of sayac) if (v.son < t) sayac.delete(k); }, 30000).unref();
/** true donerse sinir asilmistir. ör. asildi(`giris:${eposta}`, 10, 15) */
export function asildi(anahtar, enCok, dakika) {
  let s = sayac.get(anahtar);
  if (!s || s.son < Date.now()) { if (sayac.size > 200000) sayac.clear(); sayac.set(anahtar, s = { n: 0, son: Date.now() + dakika * 60000 }); }
  return ++s.n > enCok;
}
const yasakli = (ip) => { const s = sayac.get(`saldiri:${ip}`); return s && s.son > Date.now() && s.n > 12; };

// ---- Sifre: scrypt N=2^15 r=8 p=3 (OWASP). Eski ozetler de dogrulanir, giriste yenilenir.
const ozet = (p, tuz, ayar) => new Promise((ok, no) => scrypt(String(p), tuz, 64, ayar, (e, k) => (e ? no(e) : ok(k))));
const YENI = { N: 32768, r: 8, p: 3, maxmem: 128 * 1024 * 1024 };
export async function sifrele(p) { const tuz = randomBytes(16).toString('hex'); return `v2:${tuz}:${(await ozet(p, tuz, YENI)).toString('hex')}`; }
export const sifreEski = (kayit) => !String(kayit).startsWith('v2:');
const BOS = `v2:${'0'.repeat(32)}:${'0'.repeat(128)}`;
/** Hesap yoksa kayit yerine undefined verin: sure ayni kalir, hesabin varligi anlasilmaz. */
export async function sifreDogru(p, kayit) {
  const b = String(kayit || BOS).split(':'), v2 = b[0] === 'v2', [tuz, h] = v2 ? b.slice(1) : b;
  if (!tuz || !/^[0-9a-f]{128}$/.test(h || '')) return false;
  return timingSafeEqual(await ozet(String(p ?? '').slice(0, 200), tuz, v2 ? YENI : {}), Buffer.from(h, 'hex')) && !!kayit;
}

// ---- Istek suzgeci
const TARAMA = /(^|\/)\.(?!well-known(\/|$))|\.\.[/\\]|(^|\/)(wp-(admin|login|content|includes|json)|phpmyadmin|xmlrpc|cgi-bin|vendor\/phpunit|actuator|server-status)|\.(php\d?|aspx?|jsp|cgi|sql|bak|old|ini|log)$/i;
const SALDIRI = /\bunion\s+(all\s+)?select\b|;\s*(drop|alter|truncate|delete|insert|update)\s+(table|from|into|\w+\s+set)\b|\b(or|and)\s+(?<esit>\d+)\s*=\s*\k<esit>\b|'\s*(or|and)\s*'[^']*'\s*=\s*'|\b(pg_sleep|sleep|benchmark|xp_cmdshell|load_file)\s*\(|\binformation_schema\b|\bpg_(shadow|catalog|read_file)\b|<\s*(script|iframe|svg|img)\b[^>]*(>|on\w+\s*=)|\bjavascript:|\$\{jndi:/i;
const KOTU = new Set(['__proto__', 'constructor', 'prototype']);
function govdeSorunu(kok) {
  let n = 0; const yigin = [[kok, 0]];
  while (yigin.length) {
    const [x, d] = yigin.pop();
    if (typeof x === 'string') { if (x.includes('\0')) return 'Geçersiz karakter'; continue; }
    if (!x || typeof x !== 'object') continue;
    if (d > 20 || ++n > 20000) return 'Veri çok karmaşık';
    for (const k of Object.keys(x)) { if (KOTU.has(k) || k.includes('\0')) return 'Geçersiz alan adı'; yigin.push([x[k], d + 1]); }
  }
  return null;
}
/**
 * formKabul: JSON yerine form gonderen dis servislerin yollari (ödeme donusu gibi). json: yola gore govde siniri.
 * csp: varsayilana eklenen kaynaklar, ör. { 'img-src': ['https:'] }
 */
export function guvenlik(app, { formKabul = [], json = {}, csp = {}, istek = 600, yazma = 150 } = {}) {
  const P = { 'default-src': ["'self'"], 'script-src': ["'self'"], 'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'], 'font-src': ["'self'", 'data:', 'https://fonts.gstatic.com'], 'img-src': ["'self'", 'data:', 'blob:', 'https:'], 'connect-src': ["'self'"], 'worker-src': ["'self'", 'blob:'], 'object-src': ["'none'"], 'base-uri': ["'self'"], 'form-action': ["'self'"], 'frame-ancestors': ["'self'"] };
  for (const [k, v] of Object.entries(csp)) P[k] = [...(P[k] || ["'self'"]), ...v];
  const CSP = Object.entries(P).map(([k, v]) => `${k} ${v.join(' ')}`).join('; ');
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.set({ 'Content-Security-Policy': CSP, 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'SAMEORIGIN', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'Permissions-Policy': 'camera=(), microphone=(), payment=(self), usb=(), geolocation=(self)' });
    if (req.headers['x-forwarded-proto'] === 'https') res.set({ 'Strict-Transport-Security': 'max-age=31536000', 'Cross-Origin-Opener-Policy': 'same-origin-allow-popups' });
    const ip = adres(req), api = /^\/(api|yonetim\/api)(\/|$)/.test(req.path) || (req.hostname || '').startsWith('admin.'), dur = (kod, mesaj, neden) => { if (neden) yaz(req, neden); res.status(kod).json({ error: mesaj }); };
    if (yasakli(ip)) return dur(429, 'Çok fazla şüpheli istek. 15 dakika sonra tekrar deneyin.');
    if (req.url.length > 4000) return dur(414, 'Adres çok uzun', 'Aşırı uzun adres');
    let yol, sorgu; try { const i = req.url.indexOf('?'); yol = decodeURIComponent(i < 0 ? req.url : req.url.slice(0, i)); sorgu = i < 0 ? '' : decodeURIComponent(req.url.slice(i + 1).replace(/\+/g, ' ')); } catch { return dur(400, 'Geçersiz adres', 'Bozuk adres'); }
    if (yol.includes('\0') || sorgu.includes('\0')) return dur(400, 'Geçersiz adres', 'Gizli karakter');
    if (TARAMA.test(yol)) { asildi(`saldiri:${ip}`, 12, 15); return dur(404, 'Bulunamadı', 'Açık taraması'); }
    if (SALDIRI.test(sorgu) || SALDIRI.test(yol)) { asildi(`saldiri:${ip}`, 12, 15); return dur(400, 'Geçersiz istek', 'SQL veya kod enjeksiyonu denemesi'); }
    if (['TRACE', 'TRACK', 'CONNECT'].includes(req.method)) return dur(405, 'İzin verilmiyor', 'Yasak yöntem');
    if (!api) return next();
    res.set('Cache-Control', 'no-store');
    const yaziyor = !['GET', 'HEAD', 'OPTIONS'].includes(req.method);
    if (asildi(`istek:${ip}`, istek, 1) || (yaziyor && asildi(`yazma:${ip}`, yazma, 1))) { res.set('Retry-After', '60'); return dur(429, 'Çok fazla istek, biraz bekleyin.', 'Hız sınırı'); }
    // Baska siteden form gonderimi (CSRF) ve bicim karisikligi: govde yalnizca JSON olabilir
    const bos = !req.headers['transfer-encoding'] && !Number(req.headers['content-length'] || 0);
    if (yaziyor && !bos && !/^application\/([\w.-]+\+)?json\b/i.test(req.headers['content-type'] || '') && !formKabul.includes(req.path)) return dur(415, 'Yalnızca JSON kabul edilir', 'Beklenmeyen veri biçimi');
    if (Object.values(req.query).some((x) => typeof x !== 'string')) return dur(400, 'Geçersiz istek', 'Yinelenen parametre');
    next();
  });
  for (const [yol, limit] of Object.entries(json)) app.use(yol, express.json({ limit }));
  app.use(express.json({ limit: '300kb' }), express.urlencoded({ extended: false, limit: '50kb' }));
  app.use((req, res, next) => { const s = req.body && govdeSorunu(req.body); if (!s) return next(); yaz(req, s); res.status(400).json({ error: s }); });
}
