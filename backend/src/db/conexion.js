import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { migrar } from './migrar.js';
import { seedBase } from './seed.js';
import { seedDemo } from './seedDemo.js';

export async function iniciarDb(config) {
  fs.mkdirSync(path.dirname(config.rutaDb), { recursive: true });
  const db = new Database(config.rutaDb);
  db.pragma('journal_mode = WAL');
  db.pragma('synchronous = FULL'); // un corte de luz no debe perder ventas confirmadas
  db.pragma('foreign_keys = ON');

  await migrar(db, config);
  seedBase(db, config);
  if (config.demo) seedDemo(db);
  return db;
}
