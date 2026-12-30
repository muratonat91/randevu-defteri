import express from 'express';
import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { kind, query } from './db.js';
import { adres, asildi, guvenlik, sifrele, sifreDogru, sifreEski } from './guvenlik/index.js';
import { engelli, yonetim } from './yonetim/index.js';
import { cancelMine, decidePending, initBilling, listPending, overLimit, planView, startCheckout } from './billing.js';

const { PORT = 5100, FACTORY_ANALYTICS_URL, PROJECT_CODE } = process.env;
const app = express();
guvenlik(app); // rotalardan once kalmali

await query('CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT, pass TEXT NOT NULL, created_at TEXT)');
await query('CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, expires_at TEXT NOT NULL)');
await query(`CREATE TABLE IF NOT EXISTS customers (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, name TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', created_at TEXT
)`);
await query(`CREATE TABLE IF NOT EXISTS appointments (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, customer_id TEXT NOT NULL,
  service TEXT NOT NULL, appt_date TEXT NOT NULL, appt_time TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'bekliyor', created_at TEXT
)`);
await query('CREATE INDEX IF NOT EXISTS customers_user ON customers (user_id)');
await query('CREATE INDEX IF NOT EXISTS appointments_user_date ON appointments (user_id, appt_date)');
// Ayni kullanici icin ayni tarih-saatte iptal edilmemis tek randevu (PostgreSQL + SQLite).
await query(`CREATE UNIQUE INDEX IF NOT EXISTS appointments_slot ON appointments (user_id, appt_date, appt_time) WHERE status <> 'iptal'`);

await initBilling();

const sha = (s) => createHash('sha256').update(s).digest('hex');

app.use(await yonetim({ query, kind, hashPass: sifrele })); // admin.<site> ve /yonetim/

const adminAttempts = new Map();
setInterval(() => { adminAttempts.clear(); }, 15 * 60e3).unref();
function limit(req, res, next) {
  const cok = asildi(`giris-ip:${adres(req)}`, 20, 15) || asildi(`giris-hesap:${String(req.body?.email || '').trim().toLowerCase().slice(0, 200)}`, 10, 15);
  return cok ? res.status(429).json({ error: 'Çok fazla deneme, biraz bekleyin.' }) : next();
}
async function session(user) {
  const token = randomBytes(32).toString('hex');
  await query('INSERT INTO sessions VALUES ($1,$2,$3)', [sha(token), user.id, new Date(Date.now() + 7 * 864e5).toISOString()]);
  return { token, user: { email: user.email, name: user.name } };
}
// Yönetici ucu: X-Admin-Key, ADMIN_KEY ile timingSafeEqual; denemeler sınırlı.
function adminOnly(req, res, next) {
  const ip = adres(req);
  const n = adminAttempts.get(ip) || 0;
  if (n >= 10) return res.status(429).json({ error: 'Çok fazla deneme, biraz bekleyin.' });
  const expected = String(process.env.ADMIN_KEY || '');
  const given = String(req.get('x-admin-key') || '');
  const ok = expected.length > 0 && given.length === expected.length && timingSafeEqual(Buffer.from(given), Buffer.from(expected));
  if (!ok) { adminAttempts.set(ip, n + 1); return res.status(401).json({ error: 'Yönetici anahtarı hatalı.' }); }
  next();
}
async function auth(req, res, next) {
  const token = (req.get('authorization') || '').replace(/^Bearer /, '');
  const [user] = await query('SELECT u.id, u.email, u.name FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = $1 AND s.expires_at > $2', [sha(token), new Date().toISOString()]);
  if (!user) return res.status(401).json({ error: 'Oturum gerekli' });
  req.user = user; req.tokenHash = sha(token); next();
}

// --- yardimcilar -----------------------------------------------------------
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const STATUSES = ['bekliyor', 'tamamlandi', 'iptal'];
const SLOT_ERR = 'Bu saatte başka bir randevu var. Farklı bir saat seçin.';
const validDate = (s) => {
  if (!DATE_RE.test(String(s))) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
};
const dateParam = (v) => (validDate(v) ? v : new Date().toISOString().slice(0, 10));
const isConflict = (e) => e?.code === '23505' || /UNIQUE/i.test(e?.message || '');
const str = (v, max) => String(v ?? '').trim().slice(0, max);

const APPT_SELECT = `SELECT a.id, a.customer_id, c.name AS customer_name, c.phone AS customer_phone,
  a.service, a.appt_date, a.appt_time, a.note, a.status, a.created_at
  FROM appointments a JOIN customers c ON c.id = a.customer_id`;
const listAppointments = (uid, tail, params = []) => query(`${APPT_SELECT} WHERE a.user_id = $1 ${tail}`, [uid, ...params]);
const slotTaken = async (uid, date, time, excludeId = '') =>
  (await query(`SELECT id FROM appointments WHERE user_id = $1 AND appt_date = $2 AND appt_time = $3 AND status <> 'iptal' AND id <> $4`, [uid, date, time, excludeId])).length > 0;

