// DATABASE_URL postgres ise PostgreSQL, degilse yerel SQLite (Node dahili). Sorgularda $1, $2 kullanin.
import { mkdirSync } from 'node:fs';

let run;
export let kind;
if (/^postgres/.test(process.env.DATABASE_URL || '')) {
  const { default: pg } = await import('pg');
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 5, statement_timeout: 15000 });
  pool.on('error', (e) => console.error('pg pool', e.message));
  kind = 'postgres';
  run = async (sql, params) => (await pool.query({ text: sql, values: params, queryMode: 'extended' })).rows; // extended: tek cagrida ikinci bir SQL komutu calisamaz;
} else {
  const { DatabaseSync } = await import('node:sqlite');
  mkdirSync('data', { recursive: true });
  const db = new DatabaseSync('data/app.db');
  kind = 'sqlite';
  run = async (sql, params) => db.prepare(sql.replace(/\$(\d+)/g, '?$1')).all(...params);
}
export const query = (sql, params = []) => run(sql, params);
