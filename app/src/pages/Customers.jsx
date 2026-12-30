import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import { Icon, primary, btnSm, useToast, todayStr, formatDate, initials, EmptyState, SkeletonList, field } from '../ui.jsx';
import CustomerForm from '../components/CustomerForm.jsx';
import AppointmentForm from '../components/AppointmentForm.jsx';

export default function Customers({ onUnauthorized }) {
  const toast = useToast();
  const [rows, setRows] = useState(null);
  const [q, setQ] = useState('');
  const [custModal, setCustModal] = useState(null);
  const [apptModal, setApptModal] = useState(null);
  const [quota, setQuota] = useState(null);

  const load = useCallback(() => api(`customers?today=${todayStr()}`).then(setRows)
    .catch((e) => (e.status === 401 ? onUnauthorized() : toast(e.message))), [onUnauthorized, toast]);
  useEffect(() => { api('plan').then((d) => setQuota({ used: d.usage.musteri, max: d.plan.sinirlar.musteri })).catch(() => {}); }, [rows]);

  useEffect(() => { load(); }, [load]);

  async function remove(c) {
    if (!confirm(`"${c.name}" silinsin mi? Bu müşterinin tüm randevuları da silinir.`)) return;
    try { await api(`customers/${c.id}`, 'DELETE'); toast('Müşteri silindi.'); await load(); }
    catch (e) { toast(e.message); }
  }

  const needle = q.trim().toLocaleLowerCase('tr-TR');
  const list = rows?.filter((c) => !needle || `${c.name} ${c.phone}`.toLocaleLowerCase('tr-TR').includes(needle));

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold">Müşteriler</h1>
          {quota && (
            <p className="mt-1 text-sm text-slate-600">
              {quota.max == null ? 'Müşteri hakkı: sınırsız' : `Müşteri hakkı: ${quota.used} / ${quota.max} · kalan ${Math.max(0, quota.max - quota.used)}`}
            </p>
          )}
        </div>
        <button type="button" onClick={() => setCustModal({})} className={primary + ' inline-flex items-center justify-center gap-2'}><Icon name="plus" />Yeni müşteri</button>
      </div>

      <div className="relative">
        <Icon name="search" className="pointer-events-none absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-slate-400" />
        <input type="search" aria-label="Müşteri ara" placeholder="İsim veya telefon ile ara" value={q} onChange={(e) => setQ(e.target.value)} className={field + ' mt-0 pl-11'} />
      </div>

      {rows === null ? <SkeletonList rows={3} /> : rows.length === 0 ? (
        <EmptyState icon="users" title="Henüz müşteri yok" text="İlk müşterinizi ekleyerek başlayın."
          action={<button type="button" onClick={() => setCustModal({})} className={primary + ' inline-flex items-center gap-2'}><Icon name="plus" />Müşteri ekle</button>} />
      ) : list.length === 0 ? (
        <EmptyState icon="search" title="Sonuç bulunamadı" text={`"${q.trim()}" ile eşleşen müşteri yok.`} />
      ) : (
        <div className="space-y-3">
          {list.map((c) => (
            <article key={c.id} className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-900/5">
              <div className="flex items-start gap-3">
                <span className="grid size-11 shrink-0 place-items-center rounded-full bg-emerald-100 text-sm font-bold text-emerald-700">{initials(c.name)}</span>
                <div className="min-w-0 flex-1">
                  <h3 className="break-words font-semibold">{c.name}</h3>
                  {c.phone ? (
                    <a href={`tel:${c.phone.replace(/[^\d+]/g, '')}`} className="mt-0.5 inline-flex items-center gap-1.5 text-sm text-emerald-700"><Icon name="phone" className="size-4" />{c.phone}</a>
                  ) : <p className="mt-0.5 text-sm text-slate-400">Telefon yok</p>}
                  {c.note && <p className="mt-1 text-sm text-slate-600">{c.note}</p>}
                  <p className="mt-1 text-xs text-slate-500">{c.appointment_count} randevu{c.next_date ? ` · sıradaki ${formatDate(c.next_date)}` : ''}</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" onClick={() => setApptModal({ presetCustomerId: c.id })} className={btnSm + ' border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'}><Icon name="calendar" className="size-4" />Randevu ver</button>
                    <button type="button" onClick={() => setCustModal({ customer: c })} className={btnSm + ' border-slate-200 text-slate-700 hover:bg-slate-50'}>Düzenle</button>
                    <button type="button" onClick={() => remove(c)} className={btnSm + ' border-transparent text-slate-500 hover:bg-slate-100 hover:text-rose-700'}>Sil</button>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {custModal && (
        <CustomerForm
          customer={custModal.customer}
          onClose={() => setCustModal(null)}
          onSaved={(msg) => { setCustModal(null); toast(msg); load(); }}
        />
      )}
      {apptModal && (
        <AppointmentForm
          customers={rows || []} presetCustomerId={apptModal.presetCustomerId}
          onClose={() => setApptModal(null)}
          onSaved={(msg) => { setApptModal(null); toast(msg); load(); }}
        />
      )}
    </div>
  );
}