async function readAppt(body, uid) {
  const v = {
    customer_id: String(body?.customer_id || ''),
    service: str(body?.service, 120),
    appt_date: String(body?.appt_date || ''),
    appt_time: String(body?.appt_time || ''),
    note: str(body?.note, 500),
  };
  if (!v.service) return { error: 'Hizmet alanı boş olamaz.' };
  if (!validDate(v.appt_date) || !TIME_RE.test(v.appt_time)) return { error: 'Geçerli bir tarih ve saat seçin.' };
  const [c] = await query('SELECT id FROM customers WHERE id = $1 AND user_id = $2', [v.customer_id, uid]);
  if (!c) return { error: 'Müşteri bulunamadı.' };
  return v;
}
function readCustomer(body) {
  const v = { name: str(body?.name, 120), phone: str(body?.phone, 40), note: str(body?.note, 500) };
  if (!v.name) return { error: 'Müşteri adı gerekli.' };
  return v;
}

// --- kimlik ----------------------------------------------------------------
app.get('/api/health', async (_req, res) => {
  try { await query('SELECT 1'); res.json({ ok: true, db: kind }); }
  catch { res.status(503).json({ ok: false, db: kind }); }
});
app.post('/api/register', limit, async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const name = String(req.body?.name || '').slice(0, 120);
  const pass = String(req.body?.password || '');
  if (!/^\S+@\S+\.\S+$/.test(email) || pass.length < 8 || pass.length > 200 || email.length > 200) return res.status(400).json({ error: 'Geçerli e-posta ve en az 8 karakterli şifre girin.' });
  if ((await query('SELECT id FROM users WHERE email = $1', [email])).length) return res.status(409).json({ error: 'Bu e-posta zaten kayıtlı.' });
  const user = { id: randomUUID(), email, name };
  await query('INSERT INTO users VALUES ($1,$2,$3,$4,$5)', [user.id, email, name, await sifrele(pass), new Date().toISOString()]);
  res.json(await session(user));
});
app.post('/api/login', limit, async (req, res) => {
  const [user] = await query('SELECT * FROM users WHERE email = $1', [String(req.body?.email || '').trim().toLowerCase()]);
  if (!await sifreDogru(req.body?.password, user?.pass)) return res.status(401).json({ error: 'E-posta veya şifre hatalı.' });
  if (await engelli(user.id)) return res.status(403).json({ error: 'Hesabınız kapatıldı. Site yönetimiyle görüşün.' });
  if (sifreEski(user.pass)) await query('UPDATE users SET pass = $1 WHERE id = $2', [await sifrele(String(req.body.password)), user.id]);
  res.json(await session(user));
});
app.post('/api/logout', auth, async (req, res) => { await query('DELETE FROM sessions WHERE token_hash = $1', [req.tokenHash]); res.json({ ok: true }); });
app.get('/api/me', auth, (req, res) => res.json({ user: { email: req.user.email, name: req.user.name } }));

// --- panel -----------------------------------------------------------------
app.get('/api/overview', auth, async (req, res) => {
  const uid = req.user.id;
  const today = dateParam(String(req.query.date || ''));
  const nowHM = TIME_RE.test(String(req.query.now || '')) ? String(req.query.now) : new Date().toTimeString().slice(0, 5);
  const [s] = await query(`SELECT
    COUNT(*) FILTER (WHERE appt_date = $2 AND status <> 'iptal') AS today_total,
    COUNT(*) FILTER (WHERE appt_date = $2 AND status = 'bekliyor') AS today_pending,
    COUNT(*) FILTER (WHERE appt_date = $2 AND status = 'tamamlandi') AS today_done,
    COUNT(*) FILTER (WHERE appt_date = $2 AND status = 'iptal') AS today_cancelled,
    COUNT(*) FILTER (WHERE status = 'bekliyor' AND (appt_date > $2 OR (appt_date = $2 AND appt_time >= $3))) AS upcoming
    FROM appointments WHERE user_id = $1`, [uid, today, nowHM]);
  const [{ n: customers }] = await query('SELECT COUNT(*) AS n FROM customers WHERE user_id = $1', [uid]);
  const todayList = await listAppointments(uid, 'AND a.appt_date = $2 ORDER BY a.appt_time ASC', [today]);
  res.json({
    stats: {
      today_total: Number(s.today_total), today_pending: Number(s.today_pending), today_done: Number(s.today_done),
      today_cancelled: Number(s.today_cancelled), upcoming: Number(s.upcoming), customers: Number(customers),
    },
    today: todayList,
  });
});

