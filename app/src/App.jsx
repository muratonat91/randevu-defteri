import { useEffect, useState } from 'react';
import { api, token } from './api.js';
import { Icon, ToastProvider, field, primary } from './ui.jsx';
import Overview from './pages/Overview.jsx';
import Appointments from './pages/Appointments.jsx';
import Customers from './pages/Customers.jsx';
import Plan from './pages/Plan.jsx';
import Admin from './pages/Admin.jsx';

const NAME = 'Randevu Defteri';
const TABS = [
  { key: 'panel', label: 'Panel', icon: 'home' },
  { key: 'randevular', label: 'Randevular', icon: 'calendar' },
  { key: 'musteriler', label: 'Müşteriler', icon: 'users' },
  { key: 'plan', label: 'Plan', icon: 'card' },
];
const ROUTES = [...TABS.map((t) => t.key), 'yonetim'];
const hashTab = () => {
  const h = (window.location.hash || '').replace(/^#\/?/, '');
  return ROUTES.includes(h) ? h : 'panel';
};

function Auth({ onUser }) {
  const [mode, setMode] = useState('login');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    setError(''); setBusy(true);
    try {
      const r = await api(mode, 'POST', Object.fromEntries(new FormData(e.currentTarget)));
      token.set(r.token);
      onUser(r.user);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  const login = mode === 'login';
  return (
    <main className="grid min-h-screen place-items-center bg-gradient-to-b from-emerald-50 to-slate-100 px-4 text-slate-900">
      <form onSubmit={submit} className="grid w-full max-w-sm gap-4 rounded-2xl bg-white p-7 shadow-sm ring-1 ring-slate-900/5">
        <div className="flex items-center gap-3">
          <span className="grid size-11 place-items-center rounded-xl bg-emerald-600 text-white"><Icon name="calendar" className="size-6" /></span>
          <h1 className="text-2xl font-bold">{NAME}</h1>
        </div>
        <p className="text-slate-600">{login ? 'Hesabınıza giriş yapın.' : 'İşletmeniz için yeni hesap oluşturun.'}</p>
        {!login && <label className="text-sm font-medium">Ad soyad<input name="name" required autoComplete="name" className={field} /></label>}
        <label className="text-sm font-medium">E-posta<input name="email" type="email" required autoComplete="email" className={field} /></label>
        <label className="text-sm font-medium">Şifre<input name="password" type="password" minLength={8} required autoComplete={login ? 'current-password' : 'new-password'} className={field} /></label>
        {!login && <p className="-mt-2 text-xs text-slate-500">En az 8 karakter.</p>}
        {error && <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2.5 text-sm text-rose-700">{error}</p>}
        <button disabled={busy} className={primary}>{busy ? 'Lütfen bekleyin…' : login ? 'Giriş yap' : 'Kayıt ol'}</button>
        <button type="button" onClick={() => { setMode(login ? 'register' : 'login'); setError(''); }} className="text-sm text-emerald-700 underline">
          {login ? 'Hesabım yok, kayıt ol' : 'Zaten hesabım var, giriş yap'}
        </button>
      </form>
    </main>
  );
}

function Shell({ user, onLogout }) {
  const [tab, setTab] = useState(hashTab);
  useEffect(() => {
    const on = () => setTab(hashTab());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  const go = (k) => { if (window.location.hash !== `#/${k}`) window.location.hash = `#/${k}`; setTab(k); window.scrollTo({ top: 0 }); };
  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <span className="grid size-9 place-items-center rounded-xl bg-emerald-600 text-white"><Icon name="calendar" className="size-5" /></span>
            <strong className="text-lg font-bold">{NAME}</strong>
          </div>
          <div className="flex items-center gap-2 text-sm">
            <span className="hidden max-w-44 truncate text-slate-600 sm:inline">{user.name || user.email}</span>
            <button type="button" onClick={onLogout} className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900"><Icon name="logout" className="size-4" />Çıkış</button>
          </div>
        </div>
        <nav className="mx-auto hidden max-w-5xl gap-1 px-4 pb-2 sm:flex" aria-label="Ana menü">
          {TABS.map((t) => (
            <button key={t.key} type="button" onClick={() => go(t.key)} aria-current={tab === t.key ? 'page' : undefined}
              className={'inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium ' + (tab === t.key ? 'bg-emerald-50 text-emerald-700' : 'text-slate-600 hover:bg-slate-100')}>
              <Icon name={t.icon} className="size-4" />{t.label}
            </button>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-5xl px-4 pb-28 pt-6 sm:pb-12">
        {tab === 'panel' && <Overview user={user} onUnauthorized={onLogout} />}
        {tab === 'randevular' && <Appointments onUnauthorized={onLogout} />}
        {tab === 'musteriler' && <Customers onUnauthorized={onLogout} />}
        {tab === 'plan' && <Plan onUnauthorized={onLogout} />}
        {tab === 'yonetim' && <Admin />}
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] sm:hidden" aria-label="Ana menü">
        <div className="grid grid-cols-4">
          {TABS.map((t) => (
            <button key={t.key} type="button" onClick={() => go(t.key)} aria-current={tab === t.key ? 'page' : undefined}
              className={'flex flex-col items-center gap-1 py-2.5 text-xs font-medium ' + (tab === t.key ? 'text-emerald-700' : 'text-slate-500')}>
              <Icon name={t.icon} />{t.label}
            </button>
          ))}
        </div>
      </nav>
    </div>
  );
}

export default function App() {
  const [user, setUser] = useState(undefined);
  useEffect(() => {
    if (token.get()) api('me').then((r) => setUser(r.user)).catch(() => setUser(null));
    else setUser(null);
  }, []);
  async function logout() { await api('logout', 'POST').catch(() => {}); token.set(''); setUser(null); }
  if (user === undefined) return <div className="grid min-h-screen place-items-center bg-slate-100 text-slate-500">Yükleniyor…</div>;
  return <ToastProvider>{user ? <Shell user={user} onLogout={logout} /> : <Auth onUser={setUser} />}</ToastProvider>;
}
