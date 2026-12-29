import { ErrorApp } from '../utils/errores.js';
import { ahora } from '../utils/fechas.js';

export function obtenerCorte(db, id) {
  const corte = db.prepare('SELECT * FROM cortes WHERE id = ?').get(id);
  if (!corte) throw new ErrorApp(404, 'El corte no existe');
  return corte;
}

/**
 * ÚNICO lugar que modifica cortes.stock. Llamar siempre dentro de una transacción.
 *
 * Con costo_unitario_c, además recalcula el costo promedio ponderado del corte.
 * Funciona en los dos sentidos: cantidad negativa quita ese valor del promedio.
 */
export function moverStock(db, mov) {
  const { corte_id, tipo, cantidad, usuario, costo_unitario_c } = mov;
  const corte = obtenerCorte(db, corte_id);
  const stock = corte.stock + cantidad;
  let costo_c = corte.costo_c;

  if (costo_unitario_c !== undefined) {
    const base = Math.max(corte.stock, 0);
    const total = base + cantidad;
    // Si no se conocía el costo de lo que había, se toma el nuevo.
    const costoBase = corte.costo_c || costo_unitario_c;
    const valor = base * costoBase + cantidad * costo_unitario_c;
    if (total > 0 && valor > 0) costo_c = Math.round(valor / total);
  }

  db.prepare('UPDATE cortes SET stock = ?, costo_c = ? WHERE id = ?').run(stock, costo_c, corte_id);
  db.prepare(
    `INSERT INTO stock_movimientos
       (corte_id, tipo, cantidad, stock_resultante, referencia_id, usuario_id, motivo, fecha)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    corte_id,
    tipo,
    cantidad,
    stock,
    mov.referencia_id ?? null,
    usuario?.id ?? null,
    mov.motivo ?? null,
    mov.fecha ?? ahora(),
  );
  return stock;
}