// --- randevular --------------------------------------------------------------
app.get('/api/appointments', auth, async (req, res) => {
  const scope = String(req.query.scope || 'all');
  const status = String(req.query.status || '');
  const date = validDate(String(req.query.date || '')) ? String(req.query.date) : '';
  const today = dateParam(String(req.query.today || ''));
  const where = []; const params = []; let asc = false;
  const add = (sql, val) => { params.push(val); where.push(`${sql} $${params.length + 1}`); };
  if (date || scope === 'today') { add('AND a.appt_date =', date || today); asc = true; }
  else if (scope === 'upcoming') { add('AND a.appt_date >=', today); asc = true; }
  else if (scope === 'past') add('AND a.appt_date <', today);
  if (STATUSES.includes(status)) add('AND a.status =', status);
  const dir = asc ? 'ASC' : 'DESC';
  res.json(await listAppointments(req.user.id, `${where.join(' ')} ORDER BY a.appt_date ${dir}, a.appt_time ${dir}`, params));
});

app.get('/api/busy', auth, async (req, res) => {
  const date = String(req.query.date || '');
  if (!validDate(date)) return res.json([]);
  const rows = await query(`SELECT appt_time FROM appointments WHERE user_id = $1 AND appt_date = $2 AND status <> 'iptal' AND id <> $3 ORDER BY appt_time`, [req.user.id, date, String(req.query.exclude || '')]);
  res.json(rows.map((r) => r.appt_time));
});

app.post('/api/appointments', auth, async (req, res) => {
  const uid = req.user.id;
  const v = await readAppt(req.body, uid);
  if (v.error) return res.status(400).json({ error: v.error });
  if (await slotTaken(uid, v.appt_date, v.appt_time)) return res.status(409).json({ error: SLOT_ERR });
  const lim = await overLimit(uid, 'randevu_ay');
  if (lim) return res.status(402).json(lim);
  const id = randomUUID();
  try {
    await query(`INSERT INTO appointments (id, user_id, customer_id, service, appt_date, appt_time, note, status, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7,'bekliyor',$8)`, [id, uid, v.customer_id, v.service, v.appt_date, v.appt_time, v.note, new Date().toISOString()]);
  } catch (e) { if (isConflict(e)) return res.status(409).json({ error: SLOT_ERR }); throw e; }
  const [row] = await listAppointments(uid, 'AND a.id = $2', [id]);
  res.json(row);
});

app.patch('/api/appointments/:id', auth, async (req, res) => {
  const uid = req.user.id;
  const [cur] = await query('SELECT * FROM appointments WHERE id = $1 AND user_id = $2', [req.params.id, uid]);
  if (!cur) return res.status(404).json({ error: 'Randevu bulunamadı.' });
  const b = req.body || {};
  const next = { customer_id: cur.customer_id, service: cur.service, appt_date: cur.appt_date, appt_time: cur.appt_time, note: cur.note, status: cur.status };
  if (b.status !== undefined) {
    if (!STATUSES.includes(String(b.status))) return res.status(400).json({ error: 'Geçersiz durum.' });
    next.status = String(b.status);
  }
  if (['customer_id', 'service', 'appt_date', 'appt_time', 'note'].some((k) => b[k] !== undefined)) {
    const v = await readAppt({ ...next, ...b }, uid);
    if (v.error) return res.status(400).json({ error: v.error });
    Object.assign(next, v);
  }
  if (next.status !== 'iptal' && await slotTaken(uid, next.appt_date, next.appt_time, cur.id)) return res.status(409).json({ error: SLOT_ERR });
  try {
    await query('UPDATE appointments SET customer_id=$1, service=$2, appt_date=$3, appt_time=$4, note=$5, status=$6 WHERE id=$7 AND user_id=$8', [next.customer_id, next.service, next.appt_date, next.appt_time, next.note, next.status, cur.id, uid]);
  } catch (e) { if (isConflict(e)) return res.status(409).json({ error: SLOT_ERR }); throw e; }
  const [row] = await listAppointments(uid, 'AND a.id = $2', [cur.id]);
  res.json(row);
});

app.delete('/api/appointments/:id', auth, async (req, res) => {
  await query('DELETE FROM appointments WHERE id = $1 AND user_id = $2', [req.params.id, req.user.id]);
  res.json({ ok: true });
});

// --- musteriler --------------------------------------------------------------
const CUST_SELECT = `SELECT c.id, c.name, c.phone, c.note, c.created_at,
  (SELECT COUNT(*) FROM appointments a WHERE a.customer_id = c.id AND a.user_id = c.user_id) AS appointment_count,
  (SELECT MIN(a.appt_date) FROM appointments a WHERE a.customer_id = c.id AND a.user_id = c.user_id AND a.status = 'bekliyor' AND a.appt_date >= $2) AS next_date
  FROM customers c`;
