// Veritabanini tanir ve guvenli sorgu kurar. Tablo/sutun adlari yalnizca semadan gelen adlarla eslesirse kullanilir.
import { randomUUID } from 'node:crypto';
import ayar from './ayar.js';

const SECRET = /pass|token|hash|secret|salt|totp|sifre|api_?key|private/i;
const LABELS = ['name', 'full_name', 'title', 'ad', 'baslik', 'email', 'slug', 'code'];
export const PAGE = 25;
export const fail = (message, status = 400) => Object.assign(new Error(message), { status, show: true });
const q = (n) => `"${n}"`;
const human = (s) => { const t = s.replace(/_/g, ' '); return t[0].toLocaleUpperCase('tr') + t.slice(1); };

export function veri({ query, kind, hashPass }) {
  const pg = kind === 'postgres';
  const num = async (sql, p) => Number(Object.values((await query(sql, p))[0] || { n: 0 })[0] || 0);

  const typeOf = (name, type) => (/bool/i.test(type) || (/int/i.test(type) && /^(is_|has_|done$|active$|enabled$|blocked$|featured$|read$)/.test(name)) ? 'evet'
    : /timestamp|datetime/i.test(type) || /_at$/.test(name) ? 'zaman' : /^date$/i.test(type) ? 'tarih'
    : /_(kurus|cents)$/.test(name) ? 'kurus' : /int|serial/i.test(type) ? 'tam' : /numeric|decimal|real|double|float/i.test(type) ? 'sayi' : /json/i.test(type) ? 'json' : 'metin');

  const rank = (t) => (t.kullanici ? 0 : t.ad === 'sessions' ? 2 : 1);
  async function schema() {
    const raw = pg
      ? await query(`SELECT c.table_name t, c.column_name n, c.data_type ty, c.is_nullable nu, c.column_default d, c.is_identity ident,
          EXISTS (SELECT 1 FROM information_schema.table_constraints tc JOIN information_schema.key_column_usage k ON k.constraint_name = tc.constraint_name AND k.table_schema = tc.table_schema AND k.table_name = tc.table_name
            WHERE tc.constraint_type = 'PRIMARY KEY' AND tc.table_schema = c.table_schema AND tc.table_name = c.table_name AND k.column_name = c.column_name) pk
          FROM information_schema.columns c JOIN information_schema.tables b ON b.table_schema = c.table_schema AND b.table_name = c.table_name AND b.table_type = 'BASE TABLE'
          WHERE c.table_schema = current_schema() ORDER BY c.table_name, c.ordinal_position`)
      : await query(`SELECT m.name t, i.name n, i.type ty, CASE WHEN i."notnull" = 1 THEN 'NO' ELSE 'YES' END nu, i.dflt_value d, i.pk pk
          FROM sqlite_master m, pragma_table_info(m.name) i WHERE m.type = 'table' AND m.name NOT LIKE 'sqlite_%' ORDER BY m.name, i.cid`);
    const out = {};
    for (const r of raw) {
      if (ayar.gizli.includes(r.t) || r.t === 'yonetim_engel' || /["\0]/.test(r.t + r.n)) continue;
      const t = (out[r.t] ||= { ad: r.t, baslik: r.t === 'yonetim_kayit' ? 'İşlem geçmişi' : ayar.tablolar[r.t] || human(r.t), sutunlar: [], hidden: [] });
      const auto = !!r.d || r.ident === 'YES' || (!pg && !!r.pk && /^integer$/i.test(r.ty));
      const c = { ad: r.n, baslik: ayar.sutunlar[r.n] || human(r.n), tur: typeOf(r.n, r.ty), zorunlu: r.nu === 'NO' && !auto, auto, pk: !!r.pk };
      (SECRET.test(r.n) ? t.hidden : t.sutunlar).push(c);
    }
    for (const t of Object.values(out)) {
      const pks = [...t.sutunlar, ...t.hidden].filter((c) => c.pk);
      t.anahtar = pks.length === 1 && t.sutunlar.includes(pks[0]) ? pks[0].ad : null; // gizli ya da cok sutunlu anahtarda tek kayit islemi yok
      t.etiket = LABELS.find((l) => t.sutunlar.some((c) => c.ad === l)) || null;
      t.zaman = t.sutunlar.find((c) => c.ad === 'created_at')?.ad || null;
      t.salt = !t.anahtar || t.ad === 'yonetim_kayit' || ayar.saltOkunur.includes(t.ad);
      t.kullanici = t.ad === ayar.kullaniciTablosu;
      t.sifreli = t.kullanici && !!hashPass && t.hidden.length === 1;
      t.eklenir = !t.salt && (t.sifreli || !t.hidden.some((c) => c.zorunlu));
      t.islemler = (ayar.islemler[t.ad] || []).map((x) => x.ad);
    }
    for (const t of Object.values(out)) for (const c of t.sutunlar) {
      if (out[ayar.baglar?.[c.ad]]?.anahtar) { c.bag = ayar.baglar[c.ad]; continue; }
      const b = /^(.+)_id$/.exec(c.ad)?.[1]; if (!b) continue;
      const hit = [b, `${b}s`, `${b}es`, b.replace(/y$/, 'ies'), `${b}lar`, `${b}ler`].find((n) => out[n]?.anahtar);
      if (hit) c.bag = hit;
    }
    return Object.fromEntries(Object.entries(out).sort(([, a], [, b]) => rank(a) - rank(b) || a.baslik.localeCompare(b.baslik, 'tr')));
  }
  async function table(name) { const s = await schema(), t = Object.hasOwn(s, name) && s[name]; if (!t) throw fail('Tablo bulunamadı', 404); return { s, t }; }
  const cols = (t) => t.sutunlar.map((c) => q(c.ad)).join(', ');
  const text = (c) => `CAST(${q(c)} AS TEXT)`;

  function where(t, f) {
    const p = [], w = [], add = (v) => `$${p.push(v)}`;
    if (f.q) { const v = add(`%${String(f.q).slice(0, 100).toLowerCase().replace(/[\\%_]/g, '\\$&')}%`); w.push(`(${t.sutunlar.map((c) => `lower(${text(c.ad)}) LIKE ${v} ESCAPE '\\'`).join(' OR ')})`); }
    for (const c of t.sutunlar) if (typeof f[`f_${c.ad}`] === 'string' && f[`f_${c.ad}`] !== '') w.push(`${text(c.ad)} = ${add(f[`f_${c.ad}`])}`);
    if (t.zaman && /^\d{4}-\d\d-\d\d$/.test(f.bas || '')) w.push(`substr(${text(t.zaman)}, 1, 10) >= ${add(f.bas)}`);
    if (t.zaman && /^\d{4}-\d\d-\d\d$/.test(f.son || '')) w.push(`substr(${text(t.zaman)}, 1, 10) <= ${add(f.son)}`);
    return { sql: w.length ? ` WHERE ${w.join(' AND ')}` : '', p };
  }
  const order = (t, f) => {
    const c = t.sutunlar.find((x) => x.ad === f.sirala)?.ad || t.zaman || t.anahtar || t.sutunlar[0].ad;
    return ` ORDER BY ${q(c)} ${f.yon === 'artan' ? 'ASC' : 'DESC'}${t.anahtar && t.anahtar !== c ? `, ${q(t.anahtar)}` : ''}`;
  };
  // *_id sutunlarinda numara yerine bagli kaydin adi gorunsun
  async function labels(s, t, rows) {
    const out = {};
    for (const c of t.sutunlar.filter((x) => x.bag && s[x.bag].etiket)) {
      const ids = [...new Set(rows.map((r) => r[c.ad]).filter((v) => v !== null && v !== undefined).map(String))]; if (!ids.length) continue;
      const b = s[c.bag], found = await query(`SELECT ${text(b.anahtar)} k, ${q(b.etiket)} v FROM ${q(b.ad)} WHERE ${text(b.anahtar)} IN (${ids.map((_, i) => `$${i + 1}`).join(',')})`, ids);
      out[c.ad] = Object.fromEntries(found.map((r) => [r.k, r.v]));
    }
    return out;
  }
  async function options(t) {
    const out = {};
    for (const c of t.sutunlar) {
      if (c.tur !== 'evet' && !/^(status|role|type|category|plan|state|method|city|service|kind|level|currency|islem|tablo|durum|tur)$/.test(c.ad)) continue;
      const v = await query(`SELECT DISTINCT ${text(c.ad)} v FROM ${q(t.ad)} WHERE ${q(c.ad)} IS NOT NULL LIMIT 21`);
      if (v.length && v.length < 21) out[c.ad] = v.map((x) => x.v).sort();
    }
    return out;
  }
  async function list(name, f) {
    const { s, t } = await table(name), w = where(t, f), n = await num(`SELECT count(*) FROM ${q(name)}${w.sql}`, w.p);
    const pages = Math.max(1, Math.ceil(n / PAGE)), page = Math.min(pages, Math.max(1, parseInt(f.sayfa, 10) || 1));
    const rows = await query(`SELECT ${cols(t)} FROM ${q(name)}${w.sql}${order(t, f)} LIMIT ${PAGE} OFFSET ${(page - 1) * PAGE}`, w.p);
    return { rows, toplam: n, sayfa: page, sayfalar: pages, etiketler: await labels(s, t, rows), secenekler: await options(t) };
  }
  async function csv(name, f) {
    const { t } = await table(name), w = where(t, f), rows = await query(`SELECT ${cols(t)} FROM ${q(name)}${w.sql}${order(t, f)} LIMIT 50000`, w.p);
    const cell = (v) => { let x = v === null || v === undefined ? '' : v instanceof Date ? v.toISOString() : typeof v === 'object' ? JSON.stringify(v) : String(v); if (typeof v === 'string' && /^[=+\-@\t\r]/.test(x)) x = `'${x}`; return `"${x.replace(/"/g, '""')}"`; };
    return `\ufeff${[t.sutunlar.map((c) => cell(c.baslik)), ...rows.map((r) => t.sutunlar.map((c) => cell(r[c.ad])))].map((r) => r.join(';')).join('\r\n')}`;
  }
  const children = (s, name) => Object.values(s).flatMap((x) => x.sutunlar.filter((c) => c.bag === name).map((c) => ({ x, c })));
  async function get(name, id) {
    const { s, t } = await table(name); if (!t.anahtar) throw fail('Bu tabloda tek kayıt açılamaz');
    const [row] = await query(`SELECT ${cols(t)} FROM ${q(name)} WHERE ${text(t.anahtar)} = $1`, [id]); if (!row) throw fail('Kayıt bulunamadı', 404);
    const bagli = [];
    for (const { x, c } of children(s, name)) bagli.push({ tablo: x.ad, baslik: x.baslik, sutun: c.ad, n: await num(`SELECT count(*) FROM ${q(x.ad)} WHERE ${text(c.ad)} = $1`, [id]) });
    return { row, bagli, etiketler: await labels(s, t, [row]), engelli: t.kullanici ? (await query('SELECT 1 x FROM yonetim_engel WHERE user_id = $1', [id])).length > 0 : undefined };
  }

  function value(c, v) {
    if (v === '' || v === null || v === undefined) { if (c.zorunlu && c.tur !== 'metin') throw fail(`${c.baslik} boş olamaz`); return c.tur === 'metin' && c.zorunlu ? '' : null; }
    if (c.tur === 'evet') return pg ? (v === true || v === 'true' || v === '1' || v === 1 ? '1' : '0') : v === true || v === 'true' || v === '1' || v === 1 ? 1 : 0;
    if (['tam', 'kurus', 'sayi'].includes(c.tur)) { const n = Number(String(v).replace(',', '.')); if (!Number.isFinite(n) || (c.tur !== 'sayi' && !Number.isSafeInteger(n))) throw fail(`${c.baslik} için geçerli bir sayı yazın`); return n; }
    if (c.tur === 'json') { const x = typeof v === 'string' ? v : JSON.stringify(v); try { JSON.parse(x); } catch { throw fail(`${c.baslik} geçerli JSON değil`); } return x; }
    if (c.tur === 'zaman' && Number.isNaN(Date.parse(v))) throw fail(`${c.baslik} için geçerli bir tarih yazın`);
    return String(v).slice(0, 20000);
  }
  const collect = (t, body) => t.sutunlar.filter((c) => Object.hasOwn(body || {}, c.ad) && !c.pk).map((c) => [c.ad, value(c, body[c.ad])]);
  const guard = async (sql, p) => {
    try { return await query(sql, p); } catch (e) {
      const m = `${e.code || ''} ${e.message}`;
      if (/23505|UNIQUE/i.test(m)) throw fail('Bu değer başka bir kayıtta var; aynısı eklenemez.', 409);
      if (/23502|NOT NULL/i.test(m)) throw fail('Zorunlu bir alan boş bırakıldı.');
      if (/23503|FOREIGN KEY/i.test(m)) throw fail('Bağlı kayıtlar yüzünden yapılamadı.', 409);
      if (/^(22|23514)|CHECK constraint/i.test(m)) throw fail('Bu alana bu değer yazılamaz.');
      throw e;
    }
  };
  function password(v) { const s = String(v || ''); if (s.length < 8 || s.length > 200) throw fail('Şifre en az 8 karakter olmalı'); return hashPass(s); }
  async function create(name, body) {
    const { t } = await table(name); if (!t.eklenir) throw fail('Bu tabloya elle kayıt eklenemez');
    const set = collect(t, body), has = (n) => set.some(([k]) => k === n), pk = t.sutunlar.find((c) => c.pk);
    let id = null;
    if (!pk.auto) { id = pk.tur === 'metin' ? randomUUID() : null; if (id === null) id = 1 + await num(`SELECT max(${q(pk.ad)}) FROM ${q(name)}`); set.push([pk.ad, id]); }
    if (t.zaman) { const i = set.findIndex(([k]) => k === t.zaman); if (i >= 0 && !set[i][1]) set.splice(i, 1); if (!has(t.zaman)) set.push([t.zaman, new Date().toISOString()]); }
    if (t.kullanici) { const e = set.find(([k]) => k === 'email'); if (e) { e[1] = String(e[1] || '').trim().toLowerCase(); if (!/^\S+@\S+\.\S+$/.test(e[1])) throw fail('Geçerli bir e-posta yazın'); } }
    if (t.sifreli) set.push([t.hidden[0].ad, await password(body.sifre)]);
    for (const c of t.sutunlar) if (c.zorunlu && !c.pk && (!has(c.ad) || (set.find(([k]) => k === c.ad)[1] ?? '') === '')) throw fail(`${c.baslik} boş olamaz`);
    const r = await guard(`INSERT INTO ${q(name)} (${set.map(([k]) => q(k)).join(', ')}) VALUES (${set.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING ${q(pk.ad)} AS id`, set.map(([, v]) => v));
    return r[0].id;
  }
  async function update(name, id, body) {
    const { t } = await table(name); if (t.salt) throw fail('Bu tablo yalnızca izlenebilir');
    const set = collect(t, body); if (!set.length) throw fail('Değişiklik yok');
    if (t.sutunlar.some((c) => c.ad === 'updated_at') && !set.some(([k]) => k === 'updated_at')) set.push(['updated_at', new Date().toISOString()]);
    const r = await guard(`UPDATE ${q(name)} SET ${set.map(([k], i) => `${q(k)} = $${i + 1}`).join(', ')} WHERE ${text(t.anahtar)} = $${set.length + 1} RETURNING ${q(t.anahtar)}`, [...set.map(([, v]) => v), String(id)]);
    if (!r.length) throw fail('Kayıt bulunamadı', 404);
    return set.map(([k]) => k);
  }
  // Kullanici silinirken oturumlari her durumda kapanir; diger bagli kayitlar yalnizca istenirse silinir.
  async function remove(name, id, all) {
    const { s, t } = await table(name); if (t.salt) throw fail('Bu tablo yalnızca izlenebilir');
    for (const { x, c } of children(s, name)) if (x.ad !== 'yonetim_kayit' && (all || (t.kullanici && x.ad === 'sessions'))) await guard(`DELETE FROM ${q(x.ad)} WHERE ${text(c.ad)} = $1`, [String(id)]);
    const r = await guard(`DELETE FROM ${q(name)} WHERE ${text(t.anahtar)} = $1 RETURNING ${q(t.anahtar)}`, [String(id)]);
    if (t.kullanici) await query('DELETE FROM yonetim_engel WHERE user_id = $1', [String(id)]);
    return r.length;
  }
  async function action(name, ids, i) {
    const act = ayar.islemler[name]?.[i]; if (!act) throw fail('İşlem bulunamadı', 404);
    for (const id of ids) await update(name, id, act.degerler);
    return act.ad;
  }

  async function summary(days) {
    const s = await schema(), day = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10), from = day(days - 1), prev = day(days * 2 - 1), out = [];
    for (const t of Object.values(s)) {
      if (t.ad === 'yonetim_kayit') continue;
      const r = { tablo: t.ad, baslik: t.baslik, toplam: await num(`SELECT count(*) FROM ${q(t.ad)}`) };
      if (t.zaman) {
        const d = `substr(${text(t.zaman)}, 1, 10)`, rows = await query(`SELECT ${d} g, count(*) n FROM ${q(t.ad)} WHERE ${d} >= $1 GROUP BY 1`, [prev]), m = new Map(rows.map((x) => [x.g, Number(x.n)]));
        r.seri = Array.from({ length: days }, (_, i) => { const g = day(days - 1 - i); return { g, n: m.get(g) || 0 }; });
        r.yeni = r.seri.reduce((a, x) => a + x.n, 0); r.once = rows.reduce((a, x) => a + (x.g < from ? Number(x.n) : 0), 0);
      }
      out.push(r);
    }
    const kartlar = [];
    for (const k of ayar.kartlar) kartlar.push({ ad: k.ad, birim: k.birim, n: await num(k.sql).catch((e) => { console.error('yonetim kart', k.ad, e.message); return null; }) });
    return { tablolar: out, kartlar, son: await query('SELECT * FROM yonetim_kayit ORDER BY created_at DESC LIMIT 8') };
  }
  async function reports() {
    const out = [];
    for (const r of ayar.raporlar) out.push(await query(r.sql).then((rows) => ({ ad: r.ad, rows: rows.slice(0, 500) }), (e) => { console.error('yonetim rapor', r.ad, e.message); return { ad: r.ad, rows: [], hata: true }; }));
    return out;
  }
  async function search(text) {
    const s = await schema(), out = [];
    for (const t of Object.values(s)) {
      if (!t.anahtar || t.ad === 'yonetim_kayit' || t.ad === 'sessions') continue;
      const w = where(t, { q: text }), rows = await query(`SELECT ${cols(t)} FROM ${q(t.ad)}${w.sql}${order(t, {})} LIMIT 5`, w.p);
      if (rows.length) out.push({ tablo: t.ad, baslik: t.baslik, rows: rows.map((r) => ({ id: r[t.anahtar], ad: String((t.etiket && r[t.etiket]) || r[t.anahtar]), ek: r.email && t.etiket !== 'email' ? r.email : '' })) });
    }
    return out;
  }
  async function backup() {
    const s = await schema(), out = {};
    for (const t of Object.values(s)) if (t.ad !== 'sessions') out[t.ad] = await query(`SELECT ${cols(t)} FROM ${q(t.ad)}`);
    return out;
  }
  const size = async () => (pg ? num('SELECT pg_database_size(current_database())') : num('SELECT page_count * page_size FROM pragma_page_count(), pragma_page_size()'));
  return { schema, table, list, csv, get, create, update, remove, action, summary, reports, search, backup, size, password, num };
}
