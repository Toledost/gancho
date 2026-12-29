import { ErrorApp } from '../utils/errores.js';
import { ahora } from '../utils/fechas.js';
import { gramosPorImporte, importe } from '../utils/unidades.js';
import { entero, lista, opcion, texto } from '../utils/validar.js';
import { auditar } from './auditoria.js';
import { exigirTurno } from './caja.js';
import { moverStock, obtenerCorte } from './stock.js';

const MEDIOS = ['efectivo', 'debito', 'transferencia', 'qr'];

function armarRenglon(db, item) {
  const corte = obtenerCorte(db, entero(item.corte_id, 'Corte', { min: 1 }));
  if (!corte.activo) throw new ErrorApp(400, `${corte.nombre} está dado de baja`);
  if (!corte.precio_c) throw new ErrorApp(400, `${corte.nombre} no tiene precio cargado`);

  let cantidad;
  let subtotal_c;
  if (item.importe_c !== undefined) {
    if (corte.unidad !== 'kg') throw new ErrorApp(400, `${corte.nombre} se vende por unidad, no por importe`);
    // Se cobra exactamente lo pedido; el peso es el que se redondea.
    subtotal_c = entero(item.importe_c, 'Importe', { min: 1 });
    cantidad = gramosPorImporte(corte.precio_c, subtotal_c);
    if (cantidad < 1) throw new ErrorApp(400, `El importe es muy chico para ${corte.nombre}`);
  } else {
    cantidad = entero(item.cantidad, `Cantidad de ${corte.nombre}`, { min: 1, max: 1_000_000 });
    subtotal_c = importe(corte.unidad, corte.precio_c, cantidad);
  }
  return {
    corte,
    cantidad,
    subtotal_c,
    costo_total_c: importe(corte.unidad, corte.costo_c, cantidad),
  };
}

export function crearVenta(db, datos, usuario, momento = ahora()) {
  return db.transaction(() => {
    const medio = opcion(datos.medio_pago, 'Medio de pago', MEDIOS);
    const turno = exigirTurno(db);
    const renglones = lista(datos.items, 'Venta').map((i) => armarRenglon(db, i));
    const total_c = renglones.reduce((s, r) => s + r.subtotal_c, 0);

    // Evita cobrar un total viejo si el dueño cambió un precio desde otra PC.
    if (datos.total_esperado_c !== undefined && datos.total_esperado_c !== total_c) {
      throw new ErrorApp(409, 'Cambió un precio. Revisá el total antes de cobrar', 'PRECIO_CAMBIADO');
    }

    const venta_id = Number(
      db
        .prepare('INSERT INTO ventas (turno_id, usuario_id, fecha, medio_pago, total_c) VALUES (?, ?, ?, ?, ?)')
        .run(turno.id, usuario.id, momento, medio, total_c).lastInsertRowid,
    );
    const insertar = db.prepare(
      `INSERT INTO venta_detalle (venta_id, corte_id, cantidad, precio_c, costo_c, subtotal_c, costo_total_c)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    );
    const avisos = new Set();
    for (const { corte, cantidad, subtotal_c, costo_total_c } of renglones) {
      insertar.run(venta_id, corte.id, cantidad, corte.precio_c, corte.costo_c, subtotal_c, costo_total_c);
      const stock = moverStock(db, {
        corte_id: corte.id,
        tipo: 'venta',
        cantidad: -cantidad,
        referencia_id: venta_id,
        usuario,
        fecha: momento,
      });
      // Vender sin stock está permitido: no se frena el mostrador.
      if (stock < 0) avisos.add(`${corte.nombre} quedó con stock negativo`);
    }
    return { id: venta_id, total_c, medio_pago: medio, fecha: momento, avisos: [...avisos] };
  })();
}

export function anularVenta(db, id, motivoCrudo, usuario) {
  db.transaction(() => {
    const motivo = texto(motivoCrudo, 'Motivo');
    const venta = db
      .prepare(
        `SELECT v.*, t.cerrado_en FROM ventas v JOIN caja_turnos t ON t.id = v.turno_id WHERE v.id = ?`,
      )
      .get(id);
    if (!venta) throw new ErrorApp(404, 'La venta no existe');
    if (venta.estado === 'anulada') throw new ErrorApp(409, 'La venta ya estaba anulada');

    // Si el turno sigue abierto, la venta deja de sumar sola. Si ya cerró,
    // la plata sale de la caja de hoy y tiene que quedar registrada ahí.
    if (venta.cerrado_en && venta.medio_pago === 'efectivo') {
      const turno = exigirTurno(db);
      db.prepare(
        `INSERT INTO caja_movimientos (turno_id, tipo, monto_c, motivo, usuario_id, fecha)
         VALUES (?, 'retiro', ?, ?, ?, ?)`,
      ).run(turno.id, venta.total_c, `Anulación de venta #${id}`, usuario.id, ahora());
    }

    for (const d of db.prepare('SELECT * FROM venta_detalle WHERE venta_id = ?').all(id)) {
      moverStock(db, {
        corte_id: d.corte_id,
        tipo: 'anulacion_venta',
        cantidad: d.cantidad,
        costo_unitario_c: d.costo_c || undefined,
        referencia_id: id,
        usuario,
        motivo,
      });
    }
    db.prepare(
      `UPDATE ventas SET estado = 'anulada', anulada_por = ?, anulada_en = ?, motivo_anulacion = ? WHERE id = ?`,
    ).run(usuario.id, ahora(), motivo, id);
    auditar(db, usuario, 'anulacion_venta', 'ventas', id, { total_c: venta.total_c, motivo });
  })();
}

/** El admin ve todo el período; el cajero, solo sus ventas del turno abierto y sin costos. */
export function listarVentas(db, usuario, desde, hasta) {
  const esAdmin = usuario.rol === 'admin';
  const filtro = esAdmin
    ? "v.fecha >= @desde AND v.fecha < date(@hasta, '+1 day')"
    : 'v.usuario_id = @usuario_id AND v.turno_id = (SELECT id FROM caja_turnos WHERE cerrado_en IS NULL)';
  const parametros = esAdmin ? { desde, hasta } : { usuario_id: usuario.id };

  const ventas = db
    .prepare(
      `SELECT v.*, u.nombre AS usuario FROM ventas v JOIN usuarios u ON u.id = v.usuario_id
       WHERE ${filtro} ORDER BY v.id DESC`,
    )
    .all(parametros);
  const items = db
    .prepare(
      `SELECT d.*, c.nombre, c.unidad FROM venta_detalle d
       JOIN cortes c ON c.id = d.corte_id JOIN ventas v ON v.id = d.venta_id
       WHERE ${filtro} ORDER BY d.id`,
    )
    .all(parametros);

  const porVenta = new Map(ventas.map((v) => [v.id, { ...v, items: [] }]));
  const totales = { cantidad: 0, total_c: 0, costo_c: 0 };
  for (const v of ventas) {
    if (v.estado !== 'completada') continue;
    totales.cantidad++;
    totales.total_c += v.total_c;
  }
  for (const { costo_c, costo_total_c, ...item } of items) {
    const venta = porVenta.get(item.venta_id);
    if (venta.estado === 'completada') totales.costo_c += costo_total_c;
    venta.items.push(esAdmin ? { ...item, costo_c, costo_total_c } : item);
  }
  if (!esAdmin) delete totales.costo_c;
  return { ventas: [...porVenta.values()], totales };
}
