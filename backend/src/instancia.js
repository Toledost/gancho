import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

/**
 * data/gancho.json identifica al servidor que está corriendo desde ESTA carpeta.
 * La clave permite reconocerlo y apagarlo sin confundirlo con otra instalación
 * que use el mismo puerto.
 */
const archivo = (config) => path.join(path.dirname(config.rutaDb), 'gancho.json');

export function registrarInstancia(config) {
  const clave = randomBytes(24).toString('hex');
  fs.writeFileSync(archivo(config), JSON.stringify({ puerto: config.puerto, clave }));
  return { clave, borrar: () => fs.rmSync(archivo(config), { force: true }) };
}

async function pedir(config, metodo) {
  try {
    const { puerto, clave } = JSON.parse(fs.readFileSync(archivo(config), 'utf8'));
    const res = await fetch(`http://127.0.0.1:${puerto}/api/instancia`, {
      method: metodo,
      headers: { 'x-gancho-clave': clave },
      signal: AbortSignal.timeout(2000),
    });
    return res.ok ? puerto : null;
  } catch {
    return null; // sin archivo, o nadie escuchando
  }
}

/** Puerto en el que responde esta instalación, o null si está apagada. */
export const buscarInstancia = (config) => pedir(config, 'GET');
export const apagarInstancia = (config) => pedir(config, 'DELETE');
