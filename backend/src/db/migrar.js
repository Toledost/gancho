import fs from 'node:fs';
import path from 'node:path';
import { hacerBackup } from '../servicios/backup.js';

const DIR = path.join(import.meta.dirname, 'migraciones');

export function versionDb(db) {
  return db.prepare('SELECT COALESCE(MAX(version), 0) FROM schema_version').pluck().get();
}

/** Aplica en orden los archivos NNN_nombre.sql pendientes, cada uno en su transacción. */
export async function migrar(db, config) {
  db.exec(`CREATE TABLE IF NOT EXISTS schema_version (
    version INTEGER PRIMARY KEY,
    aplicada_en TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  ) STRICT`);

  const actual = versionDb(db);
  const pendientes = fs
    .readdirSync(DIR)
    .filter((f) => /^\d{3}_.*\.sql$/.test(f))
    .sort()
    .map((archivo) => ({ archivo, version: Number(archivo.slice(0, 3)) }))
    .filter((m) => m.version > actual);

  // Antes de tocar una base con datos, guardar una copia.
  if (pendientes.length && actual > 0) await hacerBackup(db, config);

  for (const { archivo, version } of pendientes) {
    const sql = fs.readFileSync(path.join(DIR, archivo), 'utf8');
    db.transaction(() => {
      db.exec(sql);
      db.prepare('INSERT INTO schema_version (version) VALUES (?)').run(version);
    })();
  }
}
