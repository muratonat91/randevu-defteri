import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import { Icon, primary, useToast, todayStr, EmptyState, SkeletonList, field } from '../ui.jsx';
import AppointmentCard from '../components/AppointmentCard.jsx';
import AppointmentForm from '../components/AppointmentForm.jsx';
import CustomerForm from '../components/CustomerForm.jsx';

const SCOPES = [['upcoming', 'Yaklaşan'], ['today', 'Bugün'], ['past', 'Geçmiş'], ['all', 'Tümü']];
const ALL_STATUSES = ['', 'bekliyor', 'tamamlandi', 'iptal'];
const STATUS_LABEL = { '': 'Tüm durumlar', bekliyor: 'Bekliyor', tamamlandi: 'Tamamlandı', iptal: 'İptal' };

export default function Appointments({ onUnauthorized }) {
  const toast = useToast();
  const [scope, setScope] = useState('upcoming');
  const [status, setStatus] = useState('');
  const [rows, setRows] = useState(null);
  const [customers, setCustomers] = useState([]);
  const [apptModal, setApptModal] = useState(null);
  const [custModal, setCustModal] = useState(null);
  const [quota, setQuota] = useState(null);

  useEffect(() => { api('plan').then((d) => setQuota({ used: d.usage.randevu_ay, max: d.plan.sinirlar.randevu_ay })).catch(() => {}); }, [rows]);

  const load = useCallback(() => {
    const today = todayStr();
    const qs = new URLSearchParams({ scope, today });
    if (status) qs.set('status', status);
    return Promise.all([api(`appointments?${qs}`), api(`customers?today=${today}`)])
      .then(([a, c]) => { setRows(a); setCustomers(c); })
      .catch((e) => (e.status === 401 ? onUnauthorized() : toast(e.message)));
  }, [scope, status, onUnauthorized, toast]);

  useEffect(() => { setRows(null); load(); }, [load]);

  async function setApptStatus(a, next) {
    try { await api(`appointments/${a.id}`, 'PATCH', { status: next }); await load(); }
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

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold">Randevular</h1>
          {quota && (
            <p className="mt-1 text-sm text-slate-600">
              {quota.max == null ? 'Bu ay randevu hakkı: sınırsız' : `Bu ay randevu hakkı: ${quota.used} / ${quota.max} · kalan ${Math.max(0, quota.max - quota.used)}`}
            </p>
          )}
        </div>
        <button type="button" onClick={newAppt} className={primary + ' inline-flex items-center justify-center gap-2'}><Icon name="plus" />Yeni randevu</button>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Tarih filtresi">
          {SCOPES.map(([key, text]) => (
            <button key={key} type="button" onClick={() => setScope(key)} aria-pressed={scope === key}
              className={'rounded-full px-3.5 py-1.5 text-sm font-medium ring-1 transition ' + (scope === key ? 'bg-emerald-600 text-white ring-emerald-600' : 'bg-white text-slate-700 ring-slate-300 hover:bg-slate-50')}>
              {text}
            </button>
          ))}
        </div>
        <select aria-label="Durum filtresi" value={status} onChange={(e) => setStatus(e.target.value)} className={field + ' mt-0 sm:w-44'}>
          {ALL_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
        </select>
      </div>

      {rows === null ? <SkeletonList rows={3} /> : rows.length === 0 ? (
        <EmptyState icon={scope === 'past' ? 'clock' : 'calendar'} title="Randevu bulunamadı" text="Bu filtreye uygun randevu yok." />
      ) : (
        <div className="space-y-3">
          {rows.map((a) => (
            <AppointmentCard key={a.id} a={a} showDate onStatus={setApptStatus} onEdit={(x) => setApptModal({ appointment: x })} onDelete={remove} />
          ))}
        </div>
      )}

      {apptModal && (
        <AppointmentForm
          appointment={apptModal.appointment} customers={customers}
          onClose={() => setApptModal(null)}
          onSaved={(msg) => { setApptModal(null); toast(msg); load(); }}
        />
      )}
      {custModal && (
        <CustomerForm
          onClose={() => setCustModal(null)}
          onSaved={(msg) => { setCustModal(null); toast(msg); setApptModal({}); load(); }}
        />
      )}
    </div>
  );
}
