import { StatusBadge, Icon, btnSm, formatDate } from '../ui.jsx';

export default function AppointmentCard({ a, onStatus, onEdit, onDelete, showDate = false }) {
  return (
    <article className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-900/5">
      <div className="flex items-start gap-3">
        <div className="grid w-14 shrink-0 place-items-center rounded-xl bg-slate-100 px-1 py-2 text-base font-bold tabular-nums">{a.appt_time}</div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h3 className="font-semibold">{a.customer_name}</h3>
            <StatusBadge status={a.status} />
          </div>
          <p className="mt-0.5 text-sm text-slate-600">{a.service}{showDate ? ` · ${formatDate(a.appt_date)}` : ''}</p>
          {a.note && <p className="mt-1.5 rounded-lg bg-slate-50 px-2.5 py-1.5 text-sm text-slate-600">{a.note}</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            {a.status === 'bekliyor' && (
              <>
                <button type="button" onClick={() => onStatus(a, 'tamamlandi')} className={btnSm + ' border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'}><Icon name="check" className="size-4" />Tamamla</button>
                <button type="button" onClick={() => onStatus(a, 'iptal')} className={btnSm + ' border-rose-200 text-rose-700 hover:bg-rose-50'}>İptal et</button>
              </>
            )}
            {a.status === 'tamamlandi' && <button type="button" onClick={() => onStatus(a, 'bekliyor')} className={btnSm + ' border-slate-200 text-slate-700 hover:bg-slate-50'}>Bekliyor'a al</button>}
            {a.status === 'iptal' && <button type="button" onClick={() => onStatus(a, 'bekliyor')} className={btnSm + ' border-slate-200 text-slate-700 hover:bg-slate-50'}>Geri al</button>}
            <button type="button" onClick={() => onEdit(a)} className={btnSm + ' border-slate-200 text-slate-700 hover:bg-slate-50'}>Düzenle</button>
            <button type="button" onClick={() => onDelete(a)} className={btnSm + ' border-transparent text-slate-500 hover:bg-slate-100 hover:text-rose-700'}>Sil</button>
          </div>
        </div>
      </div>
    </article>
  );
}
