import { ErrorApp } from '../utils/errores.js';
import { entero, opcion, texto } from '../utils/validar.js';
import { auditar } from './auditoria.js';
import { moverStock, obtenerCorte } from './stock.js';

const CATEGORIAS = ['vacuno', 'cerdo', 'pollo', 'embutidos', 'otros'];

function validarCorte(db, datos, idActual = 0) {
  const corte = {
    plu: texto(datos.plu, 'Código/PLU', { max: 20 }),
    nombre: texto(datos.nombre, 'Nombre', { max: 60 }),
    categoria: opcion(datos.categoria, 'Categoría', CATEGORIAS),
    unidad: opcion(datos.unidad, 'Unidad', ['kg', 'unidad']),
    precio_c: entero(datos.precio_c, 'Precio'),
    costo_c: entero(datos.costo_c ?? 0, 'Costo'),
  };
  const repetido = db.prepare('SELECT nombre FROM cortes WHERE plu = ? AND id <> ?').get(corte.plu, idActual);
  if (repetido) throw new ErrorApp(409, `El código ${corte.plu} ya lo usa "${repetido.nombre}"`);
  return corte;
}

export function listarCortes(db, { usuario, inactivos = false }) {
  const cortes = db
    .prepare(`SELECT * FROM cortes ${inactivos ? '' : 'WHERE activo = 1'} ORDER BY nombre COLLATE NOCASE`)
    .all();
  if (usuario.rol === 'admin') return cortes;
  // El cajero nunca recibe costos.
  return cortes.map(({ costo_c, ...visible }) => visible);
}

export function crearCorte(db, datos, usuario) {
  return db.transaction(() => {
    const c = validarCorte(db, datos);
    const inicial = entero(datos.stock_inicial ?? 0, 'Stock inicial');
    const id = Number(
      db
        .prepare(
          `INSERT INTO cortes (plu, nombre, categoria, unidad, precio_c, costo_c)
           VALUES (@plu, @nombre, @categoria, @unidad, @precio_c, @costo_c)`,
        )
        .run(c).lastInsertRowid,
    );
    if (inicial) moverStock(db, { corte_id: id, tipo: 'inicial', cantidad: inicial, usuario });
    return obtenerCorte(db, id);
  })();
}

export function editarCorte(db, id, datos, usuario) {
  return db.transaction(() => {
    const previo = obtenerCorte(db, id);
    const c = validarCorte(db, datos, id);
    if (c.unidad !== previo.unidad && db.prepare('SELECT 1 FROM stock_movimientos WHERE corte_id = ?').get(id)) {
      throw new ErrorApp(409, 'No se puede cambiar la unidad de un corte que ya tiene movimientos');
    }
    const activo = datos.activo === undefined ? previo.activo : datos.activo ? 1 : 0;
    db.prepare(
      `UPDATE cortes SET plu = @plu, nombre = @nombre, categoria = @categoria, unidad = @unidad,
         precio_c = @precio_c, costo_c = @costo_c, activo = @activo WHERE id = @id`,
    ).run({ ...c, activo, id });
    if (c.precio_c !== previo.precio_c || c.costo_c !== previo.costo_c) {
      auditar(db, usuario, 'cambio_precio', 'cortes', id, {
        precio_c: [previo.precio_c, c.precio_c],
        costo_c: [previo.costo_c, c.costo_c],
      });
    }
    return obtenerCorte(db, id);
  })();
}

export function desactivarCorte(db, id, usuario) {
  db.transaction(() => {
    obtenerCorte(db, id);
    db.prepare('UPDATE cortes SET activo = 0 WHERE id = ?').run(id);
    auditar(db, usuario, 'baja_corte', 'cortes', id);
  })();
}

/** Deja el stock en el valor contado a mano. */
export function ajustarStock(db, id, datos, usuario) {
  return db.transaction(() => {
    const corte = obtenerCorte(db, id);
    const nuevo = entero(datos.stock_nuevo, 'Stock contado');
    const motivo = texto(datos.motivo, 'Motivo');
    if (nuevo === corte.stock) throw new ErrorApp(400, 'El stock ya tiene ese valor');
    moverStock(db, { corte_id: id, tipo: 'ajuste', cantidad: nuevo - corte.stock, usuario, motivo });
    auditar(db, usuario, 'ajuste_stock', 'cortes', id, { de: corte.stock, a: nuevo, motivo });
    return obtenerCorte(db, id);
  })();
}

/** Ingreso de mercadería que no viene de una media res (pollo, cerdo, embutidos...). */
export function registrarCompra(db, id, datos, usuario) {
  return db.transaction(() => {
    obtenerCorte(db, id);
    moverStock(db, {
      corte_id: id,
      tipo: 'compra',
      cantidad: entero(datos.cantidad, 'Cantidad', { min: 1 }),
      costo_unitario_c: entero(datos.costo_c, 'Costo', { min: 1 }),
      motivo: texto(datos.motivo, 'Detalle', { opcional: true }) || null,
      usuario,
    });
    return obtenerCorte(db, id);
  })();
}

export function movimientosDeCorte(db, id) {
  obtenerCorte(db, id);
  return db
    .prepare(
      `SELECT m.*, u.nombre AS usuario FROM stock_movimientos m
       LEFT JOIN usuarios u ON u.id = m.usuario_id
       WHERE m.corte_id = ? ORDER BY m.id DESC LIMIT 100`,
    )
    .all(id);
}
