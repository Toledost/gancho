import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { entornoLimpio, RAIZ, VERSION } from '../config.js';
import { ErrorApp } from '../utils/errores.js';
import { auditar } from './auditoria.js';
import { hacerBackup } from './backup.js';

const VIGENCIA_CONSULTA = 60 * 60 * 1000;
const SYSTEM32 = path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32');

// Hay un solo Gancho por proceso. fase: null | 'preparando' | 'instalando'
const estado = { fase: null, error: null };
let consulta = { hora: 0, nueva: null };

export const estadoActualizacion = () => ({ version: VERSION, ...estado });

export function esMasNueva(a, b) {
  const [x, y] = [a, b].map((v) => v.split('.').map(Number));
  const i = x.findIndex((n, j) => n !== y[j]);
  return i >= 0 && x[i] > y[i];
}

/** Compara con la versión publicada en main. Sin forzar, consulta a lo sumo una vez por hora. */
export async function buscarActualizacion(config, forzar = false) {
  if (forzar || Date.now() - consulta.hora > VIGENCIA_CONSULTA) {
    let publicada;
    try {
      const res = await fetch(config.urlVersion, { signal: AbortSignal.timeout(8000), cache: 'no-store' });
      publicada = (await res.json()).version;
    } catch {
      // Sin internet: se trata igual que una respuesta inválida.
    }
    if (!/^\d+\.\d+\.\d+$/.test(publicada)) {
      throw new ErrorApp(503, 'No se pudo consultar si hay una versión nueva. Revisá que haya internet.');
    }
    consulta = { hora: Date.now(), nueva: esMasNueva(publicada, VERSION) ? publicada : null };
  }
  return { version: VERSION, nueva: consulta.nueva };
}

/** Arranca la actualización y vuelve enseguida: el avance se sigue con estadoActualizacion(). */
export async function actualizar(db, config, usuario) {
  if (config.desarrollo) throw new ErrorApp(409, 'Esta es la carpeta de desarrollo: se actualiza con git.');
  if (estado.fase) throw new ErrorApp(409, 'Ya se está actualizando');
  Object.assign(estado, { fase: 'preparando', error: null });
  try {
    const { nueva } = await buscarActualizacion(config, true);
    if (!nueva) throw new ErrorApp(409, 'Ya tenés la última versión');
    auditar(db, usuario, 'actualizacion', 'sistema', null, { de: VERSION, a: nueva });
  } catch (e) {
    estado.fase = null;
    throw e;
  }
  preparar(db, config).catch((e) => {
    console.error('Falló la actualización:', e);
    Object.assign(estado, {
      fase: null,
      error: 'No se pudo actualizar. Gancho sigue funcionando con la versión de antes; probá de nuevo más tarde.',
    });
  });
  return estadoActualizacion();
}

/**
 * Descarga y compila la versión nueva en una carpeta temporal, con Gancho andando.
 * Solo si todo salió bien se lanza su instalador, que apaga, copia y vuelve a abrir.
 */
async function preparar(db, config) {
  const rutaLog = path.join(path.dirname(config.rutaDb), 'actualizacion.log');
  const log = fs.openSync(rutaLog, 'w');
  try {
    await hacerBackup(db, config);

    // realpath: con nombres cortos (USUARI~1) Vite no encuentra los archivos.
    const temporal = path.join(fs.realpathSync.native(os.tmpdir()), 'gancho-actualizacion');
    fs.rmSync(temporal, { recursive: true, force: true });
    fs.mkdirSync(temporal);
    const res = await fetch(config.urlZip, { signal: AbortSignal.timeout(5 * 60_000) });
    if (!res.ok) throw new Error(`La descarga respondió ${res.status}`);
    const zip = path.join(temporal, 'gancho.zip');
    fs.writeFileSync(zip, Buffer.from(await res.arrayBuffer()));

    await correr(path.join(SYSTEM32, 'tar.exe'), ['-xf', zip, '-C', temporal], { log });
    const codigo = path.join(temporal, 'gancho-main');
    const { version } = JSON.parse(fs.readFileSync(path.join(codigo, 'package.json'), 'utf8'));
    if (!esMasNueva(version, VERSION)) throw new Error(`El ZIP trae la versión ${version}`);
    // npm está junto al Node en uso, que puede ser el que trae el .exe y no figurar en el PATH.
    const env = entornoLimpio();
    const claveRuta = Object.keys(env).find((k) => k.toUpperCase() === 'PATH') ?? 'PATH';
    env[claveRuta] = `${path.dirname(process.execPath)};${env[claveRuta] ?? ''}`;
    await correr('npm install --no-fund --no-audit', [], { log, env, cwd: codigo, shell: true });
    await correr('npm run build', [], { log, env, cwd: codigo, shell: true });

    estado.fase = 'instalando';
    // detached: tiene que seguir vivo cuando apague este servidor.
    const instalador = path.join(codigo, 'backend', 'src', 'instalarActualizacion.js');
    await correr(process.execPath, [instalador, RAIZ], { log, cwd: RAIZ, detached: true, env });
    // Si el instalador hizo su trabajo, este proceso ya no existe.
    throw new Error('El instalador terminó sin reiniciar Gancho');
  } finally {
    fs.closeSync(log);
  }
}

function correr(programa, args, { log, ...opciones }) {
  return new Promise((ok, fallo) => {
    const hijo = spawn(programa, args, { ...opciones, windowsHide: true, stdio: ['ignore', log, log] });
    hijo.on('error', fallo);
    hijo.on('exit', (codigo) => (codigo === 0 ? ok() : fallo(new Error(`${programa} terminó con código ${codigo}`))));
  });
}
