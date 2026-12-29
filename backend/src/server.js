import { exec } from 'node:child_process';
import os from 'node:os';
import { crearApp } from './app.js';
import { cargarConfig } from './config.js';
import { iniciarDb } from './db/conexion.js';
import { programarBackupDiario } from './servicios/backup.js';

const config = cargarConfig();
const url = `http://localhost:${config.puerto}`;
const abrirNavegador = () => {
  if (process.argv.includes('--abrir')) exec(`start "" "${url}"`);
};

const db = await iniciarDb(config);
const server = crearApp({ db, config }).listen(config.puerto, config.host);

server.on('listening', () => {
  console.log(`\nGancho funcionando${config.demo ? ' (MODO DEMO)' : ''}\n  Esta PC:  ${url}`);
  if (config.host === '0.0.0.0') {
    for (const red of Object.values(os.networkInterfaces()).flat()) {
      if (red.family === 'IPv4' && !red.internal) console.log(`  En la red: http://${red.address}:${config.puerto}`);
    }
  }
  console.log('\nNo cierres esta ventana mientras uses el sistema.\n');
  programarBackupDiario(db, config);
  abrirNavegador();
});

server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') {
    console.error(`El puerto ${config.puerto} ya está en uso: probablemente el sistema ya estaba abierto.`);
    abrirNavegador();
  } else {
    console.error('No se pudo iniciar el servidor:', e.message);
  }
  db.close();
  process.exitCode = 1;
});

for (const senal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(senal, () => {
    db.close();
    process.exit(0);
  });
}
