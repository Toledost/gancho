/** Importe en centavos de una cantidad (gramos o unidades) a un precio por kg o por unidad. */
export function importe(unidad, precio_c, cantidad) {
  return unidad === 'kg' ? Math.round((precio_c * cantidad) / 1000) : precio_c * cantidad;
}

/** Gramos que corresponden a un importe ("dame $5.000 de asado"). */
export function gramosPorImporte(precio_c, importe_c) {
  return precio_c > 0 ? Math.round((importe_c * 1000) / precio_c) : 0;
}

/** Centavos por kg a partir de un total y un peso. */
export function costoPorKg(total_c, peso_g) {
  return peso_g > 0 ? Math.round((total_c * 1000) / peso_g) : 0;
}

/** Porcentaje con un decimal. */
export function porcentaje(parte, total) {
  return total > 0 ? Math.round((parte / total) * 1000) / 10 : 0;
}
