// Yonetim paneli: admin.<site> adresinde ve /yonetim/ yolunda acilir. Giris: ADMIN_KEY.
// Bagimsizdir, derleme istemez. Projeye ozel adlar, kartlar, raporlar ve islemler ayar.js icindedir.
import express from 'express';
import { createHash, createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { adres, guvenlikOzeti } from '../guvenlik/index.js';
import ayar from './ayar.js';
import { fail, veri } from './veri.js';

const root = dirname(fileURLToPath(import.meta.url)), HOURS = 12, SITE = '{{PROJECT_NAME}}';
const same = (a, b) => timingSafeEqual(createHash('sha256').update(String(a)).digest(), createHash('sha256').update(String(b)).digest());
let blocked = async () => false;
/** Kapatilan hesap mi? Uygulamanin giris rotasinda sorulur. */
export const engelli = (id) => blocked(id);

export async function yonetim({ query, kind, hashPass }) {
  await query('CREATE TABLE IF NOT EXISTS yonetim_kayit (id TEXT PRIMARY KEY, islem TEXT NOT NULL, tablo TEXT, kayit TEXT, ayrinti TEXT, ip TEXT, created_at TEXT)');
  await query('CREATE TABLE IF NOT EXISTS yonetim_engel (user_id TEXT PRIMARY KEY, created_at TEXT)');
  blocked = async (id) => (await query('SELECT 1 x FROM yonetim_engel WHERE user_id = $1', [String(id)])).length > 0;
  const v = veri({ query, kind, hashPass }), r = express.Router(), key = () => process.env.ADMIN_KEY || '';
  const ip = adres;
  const log = (req, islem, tablo = null, kayit = null, ayrinti = null) => query('INSERT INTO yonetim_kayit (id, islem, tablo, kayit, ayrinti, ip, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7)', [randomUUID(), islem, tablo, kayit === null ? null : String(kayit), ayrinti, ip(req), new Date().toISOString()]);
  const sign = (exp) => createHmac('sha256', `${key()}:yonetim`).update(String(exp)).digest('hex');
  const tries = new Map(); setInterval(() => tries.clear(), 15 * 60e3).unref();
  const h = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).then((x) => { if (!res.headersSent) res.json(x ?? { ok: true }); }).catch(next);

  r.use((_req, res, next) => { res.set({ 'X-Robots-Tag': 'noindex, nofollow', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' }); next(); });
  r.use(express.json({ limit: '200kb' }));
  for (const [p, f] of [['/', 'panel.html'], ['/panel.js', 'panel.js'], ['/panel.css', 'panel.css']]) r.get(p, (_req, res) => res.sendFile(f, { root }));
  r.get('/api/durum', h(() => ({ site: SITE, hazir: !!key() })));
  r.post('/api/giris', h(async (req) => {
    if (!key()) throw fail('Yönetim anahtarı (ADMIN_KEY) tanımlı değil', 503);
    if ((tries.get(ip(req)) || 0) >= 10) throw fail('Çok fazla deneme. 15 dakika sonra tekrar deneyin.', 429);
    if (!same(req.body?.anahtar || '', key())) { tries.set(ip(req), (tries.get(ip(req)) || 0) + 1); await log(req, 'Hatalı giriş'); throw fail('Yönetici anahtarı hatalı', 401); }
    tries.delete(ip(req)); await log(req, 'Giriş');
    const exp = Date.now() + HOURS * 36e5; return { jeton: `${exp}.${sign(exp)}` };
  }));
  r.use('/api', (req, _res, next) => {
    const [exp, sig] = (req.get('authorization') || '').replace(/^Bearer /, '').split('.');
    next(key() && sig && Number(exp) > Date.now() && same(sig, sign(exp)) ? undefined : fail('Oturum süresi doldu, yeniden girin', 401));
  });

  r.get('/api/sema', h(async () => ({ tablolar: Object.values(await v.schema()).map(({ hidden, ...t }) => t), degerler: ayar.degerler, raporVar: ayar.raporlar.length > 0 })));
  r.get('/api/ozet', h((req) => v.summary([7, 30, 90].includes(Number(req.query.gun)) ? Number(req.query.gun) : 30)));
  r.get('/api/raporlar', h(() => v.reports()));
  r.get('/api/ara', h((req) => (String(req.query.q || '').trim().length < 2 ? [] : v.search(String(req.query.q).trim()))));
  r.get('/api/sistem', h(async () => ({ surum: process.version, bellek: process.memoryUsage().rss, acik: Math.round(process.uptime()), db: kind, boyut: await v.size(), hatali: await v.num("SELECT count(*) FROM yonetim_kayit WHERE islem = 'Hatalı giriş' AND created_at > $1", [new Date(Date.now() - 864e5).toISOString()]), guvenlik: guvenlikOzeti() })));
  r.get('/api/yedek', h(async (req, res) => { const d = await v.backup(); await log(req, 'Yedek indirildi'); res.attachment('yedek.json').json(d); }));
  r.get('/api/tablo/:t', h((req) => v.list(req.params.t, req.query)));
  r.get('/api/tablo/:t/csv', h(async (req, res) => { const c = await v.csv(req.params.t, req.query); await log(req, 'Excel indirildi', req.params.t); res.type('text/csv').attachment(`${req.params.t.replace(/[^\w-]/g, '')}.csv`).send(c); }));
  r.post('/api/tablo/:t', h(async (req) => { const id = await v.create(req.params.t, req.body || {}); await log(req, 'Eklendi', req.params.t, id); return { id }; }));
  r.post('/api/tablo/:t/toplu', h(async (req) => {
    const { ids, islem, bagli } = req.body || {}, t = req.params.t;
    if (!Array.isArray(ids) || !ids.length || ids.length > 200) throw fail('1–200 kayıt seçin');
    if (islem === 'sil') { let n = 0; for (const id of ids) n += await v.remove(t, id, bagli === true); await log(req, 'Silindi', t, null, `${n} kayıt`); return { n }; }
    const ad = await v.action(t, ids, Number(islem)); await log(req, ad, t, null, `${ids.length} kayıt`); return { n: ids.length };
  }));
  r.get('/api/tablo/:t/:id', h((req) => v.get(req.params.t, req.params.id)));
  r.patch('/api/tablo/:t/:id', h(async (req) => { const k = await v.update(req.params.t, req.params.id, req.body); await log(req, 'Düzenlendi', req.params.t, req.params.id, k.join(', ')); }));
  r.delete('/api/tablo/:t/:id', h(async (req) => { if (!await v.remove(req.params.t, req.params.id, req.query.bagli === '1')) throw fail('Kayıt bulunamadı', 404); await log(req, 'Silindi', req.params.t, req.params.id, req.query.bagli === '1' ? 'bağlı kayıtlarıyla' : null); }));

  const closeSessions = async (id) => { const s = await v.schema(); if (s.sessions?.sutunlar.some((c) => c.ad === 'user_id')) await query('DELETE FROM sessions WHERE user_id = $1', [id]); };
  r.post('/api/kullanici/:id/:is', h(async (req) => {
    const U = ayar.kullaniciTablosu, { id, is } = req.params; await v.get(U, id);
    if (is === 'kapat') { await query('INSERT INTO yonetim_engel (user_id, created_at) VALUES ($1,$2) ON CONFLICT (user_id) DO NOTHING', [id, new Date().toISOString()]); await closeSessions(id); await log(req, 'Hesap kapatıldı', U, id); }
    else if (is === 'ac') { await query('DELETE FROM yonetim_engel WHERE user_id = $1', [id]); await log(req, 'Hesap açıldı', U, id); }
    else if (is === 'cikar') { await closeSessions(id); await log(req, 'Oturumları kapatıldı', U, id); }
    else if (is === 'sifre') {
      const { t } = await v.table(U); if (!t.sifreli) throw fail('Bu sitede şifre buradan değiştirilemez');
      await query(`UPDATE "${U}" SET "${t.hidden[0].ad}" = $1 WHERE CAST("${t.anahtar}" AS TEXT) = $2`, [await v.password(req.body?.sifre), id]); await closeSessions(id); await log(req, 'Şifre değiştirildi', U, id);
    } else throw fail('Bilinmeyen işlem', 404);
  }));
  r.use((_req, _res, next) => next(fail('Bulunamadı', 404)));
  r.use((e, _req, res, _next) => { const st = e.show || e.status < 500 ? e.status || 400 : 500; if (st === 500) console.error('yonetim', e); res.status(st).json({ error: e.show ? e.message : st === 500 ? 'Sunucu hatası' : 'Geçersiz istek' }); });

  return (req, res, next) => {
    if ((req.hostname || '').startsWith('admin.')) return r(req, res, next);
    const m = /^\/yonetim(\/[^?]*)?(\?.*)?$/.exec(req.url); if (!m) return next();
    if (!m[1]) return res.redirect(302, 'yonetim/');
    req.url = req.url.slice('/yonetim'.length); r(req, res, next);
  };
}
