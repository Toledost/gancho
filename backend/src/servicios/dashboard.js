import { fechaHaceDias } from '../utils/fechas.js';
import { porcentaje } from '../utils/unidades.js';
import { listarMedias } from './desposte.js';

/** dias = 1 es solo hoy; 7 es hoy más los 6 anteriores. */
export function datosDashboard(db, dias) {
  const desde = fechaHaceDias(dias - 1);
  const cortes = db
    .prepare(
      `SELECT c.id, c.nombre, c.unidad, c.stock, c.precio_c, c.costo_c, COALESCE(s.salio, 0) AS salio
       FROM cortes c
       LEFT JOIN (
         SELECT d.corte_id, SUM(d.cantidad) AS salio FROM venta_detalle d
         JOIN ventas v ON v.id = d.venta_id
         WHERE v.estado = 'completada' AND v.fecha >= ?
         GROUP BY d.corte_id
       ) s ON s.corte_id = c.id
       WHERE c.activo = 1
       ORDER BY c.unidad, salio DESC, c.nombre`,
    )
    .all(desde);

  // Kilos y unidades no se comparan entre sí.
  const maximo = { kg: 0, unidad: 0 };
  for (const c of cortes) maximo[c.unidad] = Math.max(maximo[c.unidad], c.salio);

  return {
    dias,
    desde,
    medias_reses: listarMedias(db).filter((m) => m.estado !== 'anulada'),
    cortes: cortes.map((c) => ({
      ...c,
      ritmo_pct: porcentaje(c.salio, maximo[c.unidad]),
      margen_pct: c.costo_c && c.precio_c ? porcentaje(c.precio_c - c.costo_c, c.precio_c) : null,
    })),
  };
}
