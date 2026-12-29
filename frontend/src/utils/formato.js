// La API trabaja en gramos y centavos enteros. La conversión se hace solo acá.

const numero = (min, max) => new Intl.NumberFormat('es-AR', { minimumFractionDigits: min, maximumFractionDigits: max });
const KG = numero(1, 3);
const PESOS = numero(0, 0);
const PESOS_CENTAVOS = numero(2, 2);
const PCT = numero(1, 1);

export const kg = (g) => `${KG.format(g / 1000)} kg`;
export const cantidad = (n, unidad) => (unidad === 'kg' ? kg(n) : `${n} u.`);
// Espacio fijo: que el "$" no quede solo al final de un renglón.
export const pesos = (c) =>
  `${c < 0 ? '-' : ''}$\u00a0${(c % 100 ? PESOS_CENTAVOS : PESOS).format(Math.abs(c) / 100)}`;
export const pct = (n) => `${PCT.format(n)} %`;

/** '2026-03-05 14:20:00' → '05/03 14:20' */
export const fechaHora = (t) => (t ? `${t.slice(8, 10)}/${t.slice(5, 7)} ${t.slice(11, 16)}` : '');
export const fecha = (t) => (t ? t.slice(0, 10).split('-').reverse().join('/') : '');

export function hoy() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

function aEntero(texto, factor) {
  if (!/^\d+(\.\d+)?$/.test(texto)) return NaN;
  return Math.round(Number(texto) * factor);
}

/** En kilos, tanto la coma como el punto son decimales: "1,250" y "1.250" son 1.250 g. */
export function leerKg(texto) {
  return aEntero(String(texto).trim().replace(',', '.'), 1000);
}

/** En pesos, un punto seguido de tres cifras separa miles: "5.000" son cinco mil. */
export function leerPesos(texto) {
  const limpio = String(texto)
    .replace(/[$\s]/g, '')
    .replace(/\.(?=\d{3}(\D|$))/g, '')
    .replace(',', '.');
  return aEntero(limpio, 100);
}

export const leerCantidad = (texto, unidad) => (unidad === 'kg' ? leerKg(texto) : aEntero(String(texto).trim(), 1));

// Valores iniciales para los inputs.
export const kgParaInput = (g) => (g ? String(g / 1000).replace('.', ',') : '');
export const pesosParaInput = (c) => (c ? String(c / 100).replace('.', ',') : '');
export const cantidadParaInput = (n, unidad) => (unidad === 'kg' ? kgParaInput(n) : String(n));

/** Mismo cálculo que backend/src/utils/unidades.js. */
export const importe = (unidad, precio_c, n) =>
  unidad === 'kg' ? Math.round((precio_c * n) / 1000) : precio_c * n;
