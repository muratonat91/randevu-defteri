import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import { Icon, primary, ghost, useToast, formatDate, SkeletonList } from '../ui.jsx';

const tl = (k) => `${(k / 100).toLocaleString('tr-TR', { minimumFractionDigits: k % 100 ? 2 : 0 })} TL`;
const STATUS_TR = { 'aktif': 'Etkin', 'iptal': 'İptal edildi' };

function Meter({ label, used, max }) {
  if (max == null) return (
    <div className="rounded-xl bg-slate-50 p-3">
      <p className="text-sm text-slate-600">{label}</p>
      <p className="mt-0.5 font-semibold">Sınırsız</p>
    </div>
  );
  const remaining = Math.max(0, max - used);
  const pct = Math.min(100, Math.round((used / max) * 100));
  return (
    <div className="rounded-xl bg-slate-50 p-3">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-sm text-slate-600">{label}</p>
        <p className="text-sm font-semibold tabular-nums">{used} / {max}</p>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200" aria-hidden="true">
        <div className={'h-full rounded-full ' + (pct >= 100 ? 'bg-rose-500' : pct >= 80 ? 'bg-amber-500' : 'bg-emerald-500')} style={{ width: `${pct}%` }} />
      </div>
      <p className="mt-1.5 text-xs text-slate-500">{remaining > 0 ? `Kalan hak: ${remaining}` : 'Hak doldu'}</p>
    </div>
  );
}

