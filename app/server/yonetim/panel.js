// Yonetim paneli arayuzu (derleme istemez). Butun metin DOM dugumu olarak yazilir; veri HTML olarak islenmez.
(() => {
  const root = document.getElementById('kok');
  let mem = null, S = null, site = '', draw = 0;
  const token = (v) => { try { if (v === null) sessionStorage.removeItem('yonetim'); else if (v) sessionStorage.setItem('yonetim', v); if (v !== undefined) mem = v; return mem || sessionStorage.getItem('yonetim'); } catch { if (v !== undefined) mem = v; return mem; } };
  const h = (tag, p, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(p || {})) { if (v === undefined || v === null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'value' || k === 'checked' || k === 'indeterminate') e[k] = v; else e.setAttribute(k, v === true ? '' : v); }
    e.append(...kids.flat(9).filter((x) => x !== null && x !== undefined && x !== false)); return e;
  };
  const nf = new Intl.NumberFormat('tr-TR'), tl = new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' });
  const dt = (v, opt) => { const d = new Date(/^\d{4}-\d\d-\d\d$/.test(v) ? `${v}T12:00:00` : v); return Number.isNaN(+d) ? String(v) : d.toLocaleString('tr-TR', opt || { dateStyle: 'medium', timeStyle: 'short' }); };
  const T = (n) => S.tablolar.find((t) => t.ad === n);

  async function call(path, { method = 'GET', body, raw } = {}) {
    const r = await fetch(`api/${path}`, { method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token() ? { Authorization: `Bearer ${token()}` } : {}) }, body: body && JSON.stringify(body) }).catch(() => { throw new Error('Bağlantı kurulamadı'); });
    if (raw && r.ok) return r.blob();
    const j = await r.json().catch(() => ({}));
    if (r.status === 401 && path !== 'giris') { token(null); login('Oturum süresi doldu, yeniden girin.'); throw Object.assign(new Error('Oturum bitti'), { quiet: true }); }
    if (!r.ok) throw new Error(j.error || 'İşlem yapılamadı');
    return j;
  }
  function toast(text, bad) { document.querySelector('.bildirim')?.remove(); const e = h('div', { class: `bildirim${bad ? ' kotu' : ''}`, role: bad ? 'alert' : 'status' }, text); document.body.append(e); setTimeout(() => e.remove(), 4500); }
  const run = (fn) => async (ev) => { ev?.preventDefault?.(); const b = ev?.submitter || ev?.currentTarget; if (b && 'disabled' in b) b.disabled = true; try { await fn(ev); } catch (e) { if (!e.quiet) toast(e.message, true); } finally { if (b && 'disabled' in b) b.disabled = false; } };
  async function download(path, name) { const u = URL.createObjectURL(await call(path, { raw: true })); h('a', { href: u, download: name }).click(); setTimeout(() => URL.revokeObjectURL(u), 5000); }
  function ask(title, text, yes, extra) {
    return new Promise((ok) => {
      const d = h('dialog', { onclose: () => { d.remove(); ok(d.returnValue === 'evet'); } }, h('form', { method: 'dialog' }, h('h2', {}, title), text && h('p', {}, text), extra, h('div', { class: 'sira son' }, h('button', { class: 'dugme', value: 'hayir' }, 'Vazgeç'), h('button', { class: 'dugme tehlike', value: 'evet' }, yes))));
      document.body.append(d); d.showModal();
    });
  }
  const go = (x) => { if (location.hash === x) route(); else location.hash = x; };
  const link = (href, cls, ...k) => h('a', { href, class: cls }, ...k);
  const btn = (text, fn, cls = 'dugme', p = {}) => h('button', { type: 'button', class: cls, onclick: run(fn), ...p }, text);

  function show(c, v, t, et) {
    if (v === null || v === undefined || v === '') return h('span', { class: 'soluk' }, '–');
    if (c.bag) return link(`#/k/${c.bag}/${encodeURIComponent(v)}`, 'bag', et?.[c.ad]?.[v] || String(v).slice(0, 8));
    if (c.tur === 'evet') return Number(v) || v === true ? h('span', { class: 'rozet iyi' }, '✓ Evet') : h('span', { class: 'rozet' }, 'Hayır');
    if (c.tur === 'zaman') return dt(v); if (c.tur === 'tarih') return dt(v, { dateStyle: 'medium' });
    if (c.tur === 'kurus') return tl.format(v / 100); if (c.tur === 'tam' || c.tur === 'sayi') return nf.format(v);
    const s = typeof v === 'object' ? JSON.stringify(v) : String(v);
    if (/^(status|state|role|plan|durum)$/.test(c.ad)) return h('span', { class: 'rozet' }, S.degerler[s] || s);
    return s;
  }

  // ---- Giris
  function login(note) {
    S = null; document.title = `Yönetim girişi${site ? ` · ${site}` : ''}`;
    const i = h('input', { type: 'password', id: 'anahtar', autocomplete: 'current-password', required: true });
    root.replaceChildren(h('main', { class: 'giris' }, h('form', { class: 'kutu', onsubmit: run(async () => { token((await call('giris', { method: 'POST', body: { anahtar: i.value.trim() } })).jeton); await start(); }) },
      h('h1', {}, site || 'Yönetim'), h('p', { class: 'soluk' }, note || 'Yönetim paneline girmek için yönetici anahtarınızı yazın.'), h('label', { for: 'anahtar' }, 'Yönetici anahtarı'), i, h('button', { class: 'dugme ana' }, 'Giriş yap'))));
    i.focus();
  }
  async function start() { S = await call('sema'); shell(); route(); }

  // ---- Cerceve
  let body, nav;
  function shell() {
    const data = S.tablolar.filter((t) => t.ad !== 'yonetim_kayit'), item = (href, text) => link(href, 'menu', text);
    const s = h('input', { type: 'search', placeholder: 'Her yerde ara', 'aria-label': 'Her yerde ara' });
    nav = h('nav', { 'aria-label': 'Yönetim menüsü' }, h('div', { class: 'marka' }, site), item('#/ozet', 'Özet'), S.raporVar && item('#/raporlar', 'Raporlar'), h('div', { class: 'grup' }, 'Kayıtlar'), data.map((t) => item(`#/t/${t.ad}`, t.baslik)), h('div', { class: 'grup' }, 'Yönetim'), item('#/t/yonetim_kayit', 'İşlem geçmişi'), item('#/sistem', 'Sistem ve yedek'),
      btn('Çıkış', () => { token(null); login('Çıkış yapıldı.'); }, 'menu'));
    body = h('main', { id: 'icerik', tabindex: '-1' });
    const m = h('button', { type: 'button', class: 'dugme mobil', 'aria-expanded': 'false', onclick: () => m.setAttribute('aria-expanded', String(nav.classList.toggle('acik'))) }, 'Menü');
    nav.addEventListener('click', (e) => { if (e.target.closest('a')) { nav.classList.remove('acik'); m.setAttribute('aria-expanded', 'false'); } });
    root.replaceChildren(h('div', { class: 'kabuk' }, nav, h('div', { class: 'sag' }, h('header', {}, m, h('form', { role: 'search', onsubmit: (e) => { e.preventDefault(); if (s.value.trim().length > 1) go(`#/ara/${encodeURIComponent(s.value.trim())}`); } }, s)), body)));
  }
  async function route() {
    if (!S) return; const me = ++draw, [path, qs] = (location.hash.slice(2) || 'ozet').split('?'), [page, a, b] = path.split('/').map((x) => { try { return decodeURIComponent(x); } catch { return x; } });
    const active = page === 'k' || page === 'yeni' ? `#/t/${a}` : `#/${page}${page === 't' ? `/${a}` : ''}`;
    for (const x of nav.querySelectorAll('a')) x.getAttribute('href') === active ? x.setAttribute('aria-current', 'page') : x.removeAttribute('aria-current');
    try {
      const v = await ({ ozet: dash, raporlar: reports, sistem, ara: search, t: list, k: record, yeni: create }[page] || dash)(a, b, new URLSearchParams(qs));
      if (me !== draw) return; body.replaceChildren(...[v].flat().filter(Boolean)); document.title = `${body.querySelector('h1')?.textContent || 'Yönetim'} · ${site}`; scrollTo(0, 0);
    } catch (e) { if (me === draw && !e.quiet) body.replaceChildren(h('h1', {}, 'Açılamadı'), h('p', {}, e.message), btn('Yeniden dene', route)); }
  }
  addEventListener('hashchange', route);

  // ---- Ozet
  let gun = 30;
  const change = (n, o) => (!o ? (n ? 'önceki dönemde yok' : 'yeni kayıt yok') : `önceki döneme göre ${n >= o ? '+' : '−'}%${nf.format(Math.abs(Math.round(((n - o) / o) * 100)))}`);
  function chart(t) {
    const top = Math.max(1, ...t.seri.map((x) => x.n)), short = (g) => dt(g, { day: 'numeric', month: 'short' });
    return h('section', { class: 'kutu' }, h('h2', {}, t.baslik), h('p', { class: 'soluk' }, `${nf.format(t.yeni)} yeni · ${change(t.yeni, t.once)}`),
      h('div', { class: 'grafik', role: 'img', 'aria-label': `${t.baslik}: ${gun} günde ${t.yeni} yeni kayıt, bir günde en çok ${top}` }, h('span', { class: 'tepe' }, nf.format(top)), t.seri.map((x) => h('div', { class: 'cubuk', 'data-ipucu': `${short(x.g)}: ${nf.format(x.n)}` }, h('i', { style: `height:${x.n ? Math.max(2, (x.n / top) * 100) : 0}%` })))),
      h('div', { class: 'eksen' }, h('span', {}, short(t.seri[0].g)), h('span', {}, 'Bugün')),
      h('details', {}, h('summary', {}, 'Tablo olarak göster'), h('div', { class: 'kaydir kisa' }, h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Gün'), h('th', { class: 'sayi' }, 'Yeni'))), h('tbody', {}, [...t.seri].reverse().map((x) => h('tr', {}, h('td', {}, short(x.g)), h('td', { class: 'sayi' }, nf.format(x.n)))))))));
  }
  async function dash() {
    const d = await call(`ozet?gun=${gun}`), sel = h('select', { 'aria-label': 'Dönem', onchange: () => { gun = Number(sel.value); route(); } }, [7, 30, 90].map((n) => h('option', { value: String(n) }, `Son ${n} gün`))); sel.value = String(gun);
    const first = (t) => (T(t.tablo).kullanici ? 0 : 1), charts = d.tablolar.filter((t) => t.seri).sort((a, b) => first(a) - first(b));
    return [h('div', { class: 'ust' }, h('h1', {}, 'Özet'), sel),
      h('div', { class: 'kartlar' }, d.kartlar.map((k) => h('div', { class: 'kutu kart' }, h('span', { class: 'soluk' }, k.ad), h('b', {}, k.n === null ? '–' : k.birim === 'kurus' ? tl.format(k.n / 100) : nf.format(k.n)))),
        d.tablolar.filter((t) => t.tablo !== 'sessions').map((t) => link(`#/t/${t.tablo}`, 'kutu kart', h('span', { class: 'soluk' }, t.baslik), h('b', {}, nf.format(t.toplam)), t.seri && h('small', {}, `${nf.format(t.yeni)} yeni`)))),
      h('div', { class: 'ikili' }, charts.map(chart)),
      h('section', { class: 'kutu' }, h('h2', {}, 'Son yönetim işlemleri'), d.son.length ? h('ul', { class: 'liste' }, d.son.map((x) => h('li', {}, h('span', {}, `${x.islem}${x.tablo ? ` · ${T(x.tablo)?.baslik || x.tablo}` : ''}`), h('span', { class: 'soluk' }, dt(x.created_at))))) : h('p', { class: 'soluk' }, 'Henüz işlem yok.'))];
  }
  async function reports() {
    const d = await call('raporlar');
    return [h('h1', {}, 'Raporlar'), d.map((r) => { const k = Object.keys(r.rows[0] || {}); return h('section', { class: 'kutu' }, h('h2', {}, r.ad), r.hata ? h('p', {}, 'Bu rapor hazırlanamadı.') : !r.rows.length ? h('p', { class: 'soluk' }, 'Gösterilecek veri yok.') : h('div', { class: 'kaydir' }, h('table', {}, h('thead', {}, h('tr', {}, k.map((x) => h('th', {}, x)))), h('tbody', {}, r.rows.map((x) => h('tr', {}, k.map((c) => h('td', {}, x[c] === null ? '–' : String(x[c])))))))))})];
  }
  async function search(text) {
    const d = await call(`ara?q=${encodeURIComponent(text)}`);
    return [h('h1', {}, `“${text}” için sonuçlar`), d.length ? d.map((g) => h('section', { class: 'kutu' }, h('h2', {}, g.baslik), h('ul', { class: 'liste' }, g.rows.map((r) => h('li', {}, link(`#/k/${g.tablo}/${encodeURIComponent(r.id)}`, 'bag', r.ad), h('span', { class: 'soluk' }, r.ek)))), link(`#/t/${g.tablo}?q=${encodeURIComponent(text)}`, 'bag', 'Tümünü gör'))) : h('p', {}, 'Eşleşen kayıt yok. Daha kısa bir sözcük deneyin.')];
  }

  // ---- Liste
  async function list(name, _b, f) {
    const t = T(name); if (!t) throw new Error('Tablo bulunamadı');
    const d = await call(`tablo/${encodeURIComponent(name)}?${f}`), sec = new Set(), key = t.anahtar;
    const set = (o) => { const n = new URLSearchParams(f); for (const [k, v] of Object.entries(o)) v ? n.set(k, v) : n.delete(k); if (!('sayfa' in o)) n.delete('sayfa'); go(`#/t/${name}?${n}`); };
    const cs = t.sutunlar.filter((c) => !(c.pk && t.etiket)), s = h('input', { type: 'search', placeholder: 'Bu listede ara', 'aria-label': 'Bu listede ara', value: f.get('q') || '' });
    const day = (k, l) => { const i = h('input', { type: 'date', 'aria-label': l, title: l, value: f.get(k) || '', onchange: () => set({ [k]: i.value }) }); return i; };
    const bar = h('div', { class: 'secim', hidden: true }), all = h('input', { type: 'checkbox', 'aria-label': 'Sayfadakilerin tümünü seç' }), boxes = [];
    const sync = () => { bar.hidden = !sec.size; bar.firstChild.textContent = `${sec.size} kayıt seçili`; all.checked = sec.size === d.rows.length && sec.size > 0; all.indeterminate = sec.size > 0 && !all.checked; };
    const bulk = async (islem) => { const r = await call(`tablo/${name}/toplu`, { method: 'POST', body: { ids: [...sec], islem } }); toast(`${r.n} kayıt işlendi`); route(); };
    bar.append(h('b', {}), ...t.islemler.map((x, i) => btn(x, () => bulk(i))), btn('Seçilenleri sil', async () => { if (await ask(`${sec.size} kayıt silinsin mi?`, 'Bu işlem geri alınamaz.', 'Sil')) await bulk('sil'); }, 'dugme tehlike'));
    all.onchange = () => { boxes.forEach((b) => { b.checked = all.checked; all.checked ? sec.add(b.value) : sec.delete(b.value); }); sync(); };
    const sort = f.get('sirala') || (t.zaman || ''), asc = f.get('yon') === 'artan', filtered = [...f.keys()].some((k) => !['sayfa', 'sirala', 'yon'].includes(k));
    return [h('div', { class: 'ust' }, h('h1', {}, t.baslik, h('small', { class: 'soluk' }, ` ${nf.format(d.toplam)}`)), h('div', { class: 'sira' }, btn('Excel indir', () => download(`tablo/${name}/csv?${f}`, `${name}.csv`)), t.eklenir && link(`#/yeni/${name}`, 'dugme ana', 'Yeni ekle'))),
      h('form', { class: 'suzgec', onsubmit: (e) => { e.preventDefault(); set({ q: s.value.trim() }); } }, s,
        cs.filter((c) => d.secenekler[c.ad]).map((c) => { const e = h('select', { 'aria-label': c.baslik, onchange: () => set({ [`f_${c.ad}`]: e.value }) }, h('option', { value: '' }, `${c.baslik}: tümü`), d.secenekler[c.ad].map((v) => h('option', { value: v }, c.tur === 'evet' ? (/^(1|true)$/.test(v) ? 'Evet' : 'Hayır') : S.degerler[v] || v))); e.value = f.get(`f_${c.ad}`) || ''; return e; }),
        t.zaman && [day('bas', 'Başlangıç tarihi'), day('son', 'Bitiş tarihi')], filtered && link(`#/t/${name}`, 'bag', 'Temizle')),
      !t.salt && bar,
      d.rows.length ? h('div', { class: 'kutu kaydir dar' }, h('table', {}, h('thead', {}, h('tr', {}, !t.salt && h('th', { class: 'kutucuk' }, all), cs.map((c) => h('th', { 'aria-sort': sort === c.ad ? (asc ? 'ascending' : 'descending') : null }, h('button', { type: 'button', onclick: () => set({ sirala: c.ad, yon: sort === c.ad && !asc ? 'artan' : '' }) }, c.baslik, sort === c.ad ? (asc ? ' ↑' : ' ↓') : ''))), key && h('th', {}, h('span', { class: 'gizli' }, 'İşlem')))),
        h('tbody', {}, d.rows.map((r) => { const b = h('input', { type: 'checkbox', value: String(r[key]), 'aria-label': 'Seç', onchange: () => { b.checked ? sec.add(b.value) : sec.delete(b.value); sync(); } }); boxes.push(b); return h('tr', {}, !t.salt && h('td', { class: 'kutucuk' }, b), cs.map((c) => h('td', { class: ['zaman', 'tarih'].includes(c.tur) ? 'tek' : null }, h('div', { class: 'kes' }, c.ad === t.etiket ? link(`#/k/${name}/${encodeURIComponent(r[key])}`, 'bag', String(r[c.ad] || '(adsız)')) : show(c, r[c.ad], t, d.etiketler)))), key && h('td', {}, link(`#/k/${name}/${encodeURIComponent(r[key])}`, 'bag', 'Aç'))); })))) : h('div', { class: 'kutu bos' }, h('p', {}, filtered ? 'Bu süzgece uyan kayıt yok.' : 'Henüz kayıt yok.')),
      d.sayfalar > 1 && h('div', { class: 'sira orta' }, btn('Önceki', () => set({ sayfa: String(d.sayfa - 1) }), 'dugme', { disabled: d.sayfa <= 1 }), h('span', {}, `${d.sayfa} / ${d.sayfalar}`), btn('Sonraki', () => set({ sayfa: String(d.sayfa + 1) }), 'dugme', { disabled: d.sayfa >= d.sayfalar }))];
  }

  // ---- Kayit formu
  function field(c, v) {
    const id = `a-${c.ad}`; let i;
    if (c.tur === 'evet') i = h('input', { type: 'checkbox', id, checked: Number(v) === 1 || v === true });
    else if (c.tur === 'json' || (c.tur === 'metin' && (/note|message|desc|text|content|body|bio|address|aciklama|mesaj/.test(c.ad) || String(v || '').length > 80))) i = h('textarea', { id, rows: '4', value: v && typeof v === 'object' ? JSON.stringify(v, null, 2) : v ?? '' });
    else i = h('input', { id, type: c.tur === 'tarih' ? 'date' : c.ad === 'email' ? 'email' : 'text', inputmode: ['tam', 'sayi', 'kurus'].includes(c.tur) ? 'decimal' : null, value: c.tur === 'tarih' && v ? String(v).slice(0, 10) : v ?? '', required: c.zorunlu && !['tam', 'sayi', 'kurus'].includes(c.tur) });
    const was = c.tur === 'evet' ? i.checked : i.value;
    return { c, el: h('div', { class: `alan${c.tur === 'evet' ? ' yan' : ''}` }, h('label', { for: id }, `${c.baslik}${c.zorunlu && c.tur !== 'evet' ? ' *' : ''}`), i, c.tur === 'kurus' && h('small', { class: 'soluk' }, 'Kuruş olarak yazın: 100 = 1 TL'), c.bag && h('small', { class: 'soluk' }, `${T(c.bag)?.baslik || c.bag} listesindeki kaydın numarası`)), get: () => (c.tur === 'evet' ? i.checked : i.value), dirty: () => (c.tur === 'evet' ? i.checked : i.value) !== was };
  }
  async function create(name) {
    const t = T(name); if (!t?.eklenir) throw new Error('Bu tabloya elle kayıt eklenemez');
    const fs = t.sutunlar.filter((c) => !c.pk && !['created_at', 'updated_at'].includes(c.ad)).map((c) => field(c)), p = t.sifreli && h('input', { type: 'text', id: 'a-sifre', minlength: '8', required: true, autocomplete: 'off' });
    return [link(`#/t/${name}`, 'bag', `← ${t.baslik}`), h('h1', {}, 'Yeni kayıt'), h('form', { class: 'kutu form', onsubmit: run(async () => {
      const o = Object.fromEntries(fs.filter((f) => f.dirty() || f.c.zorunlu).map((f) => [f.c.ad, f.get()])); if (p) o.sifre = p.value;
      const r = await call(`tablo/${name}`, { method: 'POST', body: o }); toast('Kayıt eklendi'); go(`#/k/${name}/${encodeURIComponent(r.id)}`);
    }) }, fs.map((f) => f.el), p && h('div', { class: 'alan' }, h('label', { for: 'a-sifre' }, 'Şifre *'), p, h('small', { class: 'soluk' }, 'En az 8 karakter')), h('button', { class: 'dugme ana' }, 'Kaydet'))];
  }
  async function record(name, id) {
    const t = T(name); if (!t) throw new Error('Tablo bulunamadı');
    const path = `tablo/${name}/${encodeURIComponent(id)}`, d = await call(path), title = String((t.etiket && d.row[t.etiket]) || `${t.baslik} kaydı`);
    const fixed = (c) => t.salt || c.pk || ['created_at', 'updated_at'].includes(c.ad), fs = t.sutunlar.filter((c) => !fixed(c)).map((c) => field(c, d.row[c.ad])), linked = d.bagli.filter((x) => x.n);
    const user = (is, body, msg) => call(`kullanici/${encodeURIComponent(id)}/${is}`, { method: 'POST', body: body || {} }).then(() => { toast(msg); route(); });
    const del = async () => {
      const c = h('input', { type: 'checkbox', id: 'bagli' });
      if (!await ask('Kayıt silinsin mi?', `“${title}” kalıcı olarak silinir, geri alınamaz.`, 'Sil', linked.length ? h('div', { class: 'alan yan' }, h('label', { for: 'bagli' }, `Bağlı kayıtları da sil (${linked.map((x) => `${x.baslik}: ${x.n}`).join(', ')})`), c) : null)) return;
      await call(`${path}${c.checked ? '?bagli=1' : ''}`, { method: 'DELETE' }); toast('Kayıt silindi'); go(`#/t/${name}`);
    };
    const pw = h('input', { type: 'text', id: 'yeni-sifre', minlength: '8', required: true, autocomplete: 'off' });
    return [link(`#/t/${name}`, 'bag', `← ${t.baslik}`), h('div', { class: 'ust' }, h('h1', {}, title, d.engelli && h('span', { class: 'rozet kotu' }, 'Hesap kapalı')), h('div', { class: 'sira' }, t.islemler.map((x, i) => btn(x, async () => { await call(`tablo/${name}/toplu`, { method: 'POST', body: { ids: [id], islem: i } }); toast('Uygulandı'); route(); })), !t.salt && btn('Sil', del, 'dugme tehlike'))),
      h('div', { class: 'ikili' }, h('section', { class: 'kutu' }, h('h2', {}, 'Bilgiler'), h('dl', {}, t.sutunlar.map((c) => [h('dt', {}, c.baslik), h('dd', {}, show(c, d.row[c.ad], t, d.etiketler))]))),
        h('div', { class: 'dikey' }, d.bagli.length > 0 && h('section', { class: 'kutu' }, h('h2', {}, 'Bağlı kayıtlar'), h('ul', { class: 'liste' }, d.bagli.map((x) => h('li', {}, link(`#/t/${x.tablo}?f_${x.sutun}=${encodeURIComponent(id)}`, 'bag', x.baslik), h('b', {}, nf.format(x.n)))))),
          t.kullanici && h('section', { class: 'kutu' }, h('h2', {}, 'Hesap'), h('div', { class: 'sira' }, d.engelli ? btn('Hesabı aç', () => user('ac', null, 'Hesap açıldı')) : btn('Hesabı kapat', async () => { if (await ask('Hesap kapatılsın mı?', 'Kişi çıkışa zorlanır ve yeniden giremez. Bilgileri silinmez.', 'Kapat')) await user('kapat', null, 'Hesap kapatıldı'); }), btn('Bütün cihazlardan çıkar', () => user('cikar', null, 'Oturumlar kapatıldı'))),
            t.sifreli && h('form', { class: 'satir', onsubmit: run(async () => { await user('sifre', { sifre: pw.value }, 'Şifre değiştirildi'); }) }, h('label', { for: 'yeni-sifre' }, 'Yeni şifre ver'), pw, h('button', { class: 'dugme' }, 'Değiştir'))))),
      !t.salt && h('form', { class: 'kutu form', onsubmit: run(async () => { const o = Object.fromEntries(fs.filter((f) => f.dirty()).map((f) => [f.c.ad, f.get()])); if (!Object.keys(o).length) return toast('Değişiklik yok'); await call(path, { method: 'PATCH', body: o }); toast('Kaydedildi'); route(); }) }, h('h2', {}, 'Düzenle'), fs.map((f) => f.el), h('button', { class: 'dugme ana' }, 'Kaydet'))];
  }
  async function sistem() {
    const d = await call('sistem'), mb = (n) => `${nf.format(Math.round(n / 1048576))} MB`, up = d.acik > 86400 ? `${Math.floor(d.acik / 86400)} gün` : d.acik > 3600 ? `${Math.floor(d.acik / 3600)} saat` : `${Math.max(1, Math.floor(d.acik / 60))} dakika`;
    return [h('h1', {}, 'Sistem ve yedek'), h('section', { class: 'kutu' }, h('h2', {}, 'Durum'), h('dl', {}, [['Veritabanı', d.db === 'postgres' ? 'PostgreSQL' : 'SQLite'], ['Veritabanı boyutu', mb(d.boyut)], ['Bellek', mb(d.bellek)], ['Açık kalma süresi', up], ['Son 24 saatte hatalı yönetici girişi', nf.format(d.hatali)]].map(([a, b]) => [h('dt', {}, a), h('dd', {}, b)]))),
      h('section', { class: 'kutu' }, h('h2', {}, 'Güvenlik'), h('p', {}, d.guvenlik.toplam ? `Site son açıldığından beri ${nf.format(d.guvenlik.toplam)} şüpheli istek engellendi.` : 'Site son açıldığından beri şüpheli istek görülmedi.'), d.guvenlik.son.length > 0 && h('div', { class: 'kaydir kisa' }, h('table', {}, h('thead', {}, h('tr', {}, ['Zaman', 'Neden', 'Kaynak', 'Adres'].map((x) => h('th', {}, x)))), h('tbody', {}, d.guvenlik.son.map((x) => h('tr', {}, h('td', { class: 'tek' }, dt(x.zaman)), h('td', {}, x.neden), h('td', {}, x.ip), h('td', {}, h('div', { class: 'kes' }, x.yol)))))))),
      h('section', { class: 'kutu' }, h('h2', {}, 'Yedek'), h('p', {}, 'Bütün kayıtları tek dosyada indirir. Şifreler ve gizli anahtarlar dosyaya yazılmaz.'), btn('Bütün verileri indir', () => download('yedek', 'yedek.json')))];
  }

  call('durum').then((d) => { site = d.site; return token() ? start() : login(d.hazir ? '' : 'Bu sitede yönetim anahtarı (ADMIN_KEY) henüz tanımlı değil.'); }).catch((e) => { if (!e.quiet) login(e.message); });
})();
