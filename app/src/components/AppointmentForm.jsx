import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { Modal, field, primary, ghost, todayStr } from '../ui.jsx';

const label = 'block text-sm font-medium text-slate-700';

export default function AppointmentForm({ appointment, customers, presetCustomerId, onClose, onSaved }) {
  const editing = !!appointment;
  const [f, setF] = useState(() => ({
    customer_id: appointment?.customer_id || presetCustomerId || (customers.length === 1 ? customers[0].id : ''),
    service: appointment?.service || '',
    appt_date: appointment?.appt_date || todayStr(),
    appt_time: appointment?.appt_time || '',
    note: appointment?.note || '',
  }));
  const [busy, setBusy] = useState([]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.value }));

  // Musteri listesi form acildiktan sonra yuklenebilir; tek musteri varsa otomatik sec.
  useEffect(() => {
    if (!presetCustomerId && customers.length === 1) setF((p) => (p.customer_id ? p : { ...p, customer_id: customers[0].id }));
  }, [customers, presetCustomerId]);

  useEffect(() => {
    let live = true;
    api(`busy?date=${f.appt_date}${appointment ? `&exclude=${appointment.id}` : ''}`).then((t) => live && setBusy(t)).catch(() => {});
    return () => { live = false; };
  }, [f.appt_date, appointment]);

  async function submit(e) {
    e.preventDefault();
    setError(''); setSaving(true);
    try {
      if (editing) await api(`appointments/${appointment.id}`, 'PATCH', f);
      else await api('appointments', 'POST', f);
      onSaved(editing ? 'Randevu güncellendi.' : 'Randevu oluşturuldu.');
    } catch (err) { setError(err.message); }
    finally { setSaving(false); }
  }

  return (
    <Modal title={editing ? 'Randevuyu düzenle' : 'Yeni randevu'} onClose={onClose}>
      <form onSubmit={submit} className="grid gap-4">
        <label className={label}>Müşteri
          <select name="customer_id" required value={f.customer_id} onChange={set('customer_id')} className={field}>
            <option value="" disabled>Müşteri seçin</option>
            {customers.map((c) => <option key={c.id} value={c.id}>{c.name}{c.phone ? ` · ${c.phone}` : ''}</option>)}
          </select>
        </label>
        <label className={label}>Hizmet
          <input name="service" required maxLength={120} placeholder="Örn. Saç kesimi" autoComplete="off" value={f.service} onChange={set('service')} className={field} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className={label}>Tarih<input name="appt_date" type="date" required value={f.appt_date} onChange={set('appt_date')} className={field} /></label>
          <label className={label}>Saat<input name="appt_time" type="time" required value={f.appt_time} onChange={set('appt_time')} className={field} /></label>
        </div>
        {busy.length > 0 && <p className="-mt-1 text-sm text-slate-500">Bu tarihte dolu saatler: <span className="font-medium text-slate-700">{busy.join(', ')}</span></p>}
        <label className={label}>Not <span className="font-normal text-slate-400">(isteğe bağlı)</span>
          <textarea name="note" rows={2} maxLength={500} value={f.note} onChange={set('note')} className={field + ' resize-none'} />
        </label>
        {error && <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2.5 text-sm text-rose-700">{error}</p>}
        <div className="flex gap-3">
          <button type="button" onClick={onClose} className={ghost + ' flex-1'}>Vazgeç</button>
          <button disabled={saving} className={primary + ' flex-1'}>{saving ? 'Kaydediliyor…' : editing ? 'Kaydet' : 'Randevu oluştur'}</button>
        </div>
      </form>
    </Modal>
  );
}
