// Lo usan iniciar.bat y detener.bat.
//   (sin opciones)  abre Gancho; si ya estaba abierto, solo abre el navegador
//   --inicio        arranque con Windows: sin navegador, y no hace nada en modo demo
//   --sin-navegador como sin opciones, pero sin abrir el navegador (al actualizar desde la app)
//   --detener       apaga el servidor de esta carpeta
//
// Con datos reales el servidor queda oculto y escribe en data/gancho.log.
// En modo demo corre en esta misma ventana, para ver lo que pasa.
import { exec, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { setTimeout as esperar } from 'node:timers/promises';
import { cargarConfig } from './config.js';
import { apagarInstancia, buscarInstancia } from './instancia.js';

const config = cargarConfig();
const opcion = process.argv[2];
const abrirNavegador = (puerto) => exec(`start "" "http://localhost:${puerto}"`);

async function detener() {
  if (!(await apagarInstancia(config))) return console.log('Gancho ya estaba apagado.');
  for (let i = 0; i < 40 && (await buscarInstancia(config)); i++) await esperar(250);
  console.log('Gancho se apagó.');
}

async function iniciarOculto() {
  const dirDatos = path.dirname(config.rutaDb);
  const rutaLog = path.join(dirDatos, 'gancho.log');
  fs.mkdirSync(dirDatos, { recursive: true });
  const grande = fs.existsSync(rutaLog) && fs.statSync(rutaLog).size > 1_000_000;
  const log = fs.openSync(rutaLog, grande ? 'w' : 'a');
  fs.writeSync(log, `\n--- ${new Date().toLocaleString('es-AR')} ---\n`);

  const hijo = spawn(process.execPath, [path.join(import.meta.dirname, 'server.js')], {
    detached: true,
    windowsHide: true,
    stdio: ['ignore', log, log],
  });
  let termino = false;
  hijo.on('exit', () => (termino = true));

  for (let i = 0; i < 120 && !termino; i++) {
    const puerto = await buscarInstancia(config);
    if (puerto) {
      hijo.unref();
      return puerto;
    }
    await esperar(250);
  }
  console.error(fs.readFileSync(rutaLog, 'utf8').split('\n---').at(-1));
  console.error(`No se pudo iniciar Gancho. El detalle está en ${rutaLog}`);
  process.exit(1);
}

if (opcion === '--detener') {
  await detener();
} else {
  const conNavegador = !['--inicio', '--sin-navegador'].includes(opcion);
  let puerto = await buscarInstancia(config);
  if (!puerto && config.demo) {
    if (opcion !== '--inicio') {
      await import('./server.js');
      if (conNavegador) abrirNavegador(config.puerto);
    }
  } else {
    puerto ??= await iniciarOculto();
    if (conNavegador) abrirNavegador(puerto);
  }
}