const getCustomer = async (id, uid, today) => {
  const [row] = await query(`${CUST_SELECT} WHERE c.id = $1 AND c.user_id = $3`, [id, today, uid]);
  return row ? { ...row, appointment_count: Number(row.appointment_count) } : null;
};

app.get('/api/customers', auth, async (req, res) => {
  const today = dateParam(String(req.query.today || ''));
  const rows = await query(`${CUST_SELECT} WHERE c.user_id = $1 ORDER BY LOWER(c.name) ASC`, [req.user.id, today]);
  const q = String(req.query.q || '').trim().toLocaleLowerCase('tr-TR');
  res.json(rows
    .filter((r) => !q || r.name.toLocaleLowerCase('tr-TR').includes(q) || r.phone.toLocaleLowerCase('tr-TR').includes(q))
    .map((r) => ({ ...r, appointment_count: Number(r.appointment_count) })));
});

app.post('/api/customers', auth, async (req, res) => {
  const v = readCustomer(req.body);
  if (v.error) return res.status(400).json({ error: v.error });
  const lim = await overLimit(req.user.id, 'musteri');
  if (lim) return res.status(402).json(lim);
  const id = randomUUID();
  await query('INSERT INTO customers (id, user_id, name, phone, note, created_at) VALUES ($1,$2,$3,$4,$5,$6)', [id, req.user.id, v.name, v.phone, v.note, new Date().toISOString()]);
  res.json(await getCustomer(id, req.user.id, new Date().toISOString().slice(0, 10)));
});

app.patch('/api/customers/:id', auth, async (req, res) => {
  const [cur] = await query('SELECT * FROM customers WHERE id = $1 AND user_id = $2', [req.params.id, req.user.id]);
  if (!cur) return res.status(404).json({ error: 'Müşteri bulunamadı.' });
  const b = req.body || {};
  const v = readCustomer({ name: b.name ?? cur.name, phone: b.phone ?? cur.phone, note: b.note ?? cur.note });
  if (v.error) return res.status(400).json({ error: v.error });
  await query('UPDATE customers SET name = $1, phone = $2, note = $3 WHERE id = $4 AND user_id = $5', [v.name, v.phone, v.note, cur.id, req.user.id]);
  res.json(await getCustomer(cur.id, req.user.id, dateParam(String(req.query.today || ''))));
});

app.delete('/api/customers/:id', auth, async (req, res) => {
  const [cur] = await query('SELECT id FROM customers WHERE id = $1 AND user_id = $2', [req.params.id, req.user.id]);
  if (!cur) return res.status(404).json({ error: 'Müşteri bulunamadı.' });
  await query('DELETE FROM appointments WHERE customer_id = $1 AND user_id = $2', [cur.id, req.user.id]);
  await query('DELETE FROM customers WHERE id = $1 AND user_id = $2', [cur.id, req.user.id]);
  res.json({ ok: true });
});

// --- plan ve ödeme ----------------------------------------------------------
app.get('/api/plan', auth, async (req, res) => res.json(await planView(req.user.id)));
app.post('/api/plan/subscribe', auth, async (req, res) => {
  const r = await startCheckout(req.user.id, req.body?.plan_id);
  if (r.error) return res.status(400).json({ error: r.error });
  res.json(await planView(req.user.id));
});
app.post('/api/plan/cancel', auth, async (req, res) => {
  const r = await cancelMine(req.user.id);
  if (r.error) return res.status(400).json({ error: r.error });
  res.json(await planView(req.user.id));
});

app.get('/api/admin/pending', adminOnly, async (_req, res) => res.json({ pending: await listPending() }));
for (const decision of ['approve', 'reject']) {
  app.post(`/api/admin/subscriptions/:id/${decision}`, adminOnly, async (req, res) => {
    const r = await decidePending(req.params.id, decision);
    if (r.error) return res.status(r.status || 400).json({ error: r.error });
    res.json(r);
  });
}

// --- statik ----------------------------------------------------------------
app.use('/api', (_req, res) => res.status(404).json({ error: 'Bulunamadı' }));
app.use((req, _res, next) => {
  if (FACTORY_ANALYTICS_URL && req.method === 'GET' && req.path === '/' && !/HealthCheck|HeadlessChrome/.test(req.get('user-agent') || ''))
    fetch(FACTORY_ANALYTICS_URL, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Real-IP': adres(req), 'User-Agent': req.get('user-agent') || '' }, body: JSON.stringify({ project_code: PROJECT_CODE }) }).catch(() => {});
  next();
});
app.use(express.static('dist'));
app.use((_req, res) => res.sendFile('index.html', { root: 'dist' }));
app.use((err, _req, res, _next) => { console.error(err); res.status(err.status || 500).json({ error: 'Sunucu hatası' }); });
app.listen(Number(PORT), '127.0.0.1', () => console.log(`dinleniyor 127.0.0.1:${PORT} (${kind})`));
