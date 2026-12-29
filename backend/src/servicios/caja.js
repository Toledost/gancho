import { ErrorApp } from '../utils/errores.js';
import { ahora } from '../utils/fechas.js';
import { entero, opcion, texto } from '../utils/validar.js';

export function turnoAbierto(db) {
  return db
    .prepare(
      `SELECT t.*, u.nombre AS usuario_apertura FROM caja_turnos t
       JOIN usuarios u ON u.id = t.usuario_apertura_id WHERE t.cerrado_en IS NULL`,
    )
    .get();
}

export function exigirTurno(db) {
  const turno = turnoAbierto(db);
  if (!turno) throw new ErrorApp(409, 'Primero hay que abrir la caja', 'CAJA_CERRADA');
  return turno;
}

export function resumenTurno(db, turno) {
  const ventas = { efectivo: 0, debito: 0, transferencia: 0, qr: 0 };
  let cantidad_ventas = 0;
  for (const v of db
    .prepare(
      `SELECT medio_pago, COUNT(*) AS cantidad, SUM(total_c) AS total FROM ventas
       WHERE turno_id = ? AND estado = 'completada' GROUP BY medio_pago`,
    )
    .all(turno.id)) {
    ventas[v.medio_pago] = v.total;
    cantidad_ventas += v.cantidad;
  }
  const movimientos = db
    .prepare(
      `SELECT m.*, u.nombre AS usuario FROM caja_movimientos m
       JOIN usuarios u ON u.id = m.usuario_id WHERE m.turno_id = ? ORDER BY m.id DESC`,
    )
    .all(turno.id);
  const neto = movimientos.reduce((s, m) => s + (m.tipo === 'ingreso' ? m.monto_c : -m.monto_c), 0);

  return {
    ...turno,
    ventas_c: ventas,
    cantidad_ventas,
    total_ventas_c: Object.values(ventas).reduce((a, b) => a + b, 0),
    movimientos,
    // En un turno cerrado manda el valor congelado al cierre.
    efectivo_esperado_c: turno.efectivo_esperado_c ?? turno.monto_inicial_c + ventas.efectivo + neto,
  };
}

export function abrirTurno(db, monto_inicial_c, usuario, momento = ahora()) {
  entero(monto_inicial_c, 'Monto inicial');
  if (turnoAbierto(db)) throw new ErrorApp(409, 'Ya hay una caja abierta');
  db.prepare('INSERT INTO caja_turnos (usuario_apertura_id, abierto_en, monto_inicial_c) VALUES (?, ?, ?)').run(
    usuario.id,
    momento,
    monto_inicial_c,
  );
  return resumenTurno(db, turnoAbierto(db));
}

export function moverCaja(db, datos, usuario) {
  const turno = exigirTurno(db);
  db.prepare(
    `INSERT INTO caja_movimientos (turno_id, tipo, monto_c, motivo, usuario_id, fecha)
     VALUES (?, ?, ?, ?, ?, ?)`,
  ).run(
    turno.id,
    opcion(datos.tipo, 'Tipo', ['ingreso', 'retiro']),
    entero(datos.monto_c, 'Monto', { min: 1 }),
    texto(datos.motivo, 'Motivo'),
    usuario.id,
    ahora(),
  );
  return resumenTurno(db, turno);
}

export function cerrarTurno(db, efectivo_contado_c, usuario, momento = ahora()) {
  return db.transaction(() => {
    entero(efectivo_contado_c, 'Efectivo contado');
    const turno = exigirTurno(db);
    if (usuario.rol === 'cajero' && turno.usuario_apertura_id !== usuario.id) {
      throw new ErrorApp(403, `La caja la abrió ${turno.usuario_apertura}: solo esa persona o el dueño puede cerrarla`);
    }
    const esperado = resumenTurno(db, turno).efectivo_esperado_c;
    db.prepare(
      `UPDATE caja_turnos SET usuario_cierre_id = ?, cerrado_en = ?, efectivo_esperado_c = ?,
         efectivo_contado_c = ?, diferencia_c = ? WHERE id = ?`,
    ).run(usuario.id, momento, esperado, efectivo_contado_c, efectivo_contado_c - esperado, turno.id);
    return resumenTurno(db, {
      ...turno,
      ...db.prepare('SELECT * FROM caja_turnos WHERE id = ?').get(turno.id),
    });
  })();
}

export function listarTurnos(db) {
  return db
    .prepare(
      `SELECT t.*, a.nombre AS usuario_apertura, c.nombre AS usuario_cierre,
         (SELECT COALESCE(SUM(total_c), 0) FROM ventas WHERE turno_id = t.id AND estado = 'completada') AS total_ventas_c
       FROM caja_turnos t
       JOIN usuarios a ON a.id = t.usuario_apertura_id
       LEFT JOIN usuarios c ON c.id = t.usuario_cierre_id
       ORDER BY t.id DESC LIMIT 60`,
    )
    .all();
}
