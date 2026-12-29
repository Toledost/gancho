import fs from 'node:fs';
import path from 'node:path';

export const RAIZ = path.resolve(import.meta.dirname, '../..');
export const PASSWORD_POR_DEFECTO = 'cambiar-esto';

export function cargarConfig() {
  const archivoEnv = path.join(RAIZ, '.env');
  if (fs.existsSync(archivoEnv)) process.loadEnvFile(archivoEnv);

  const env = process.env;
  const demo = env.DEMO === 'true';
  const dirDatos = path.join(RAIZ, 'data');

  return {
    host: env.HOST || '0.0.0.0',
    puerto: Number(env.PORT) || 3000,
    demo,
    rutaDb: path.join(dirDatos, demo ? 'demo.db' : 'carniceria.db'),
    dirBackups: path.join(dirDatos, 'backups'),
    dirBackupsExtra: env.BACKUP_DIR_EXTRA?.trim() || null,
    dirFrontend: path.join(RAIZ, 'frontend', 'dist'),
    soporteUsuario: env.SOPORTE_USUARIO || 'soporte',
    soportePassword: env.SOPORTE_PASSWORD || PASSWORD_POR_DEFECTO,
  };
}
