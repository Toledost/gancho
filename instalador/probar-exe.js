// Instala salida/Instalar-Gancho.exe en una carpeta temporal, sin accesos directos ni Node
// en el PATH, lo abre en un puerto aparte y comprueba que responda con la versión correcta.
// Lo usa GitHub Actions antes de publicar. A mano: npm run exe && npm run probar-exe
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PUERTO = '3988';
const raiz = path.resolve(import.meta.dirname, '..');
const { version } = JSON.parse(fs.readFileSync(path.join(raiz, 'package.json'), 'utf8'));
const temporal = fs.mkdtempSync(path.join(os.tmpdir(), 'gancho-prueba-'));
const carpeta = path.join(temporal, 'gancho');

const sistema = path.join(process.env.SystemRoot, 'System32');
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(path|npm_.*)$/i.test(k)));
env.PATH = [sistema, process.env.SystemRoot, path.join(sistema, 'WindowsPowerShell', 'v1.0')].join(';');
env.PORT = PUERTO;

const correr = (programa, args, cwd) => {
  const r = spawnSync(programa, args, { cwd, env, stdio: ['ignore', 'inherit', 'inherit'], timeout: 180_000 });
  assert.equal(r.status, 0, `${path.basename(programa)} terminó con ${r.status ?? r.error}`);
};
const gancho = (opcion) =>
  correr(path.join(carpeta, 'node', 'node.exe'), [path.join('backend', 'src', 'lanzar.js'), opcion], carpeta);

try {
  const exe = path.join(raiz, 'salida', 'Instalar-Gancho.exe');
  correr(exe, ['/VERYSILENT', '/SUPPRESSMSGBOXES', '/SINACCESOS=1', '/CLAVE=solo-para-probar', `/DIR=${carpeta}`]);
  gancho('--sin-navegador');
  try {
    const url = `http://127.0.0.1:${PUERTO}`;
    const estado = await (await fetch(`${url}/api/auth/estado`)).json();
    assert.equal(estado.version, version);
    assert.equal(estado.demo, false);
    const pagina = await (await fetch(url)).text();
    const js = pagina.match(/src="(\/assets\/[^"]+\.js)"/)?.[1];
    assert.ok(js && (await fetch(url + js)).ok, 'La interfaz no carga');
  } finally {
    gancho('--detener');
  }
  console.log(`\nEl instalador de la versión ${version} funciona.`);
} catch (e) {
  for (const log of ['instalacion.log', 'gancho.log']) {
    const ruta = path.join(carpeta, 'data', log);
    if (fs.existsSync(ruta)) console.error(`--- ${log}\n${fs.readFileSync(ruta, 'utf8')}`);
  }
  throw e;
} finally {
  fs.rmSync(temporal, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
}
