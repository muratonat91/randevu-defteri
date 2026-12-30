import { useState } from 'react';
import { api } from '../api.js';
import { field, primary, ghost, useToast, formatDate } from '../ui.jsx';

const tl = (k) => `${(k / 100).toLocaleString('tr-TR', { minimumFractionDigits: k % 100 ? 2 : 0 })} TL`;

// Yönetici anahtarı yalnızca bellekte (state) tutulur; hiçbir yerde saklanmaz.
export default function Admin() {
  const toast = useToast();
  const [key, setKey] = useState('');
  const [activeKey, setActiveKey] = useState('');
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');

  async function load(k) {
    setError('');
    try {
      const r = await api('admin/pending', 'GET', undefined, { 'X-Admin-Key': k });
      setRows(r.pending); setActiveKey(k);
    } catch (e) {
      setRows(null); setError(e.message);
    }
  }
  async function decide(id, kind) {
    setBusy(id + kind);
    try {
      await api(`admin/subscriptions/${id}/${kind}`, 'POST', undefined, { 'X-Admin-Key': activeKey });
      toast(kind === 'approve' ? 'Ödeme onaylandı, plan etkinleştirildi.' : 'Ödeme reddedildi.');
      await load(activeKey);
    } catch (e) { toast(e.message); }
    finally { setBusy(''); }
  }

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">Yönetim · Bekleyen havaleler</h1>
      {!activeKey ? (
        <form onSubmit={(e) => { e.preventDefault(); load(key); }} className="grid max-w-sm gap-3 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-900/5">
          <label className="text-sm font-medium">Yönetici anahtarı
            <input type="password" value={key} onChange={(e) => setKey(e.target.value)} required autoComplete="off" className={field} />
          </label>
          <p className="text-xs text-slate-500">Anahtar yalnızca bu sayfa açıkken bellekte tutulur.</p>
          {error && <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2.5 text-sm text-rose-700">{error}</p>}
          <button className={primary}>Giriş yap</button>
        </form>
      ) : rows === null ? <p className="text-slate-500">Yükleniyor…</p> : rows.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-slate-300 bg-white/70 px-4 py-10 text-center text-slate-600">Bekleyen havale ödemesi yok.</p>
      ) : (
        <div className="space-y-3">
          {rows.map((r) => (
            <article key={r.id} className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-900/5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-mono text-base font-bold tracking-wide">{r.reference}</p>
                  <p className="mt-0.5 text-sm text-slate-700">{r.plan_ad} · <strong>{tl(r.fiyat_kurus)}</strong></p>
                  <p className="text-sm text-slate-600">{r.user_email}{r.user_name ? ` · ${r.user_name}` : ''}</p>
                  <p className="text-xs text-slate-500">{formatDate(String(r.created_at).slice(0, 10))} · {r.provider}</p>
                </div>
                <div className="flex gap-2">
                  <button type="button" disabled={!!busy} onClick={() => decide(r.id, 'approve')} className="rounded-xl bg-emerald-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60">Onayla</button>
                  <button type="button" disabled={!!busy} onClick={() => decide(r.id, 'reject')} className={ghost + ' px-3.5 py-2 text-sm'}>Reddet</button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
      {activeKey && <button type="button" onClick={() => { setActiveKey(''); setRows(null); setKey(''); }} className="text-sm text-slate-500 underline">Anahtarı unut ve çık</button>}
    </div>
  );
}
