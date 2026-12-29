import { texto } from '../utils/validar.js';
import { auditar } from './auditoria.js';

export function leerConfig(db) {
  const filas = Object.fromEntries(db.prepare('SELECT clave, valor FROM configuracion').raw().all());
  return { login_activo: filas.login_activo === '1', nombre_negocio: filas.nombre_negocio };
}

export function guardarConfig(db, datos, usuario) {
  return db.transaction(() => {
    const previa = leerConfig(db);
    const nueva = {
      login_activo: datos.login_activo === undefined ? previa.login_activo : Boolean(datos.login_activo),
      nombre_negocio: texto(datos.nombre_negocio ?? previa.nombre_negocio, 'Nombre del negocio', { max: 40 }),
    };
    const guardar = db.prepare('UPDATE configuracion SET valor = ? WHERE clave = ?');
    guardar.run(nueva.login_activo ? '1' : '0', 'login_activo');
    guardar.run(nueva.nombre_negocio, 'nombre_negocio');
    auditar(db, usuario, 'cambio_configuracion', 'configuracion', null, nueva);
    return nueva;
  })();
}