export default function Plan({ onUnauthorized }) {
  const toast = useToast();
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState('');

  const apply = useCallback((d) => setData(d), []);
  const load = useCallback(() => api('plan').then(apply)
    .catch((e) => (e.status === 401 ? onUnauthorized() : toast(e.message))), [apply, onUnauthorized, toast]);
  useEffect(() => { load(); }, [load]);

  async function act(kind, planId) {
    setBusy(kind + (planId || ''));
    try {
      const d = planId ? await api('plan/subscribe', 'POST', { plan_id: planId }) : await api('plan/cancel', 'POST');
      setData(d);
      toast(planId ? 'Ödeme talimatı oluşturuldu.' : 'Abonelik iptal edildi. Dönem sonuna kadar kullanabilirsiniz.');
    } catch (e) { toast(e.message); }
    finally { setBusy(''); }
  }

  if (!data) return <div className="space-y-4"><h1 className="text-2xl font-bold">Plan ve ödeme</h1><SkeletonList rows={3} /></div>;

  const { plan, plans, subscription, pending, usage, payment } = data;
  const paidActive = subscription && plan.fiyat_kurus > 0;
  const pendingPlan = pending && plans.find((p) => p.id === pending.plan_id);
  const endsSoon = subscription?.status === 'iptal';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Plan ve ödeme</h1>
        <p className="mt-1 text-slate-600">Mevcut planınız, kullanım haklarınız ve plan değişikliği.</p>
      </div>

      <section className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-900/5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-slate-500">Mevcut planınız</p>
            <h2 className="mt-0.5 text-xl font-bold">{plan.ad} <span className="text-base font-medium text-slate-500">· {plan.fiyat_kurus ? `${tl(plan.fiyat_kurus)} / ay` : 'Ücretsiz'}</span></h2>
          </div>
          {paidActive && subscription.ends_at && (
            <div className="text-right text-sm">
              <p className={endsSoon ? 'font-semibold text-amber-700' : 'text-slate-600'}>
                {endsSoon ? 'İptal edildi, bitiş:' : 'Bitiş:'} {formatDate(String(subscription.ends_at).slice(0, 10))}
              </p>
              {subscription.reference && <p className="text-xs text-slate-500">Kod: {subscription.reference}</p>}
            </div>
          )}
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Meter label="Müşteri" used={usage.musteri} max={plan.sinirlar.musteri} />
          <Meter label="Bu ay randevu" used={usage.randevu_ay} max={plan.sinirlar.randevu_ay} />
        </div>

        {paidActive && !endsSoon && (
          <button type="button" disabled={!!busy} onClick={() => confirm('Abonelik iptal edilsin mi? Dönem sonuna kadar kullanmaya devam edersiniz.') && act('cancel')}
            className={ghost + ' mt-4 text-sm'}>
            {busy === 'cancel' ? 'İptal ediliyor…' : 'Aboneliği iptal et'}
          </button>
        )}
      </section>

      {pending && (
        <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
          <h2 className="flex items-center gap-2 font-bold text-amber-900"><Icon name="clock" className="size-5" />Ödeme onayı bekleniyor</h2>
          <p className="mt-1 text-sm text-amber-900/80">
            {pendingPlan ? pendingPlan.ad : pending.plan_id} planı ({pendingPlan ? tl(pendingPlan.fiyat_kurus) : ''}) için havale/EFT ödemeniz onaylandığında planınız etkinleşir.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl bg-white/70 p-3 text-sm">
            <span className="text-slate-600">Açıklama kodu:</span>
            <strong className="font-mono text-base tracking-wide">{pending.reference}</strong>
          </div>
          {payment.configured ? (
            <dl className="mt-3 grid gap-1 text-sm">
              <div className="flex gap-2"><dt className="w-20 shrink-0 text-amber-900/70">IBAN</dt><dd className="break-all font-mono font-semibold">{payment.iban}</dd></div>
              <div className="flex gap-2"><dt className="w-20 shrink-0 text-amber-900/70">Alıcı</dt><dd className="font-semibold">{payment.alici}</dd></div>
              <p className="mt-1 text-amber-900/80">Açıklamaya <strong>{pending.reference}</strong> kodunu yazın.</p>
            </dl>
          ) : <p className="mt-3 text-sm text-amber-900/80">Ödeme bilgileri için bizimle iletişime geçin.</p>}
        </section>
      )}

      <section>
        <h2 className="mb-3 text-lg font-bold">Planlar</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {plans.map((p) => {
            const isCurrent = p.id === plan.id;
            const isPending = pending?.plan_id === p.id;
            return (
              <article key={p.id} className={'flex flex-col rounded-2xl bg-white p-5 shadow-sm ring-1 ' + (isCurrent ? 'ring-emerald-600' : 'ring-slate-900/5')}>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-lg font-bold">{p.ad}</h3>
                  {isCurrent && <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-800">Mevcut planınız</span>}
                </div>
                <p className="mt-1 text-2xl font-bold">{p.fiyat_kurus ? tl(p.fiyat_kurus) : 'Ücretsiz'}{p.fiyat_kurus ? <span className="text-base font-medium text-slate-500"> / ay</span> : null}</p>
                <ul className="mt-3 flex-1 space-y-2 text-sm text-slate-700">
                  {p.ozellikler.map((o) => <li key={o} className="flex items-start gap-2"><Icon name="check" className="mt-0.5 size-4 shrink-0 text-emerald-600" />{o}</li>)}
                </ul>
                <div className="mt-4">
                  {isCurrent ? (
                    <button type="button" disabled className={ghost + ' w-full opacity-60'}>Kullanımdasınız</button>
                  ) : isPending ? (
                    <button type="button" disabled className={ghost + ' w-full opacity-60'}>Onay bekleniyor</button>
                  ) : p.fiyat_kurus === 0 ? (
                    <p className="text-sm text-slate-500">Süresi dolan aboneliklerde otomatik olarak bu plana dönersiniz.</p>
                  ) : (
                    <button type="button" disabled={!!busy} onClick={() => act('sub', p.id)} className={primary + ' w-full'}>
                      {busy === 'sub' + p.id ? 'Hazırlanıyor…' : `${p.ad} planına geç`}
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
        <p className="mt-4 text-sm text-slate-500">Ödeme yöntemi: Havale/EFT. Ödemeniz elle kontrol edilerek onaylanır; onaydan sonra planınız 1 ay süreyle etkin olur. Kart bilgisi istenmez.</p>
      </section>

      <div className="text-center">
        <a href="#/yonetim" className="text-xs text-slate-400 underline hover:text-slate-600">Yönetici girişi</a>
      </div>
    </div>
  );
}
