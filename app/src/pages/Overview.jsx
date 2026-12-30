import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import { Icon, primary, useToast, todayStr, longDate, EmptyState, SkeletonList } from '../ui.jsx';
import AppointmentCard from '../components/AppointmentCard.jsx';
import AppointmentForm from '../components/AppointmentForm.jsx';
import CustomerForm from '../components/CustomerForm.jsx';

const TONES = {
  emerald: 'bg-emerald-500', amber: 'bg-amber-500', rose: 'bg-rose-500', slate: 'bg-slate-400', sky: 'bg-sky-500',
};
function Stat({ label, value, hint, tone }) {
  return (
    <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-900/5">
      <p className="flex items-center gap-2 text-sm font-medium text-slate-600"><span className={`size-2 rounded-full ${TONES[tone]}`} />{label}</p>
      <p className="mt-1 text-3xl font-bold tabular-nums">{value ?? '—'}</p>
      <p className="text-xs text-slate-500">{hint}</p>
    </div>
  );
}

export default function Overview({ user, onUnauthorized }) {
  const toast = useToast();
  const [data, setData] = useState(null);
  const [customers, setCustomers] = useState([]);
  const [apptModal, setApptModal] = useState(null);
  const [custModal, setCustModal] = useState(null);

  const load = useCallback(() => {
    const today = todayStr();
    return Promise.all([api(`overview?date=${today}`), api(`customers?today=${today}`)])
      .then(([o, c]) => { setData(o); setCustomers(c); })
      .catch((e) => (e.status === 401 ? onUnauthorized() : toast(e.message)));
  }, [onUnauthorized, toast]);

  useEffect(() => { load(); }, [load]);

  async function setStatus(a, status) {
    try { await api(`appointments/${a.id}`, 'PATCH', { status }); await load(); }
    catch (e) { toast(e.message); }
  }
  async function remove(a) {
    if (!confirm(`"${a.customer_name}" randevusu silinsin mi?`)) return;
    try { await api(`appointments/${a.id}`, 'DELETE'); toast('Randevu silindi.'); await load(); }
    catch (e) { toast(e.message); }
  }
  function newAppt() {
    if (!customers.length) { toast('Önce bir müşteri ekleyin.'); setCustModal({}); return; }
    setApptModal({});
  }

  const s = data?.stats;
  const firstName = (user.name || '').trim().split(/\s+/)[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold">{firstName ? `Merhaba, ${firstName}` : 'Panel'}</h1>
          <p className="mt-1 text-slate-600 first-letter:uppercase">{longDate(todayStr())}</p>
        </div>
        <button type="button" onClick={newAppt} className={primary + ' inline-flex items-center justify-center gap-2'}><Icon name="plus" />Yeni randevu</button>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5">
        <Stat label="Bugün" value={s?.today_total} hint="randevu" tone="sky" />
        <Stat label="Bekleyen" value={s?.today_pending} hint="bugün" tone="amber" />
        <Stat label="Tamamlanan" value={s?.today_done} hint="bugün" tone="emerald" />
        <Stat label="İptal" value={s?.today_cancelled} hint="bugün" tone="rose" />
        <div className="col-span-2 sm:col-span-4 lg:col-span-1"><Stat label="Müşteri" value={s?.customers} hint="kayıtlı" tone="slate" /></div>
      </div>

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold">Bugünün randevuları</h2>
          {data && <span className="text-sm text-slate-500">{data.today.length} kayıt</span>}
        </div>
        {!data ? <SkeletonList rows={2} /> : data.today.length === 0 ? (
          <EmptyState
            title="Bugün için randevu yok"
            text="Yeni bir randevu oluşturarak günü planlayın."
            action={<button type="button" onClick={newAppt} className={primary + ' inline-flex items-center gap-2'}><Icon name="plus" />Randevu ekle</button>}
          />
        ) : (
          <div className="space-y-3">
            {data.today.map((a) => <AppointmentCard key={a.id} a={a} onStatus={setStatus} onEdit={(x) => setApptModal({ appointment: x })} onDelete={remove} />)}
          </div>
        )}
      </section>

      {apptModal && (
        <AppointmentForm
          appointment={apptModal.appointment} customers={customers}
          onClose={() => setApptModal(null)}
          onSaved={(msg) => { setApptModal(null); toast(msg); load(); }}
        />
      )}
      {custModal && (
        <CustomerForm
          customer={custModal.customer}
          onClose={() => setCustModal(null)}
          onSaved={(msg) => { setCustModal(null); toast(msg); setApptModal({}); load(); }}
        />
      )}
    </div>
  );
}
