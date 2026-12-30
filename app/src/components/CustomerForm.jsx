import { useState } from 'react';
import { api } from '../api.js';
import { Modal, field, primary, ghost, todayStr } from '../ui.jsx';

const label = 'block text-sm font-medium text-slate-700';

export default function CustomerForm({ customer, onClose, onSaved }) {
  const editing = !!customer;
  const [f, setF] = useState({ name: customer?.name || '', phone: customer?.phone || '', note: customer?.note || '' });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setError(''); setSaving(true);
    try {
      if (editing) await api(`customers/${customer.id}?today=${todayStr()}`, 'PATCH', f);
      else await api('customers', 'POST', f);
      onSaved(editing ? 'Müşteri güncellendi.' : 'Müşteri eklendi.');
    } catch (err) { setError(err.message); }
    finally { setSaving(false); }
  }

  return (
    <Modal title={editing ? 'Müşteriyi düzenle' : 'Yeni müşteri'} onClose={onClose}>
      <form onSubmit={submit} className="grid gap-4">
        <label className={label}>Ad soyad
          <input name="name" required maxLength={120} autoComplete="off" autoFocus value={f.name} onChange={set('name')} className={field} />
        </label>
        <label className={label}>Telefon <span className="font-normal text-slate-400">(isteğe bağlı)</span>
          <input name="phone" type="tel" inputMode="tel" maxLength={40} autoComplete="off" placeholder="05xx xxx xx xx" value={f.phone} onChange={set('phone')} className={field} />
        </label>
        <label className={label}>Not <span className="font-normal text-slate-400">(isteğe bağlı)</span>
          <textarea name="note" rows={2} maxLength={500} value={f.note} onChange={set('note')} className={field + ' resize-none'} />
        </label>
        {error && <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2.5 text-sm text-rose-700">{error}</p>}
        <div className="flex gap-3">
          <button type="button" onClick={onClose} className={ghost + ' flex-1'}>Vazgeç</button>
          <button disabled={saving} className={primary + ' flex-1'}>{saving ? 'Kaydediliyor…' : editing ? 'Kaydet' : 'Müşteri ekle'}</button>
        </div>
      </form>
    </Modal>
  );
}
