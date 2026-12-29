import fs from 'node:fs';
import path from 'node:path';
import { parseEnv } from 'node:util';

export const RAIZ = path.resolve(import.meta.dirname, '../..');
export const VERSION = JSON.parse(fs.readFileSync(path.join(RAIZ, 'package.json'), 'utf8')).version;
export const PASSWORD_POR_DEFECTO = 'cambiar-esto';

const RUTA_ENV = path.join(RAIZ, '.env');

/**
 * Entorno para lanzar otro Gancho: sin lo que este proceso ya leyó del .env.
 * Si lo heredara, taparía los cambios que se hicieron en el archivo.
 */
export function entornoLimpio() {
  const env = { ...process.env };
  if (fs.existsSync(RUTA_ENV)) for (const k of Object.keys(parseEnv(fs.readFileSync(RUTA_ENV, 'utf8')))) delete env[k];
  return env;
}

export function cargarConfig() {
  if (fs.existsSync(RUTA_ENV)) process.loadEnvFile(RUTA_ENV);

  const env = process.env;
  const demo = env.DEMO === 'true';
  const dirDatos = path.join(RAIZ, 'data');

  return {
    host: env.HOST || '0.0.0.0',
    puerto: Number(env.PORT) || 3000,
    demo,
    rutaEnv: RUTA_ENV,
    rutaDb: path.join(dirDatos, demo ? 'demo.db' : 'carniceria.db'),
    dirBackups: path.join(dirDatos, 'backups'),
    dirBackupsExtra: env.BACKUP_DIR_EXTRA?.trim() || null,
    dirFrontend: path.join(RAIZ, 'frontend', 'dist'),
    // Lo que está en main es lo publicado: ver servicios/actualizacion.js.
    urlVersion: 'https://raw.githubusercontent.com/Toledost/gancho/main/package.json',
    urlZip: 'https://github.com/Toledost/gancho/archive/refs/heads/main.zip',
    desarrollo: fs.existsSync(path.join(RAIZ, '.git')),
    // Solo se usan al crear la base; después se cambian desde la app.
    nombreNegocio: env.NOMBRE_NEGOCIO?.trim() || null,
    nombreDueno: env.NOMBRE_DUENO?.trim() || null,
    soporteUsuario: env.SOPORTE_USUARIO || 'soporte',
    soportePassword: env.SOPORTE_PASSWORD || PASSWORD_POR_DEFECTO,
  };
}
