import fs from 'node:fs';
import path from 'node:path';
import { fechaLocal } from '../utils/fechas.js';

const RETENCION = 30;
const HORA = 60 * 60 * 1000;

const prefijo = (config) => `${path.basename(config.rutaDb, '.db')}-`;

export function listarBackups(dir, config) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.startsWith(prefijo(config)) && /-\d{4}-\d{2}-\d{2}_\d{9}\.db$/.test(f))
    .sort()
    .reverse();
}

async function copiarEn(db, dir, nombre, config) {
  fs.mkdirSync(dir, { recursive: true });
  const destino = path.join(dir, nombre);
  // Se escribe con nombre temporal: un backup cortado nunca parece válido.
  await db.backup(`${destino}.tmp`);
  fs.renameSync(`${destino}.tmp`, destino);
  for (const viejo of listarBackups(dir, config).slice(RETENCION)) fs.rmSync(path.join(dir, viejo));
}

/** Copia consistente con db.backup(). Nunca copiar el .db a mano: con WAL queda incompleto. */
export async function hacerBackup(db, config) {
  const d = new Date();
  const hora = [d.getHours(), d.getMinutes(), d.getSeconds()].map((n) => String(n).padStart(2, '0')).join('');
  const nombre = `${prefijo(config)}${fechaLocal(d)}_${hora}${String(d.getMilliseconds()).padStart(3, '0')}.db`;
  await copiarEn(db, config.dirBackups, nombre, config);

  let aviso = null;
  if (config.dirBackupsExtra) {
    try {
      await copiarEn(db, config.dirBackupsExtra, nombre, config);
    } catch (e) {
      // El pendrive puede no estar conectado: la copia principal ya quedó hecha.
      aviso = `No se pudo copiar en ${config.dirBackupsExtra}: ${e.message}`;
      console.warn(aviso);
    }
  }
  return { archivo: nombre, aviso };
}

/** Para usos automáticos: si falla, avisa en consola y no interrumpe nada. */
export function backupSilencioso(db, config) {
  return hacerBackup(db, config).catch((e) => console.error('Falló el backup automático:', e.message));
}

export function programarBackupDiario(db, config) {
  const revisar = () => {
    const hoy = `${prefijo(config)}${fechaLocal()}`;
    if (!listarBackups(config.dirBackups, config).some((f) => f.startsWith(hoy))) backupSilencioso(db, config);
  };
  revisar();
  return setInterval(revisar, HORA).unref();
}
