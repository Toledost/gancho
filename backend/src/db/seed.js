import { PASSWORD_POR_DEFECTO } from '../config.js';
import { hashear } from '../utils/hash.js';

/** Usuarios iniciales. Solo actúa si todavía no existen. */
export function seedBase(db, config) {
  const existe = (rol) => db.prepare('SELECT 1 FROM usuarios WHERE rol = ?').get(rol);

  if (!existe('superadmin')) {
    db.prepare(
      `INSERT INTO usuarios (nombre, usuario, rol, password_hash, debe_cambiar_pin)
       VALUES ('Soporte', ?, 'superadmin', ?, ?)`,
    ).run(
      config.soporteUsuario,
      hashear(config.soportePassword),
      config.soportePassword === PASSWORD_POR_DEFECTO ? 1 : 0,
    );
  }

  if (!existe('admin')) {
    db.prepare(
      `INSERT INTO usuarios (nombre, rol, pin_hash, debe_cambiar_pin)
       VALUES (?, 'admin', ?, 1)`,
    ).run(config.nombreDueno ?? 'Dueño', hashear('0000'));
    if (config.nombreNegocio) {
      db.prepare("UPDATE configuracion SET valor = ? WHERE clave = 'nombre_negocio'").run(config.nombreNegocio);
    }
  }
}
