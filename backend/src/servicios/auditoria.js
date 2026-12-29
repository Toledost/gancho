import { ahora } from '../utils/fechas.js';

export function auditar(db, usuario, accion, entidad, entidad_id, detalle = null) {
  db.prepare(
    `INSERT INTO auditoria (usuario_id, accion, entidad, entidad_id, detalle, fecha)
     VALUES (?, ?, ?, ?, ?, ?)`,
  ).run(usuario?.id ?? null, accion, entidad, entidad_id, detalle && JSON.stringify(detalle), ahora());
}
