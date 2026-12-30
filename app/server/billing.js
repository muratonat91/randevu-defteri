import { randomBytes, randomUUID } from 'node:crypto';
import { query } from './db.js';
import { PLANS, FREE_PLAN_ID, getPlan } from './plans.js';
import { payments } from './payments/index.js';

const nowIso = () => new Date().toISOString();
const DAY = 864e5;
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const refCode = () => 'RD-' + Array.from(randomBytes(5), (b) => ALPHA[b % ALPHA.length]).join('');
const isConflict = (e) => e?.code === '23505' || /UNIQUE/i.test(e?.message || '');

export async function initBilling() {
  await query(`CREATE TABLE IF NOT EXISTS subscriptions (
    id TEXT PRIMARY KEY, user_id TEXT NOT NULL, plan_id TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'bekliyor', provider TEXT NOT NULL DEFAULT 'havale',
    reference TEXT NOT NULL UNIQUE, starts_at TEXT, ends_at TEXT, created_at TEXT NOT NULL
  )`);
  await query(`CREATE TABLE IF NOT EXISTS payment_events (
    provider TEXT NOT NULL, event_id TEXT NOT NULL, created_at TEXT NOT NULL,
    UNIQUE (provider, event_id)
  )`);
  await query('CREATE INDEX IF NOT EXISTS subscriptions_user ON subscriptions (user_id)');
  await query('CREATE INDEX IF NOT EXISTS subscriptions_user_status ON subscriptions (user_id, status)');
}

// Suresi dolan abonelikler ücretsiz plana düşer; iptal edilmiş abonelik dönem sonuna kadar geçerlidir.
export async function activeSubscription(uid) {
  const now = nowIso();
  await query(`UPDATE subscriptions SET status = 'suresi_doldu'
    WHERE user_id = $1 AND status IN ('aktif','iptal') AND ends_at IS NOT NULL AND ends_at <= $2`, [uid, now]);
  const [sub] = await query(`SELECT * FROM subscriptions
    WHERE user_id = $1 AND status IN ('aktif','iptal') AND (ends_at IS NULL OR ends_at > $2)
    ORDER BY created_at DESC LIMIT 1`, [uid, now]);
  return sub || null;
}

export async function currentPlan(uid) {
  const sub = await activeSubscription(uid);
  return { sub, plan: getPlan(sub?.plan_id || FREE_PLAN_ID) };
}

export async function usage(uid) {
  const d = new Date();
  const monthStart = new Date(d.getFullYear(), d.getMonth(), 1).toISOString();
  const [{ m }] = await query('SELECT COUNT(*) AS m FROM customers WHERE user_id = $1', [uid]);
  const [{ a }] = await query('SELECT COUNT(*) AS a FROM appointments WHERE user_id = $1 AND created_at >= $2', [uid, monthStart]);
  return { musteri: Number(m), randevu_ay: Number(a) };
}

// Plan sınırı aşıldıysa 402 mesajı döndürür; sınır yoksa null.
export async function overLimit(uid, key) {
  const { plan } = await currentPlan(uid);
  const max = plan.sinirlar[key];
  if (max == null) return null;
  const u = await usage(uid);
  if (u[key] < max) return null;
  const ne = key === 'musteri' ? `en çok ${max} müşteri ekleyebilirsiniz` : `ayda en çok ${max} randevu oluşturabilirsiniz`;
  return { error: `Planınızı yükseltin: ${plan.ad} planında ${ne}.`, limit: max, used: u[key] };
}

function paymentInfo() {
  const p = payments.havale;
  const ok = p.configured();
  return { provider: 'havale', configured: ok, iban: p.iban(), alici: p.alici(), talimat: ok ? '' : 'Ödeme bilgileri için bizimle iletişime geçin.' };
}

const subOut = (s) => (s ? {
  id: s.id, plan_id: s.plan_id, status: s.status, provider: s.provider,
  reference: s.reference, starts_at: s.starts_at, ends_at: s.ends_at, created_at: s.created_at,
} : null);

export async function planView(uid) {
  const { sub, plan } = await currentPlan(uid);
  const [pending] = await query(`SELECT * FROM subscriptions WHERE user_id = $1 AND status = 'bekliyor' ORDER BY created_at DESC LIMIT 1`, [uid]);
  return {
    plan: { ...plan, ucretsiz: plan.fiyat_kurus === 0 },
    plans: PLANS,
    subscription: subOut(sub),
    pending: subOut(pending),
    usage: await usage(uid),
    payment: paymentInfo(),
  };
}

