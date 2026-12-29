import { spawn } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { crearApp } from './app.js';
import { cargarConfig, entornoLimpio, RAIZ } from './config.js';
import { iniciarDb } from './db/conexion.js';
import { registrarInstancia } from './instancia.js';
import { programarBackupDiario } from './servicios/backup.js';

const config = cargarConfig();
const db = await iniciarDb(config);
const instancia = {};
const server = crearApp({ db, config, instancia }).listen(config.puerto, config.host);

await new Promise((listo) => {
  server.once('listening', listo);
  server.once('error', (e) => {
    console.error(
      e.code === 'EADDRINUSE'
        ? `El puerto ${config.puerto} ya lo usa otro programa, u otra instalación de Gancho. Cerralo, o cambiá PORT en .env.`
        : `No se pudo iniciar el servidor: ${e.message}`,
    );
    db.close();
    process.exit(1);
  });
});

const { clave, borrar } = registrarInstancia(config);
instancia.clave = clave;
instancia.apagar = () => {
  borrar();
  db.close();
  process.exit(0);
};
instancia.reiniciar = () =>
  spawn(process.execPath, [path.join(import.meta.dirname, 'lanzar.js'), '--reiniciar'], {
    cwd: RAIZ,
    env: entornoLimpio(),
    detached: true, // tiene que seguir vivo cuando apague este servidor
    windowsHide: true,
    stdio: 'ignore',
  }).unref();
for (const senal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(senal, instancia.apagar);

console.log(`\nGancho funcionando${config.demo ? ' (MODO DEMO)' : ''}\n  Esta PC:  http://localhost:${config.puerto}`);
if (config.host === '0.0.0.0') {
  for (const red of Object.values(os.networkInterfaces()).flat()) {
    if (red.family === 'IPv4' && !red.internal) console.log(`  En la red: http://${red.address}:${config.puerto}`);
  }
}
if (process.stdout.isTTY) console.log('\nNo cierres esta ventana mientras uses el sistema.\n');
programarBackupDiario(db, config);
