import fs from 'node:fs';
import { seedDemo } from '../db/seedDemo.js';
import { ErrorApp } from '../utils/errores.js';
import { estadoActualizacion } from './actualizacion.js';
import { auditar } from './auditoria.js';
import { turnoAbierto } from './caja.js';

/** Pasa de la demo a los datos reales, o al revés. Son bases distintas, así que hay que reiniciar. */
export function cambiarModo(db, config, usuario, demo, reiniciar) {
  if (typeof demo !== 'boolean') throw new ErrorApp(400, 'Falta indicar a qué datos pasar');
  if (demo === config.demo) throw new ErrorApp(409, demo ? 'Ya estás en la demo' : 'Ya estás en los datos reales');
  if (estadoActualizacion().fase) throw new ErrorApp(409, 'Gancho se está actualizando. Esperá a que termine.');
  if (demo && turnoAbierto(db)) throw new ErrorApp(409, 'Hay una caja abierta. Cerrala antes de pasar a la demo.');

  const previo = fs.existsSync(config.rutaEnv) ? fs.readFileSync(config.rutaEnv, 'utf8') : '';
  const linea = `DEMO=${demo}`;
  fs.writeFileSync(
    config.rutaEnv,
    /^DEMO=.*$/m.test(previo) ? previo.replace(/^DEMO=[^\r\n]*/m, linea) : `${previo.trimEnd()}\n${linea}\n`.trimStart(),
  );
  auditar(db, usuario, 'cambio_modo', 'sistema', null, { demo });
  reiniciar();
}

/** Borra lo cargado en la demo y la deja como nueva. Conserva usuarios, claves y configuración. */
export function reiniciarDemo(db, config, usuario) {
  if (!config.demo) throw new ErrorApp(409, 'Solo se puede reiniciar la demo');
  db.transaction(() => {
    for (const tabla of [
      'venta_detalle',
      'ventas',
      'caja_movimientos',
      'caja_turnos',
      'desposte_detalle',
      'medias_reses',
      'stock_movimientos',
      'cortes',
    ]) {
      db.prepare(`DELETE FROM ${tabla}`).run();
    }
    seedDemo(db);
    auditar(db, usuario, 'reinicio_demo', 'sistema', null);
  })();
}