// İstemciden yalnızca plan_id alınır; plan, fiyat ve sağlayıcı sunucuda belirlenir.
export async function startCheckout(uid, planId) {
  const plan = PLANS.find((p) => p.id === String(planId || ''));
  if (!plan) return { error: 'Geçersiz plan.' };
  if (!plan.fiyat_kurus) return { error: 'Bu plan zaten ücretsiz.' };
  const { sub, plan: cur } = await currentPlan(uid);
  if (sub && cur.id === plan.id && sub.status === 'aktif') return { error: `${plan.ad} planınız zaten etkin.` };

  const [same] = await query(`SELECT * FROM subscriptions WHERE user_id = $1 AND status = 'bekliyor' AND plan_id = $2 ORDER BY created_at DESC LIMIT 1`, [uid, plan.id]);
  if (same) return { ok: true, subscription: subOut(same) };

  // Başka plana ait bekleyen ödeme varsa kapat.
  await query(`UPDATE subscriptions SET status = 'iptal', ends_at = $2 WHERE user_id = $1 AND status = 'bekliyor'`, [uid, nowIso()]);

  const provider = payments.havale;
  const id = randomUUID();
  for (let i = 0; ; i++) {
    try {
      await query(`INSERT INTO subscriptions (id, user_id, plan_id, status, provider, reference, starts_at, ends_at, created_at)
        VALUES ($1,$2,$3,'bekliyor','havale',$4,NULL,NULL,$5)`, [id, uid, plan.id, refCode(), nowIso()]);
      break;
    } catch (e) { if (i < 4 && isConflict(e)) continue; throw e; }
  }
  const [created] = await query('SELECT * FROM subscriptions WHERE id = $1', [id]);
  provider.start(created);
  return { ok: true, subscription: subOut(created) };
}

export async function cancelMine(uid) {
  const now = nowIso();
  const pending = await query(`UPDATE subscriptions SET status = 'iptal', ends_at = $2 WHERE user_id = $1 AND status = 'bekliyor' RETURNING id`, [uid, now]);
  const { sub } = await currentPlan(uid);
  const active = sub?.status === 'aktif' && getPlan(sub.plan_id).fiyat_kurus > 0
    ? await query(`UPDATE subscriptions SET status = 'iptal' WHERE id = $1 AND status = 'aktif' RETURNING id`, [sub.id])
    : [];
  if (!pending.length && !active.length) return { error: 'İptal edilecek etkin bir abonelik yok.' };
  return { ok: true };
}

// --- yönetici: havale onayı --------------------------------------------------
export async function listPending() {
  const rows = await query(`SELECT s.id, s.reference, s.plan_id, s.provider, s.created_at, u.email AS user_email, u.name AS user_name
    FROM subscriptions s JOIN users u ON u.id = s.user_id
    WHERE s.status = 'bekliyor' ORDER BY s.created_at ASC LIMIT 200`);
  return rows.map((r) => {
    const plan = getPlan(r.plan_id);
    return { ...r, plan_ad: plan.ad, fiyat_kurus: plan.fiyat_kurus };
  });
}

export async function decidePending(subId, decision) {
  const [sub] = await query('SELECT * FROM subscriptions WHERE id = $1', [subId]);
  if (!sub) return { error: 'Abonelik bulunamadı.', status: 404 };
  if (sub.status !== 'bekliyor') return { ok: true, duplicate: true };
  const provider = payments[sub.provider];
  if (!provider) return { error: 'Ödeme yöntemi tanımsız.', status: 400 };
  const v = provider.verify({ subscription: sub, body: { decision } });
  if (!v.ok) return { error: 'Ödeme doğrulanamadı.', status: 400 };

  const now = new Date();
  // Aynı olay ikinci kez gelirse (çift tıklama / tekrar bildirim) yok sayılır.
  const ev = await query(`INSERT INTO payment_events (provider, event_id, created_at) VALUES ($1,$2,$3)
    ON CONFLICT DO NOTHING RETURNING event_id`, [sub.provider, v.eventId, now.toISOString()]);
  if (!ev.length) return { ok: true, duplicate: true };

  if (v.decision === 'reject') {
    await query(`UPDATE subscriptions SET status = 'iptal', ends_at = $1 WHERE id = $2`, [now.toISOString(), sub.id]);
    return { ok: true };
  }
  // Yeni plan etkinleşir; önceki etkin abonelikler sona erer.
  await query(`UPDATE subscriptions SET status = 'iptal', ends_at = $2
    WHERE user_id = $1 AND id <> $3 AND status IN ('aktif','iptal') AND (ends_at IS NULL OR ends_at > $2)`,
    [sub.user_id, now.toISOString(), sub.id]);
  const ends = new Date(now.getTime() + 30 * DAY).toISOString();
  await query(`UPDATE subscriptions SET status = 'aktif', starts_at = $1, ends_at = $2 WHERE id = $3`, [now.toISOString(), ends, sub.id]);
  return { ok: true };
}
