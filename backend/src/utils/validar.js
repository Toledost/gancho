import { ErrorApp } from './errores.js';

const MAXIMO = 1_000_000_000_000;

export function entero(valor, nombre, { min = 0, max = MAXIMO } = {}) {
  if (!Number.isInteger(valor)) throw new ErrorApp(400, `${nombre}: falta o no es un número válido`);
  if (valor < min) throw new ErrorApp(400, `${nombre}: el mínimo es ${min}`);
  if (valor > max) throw new ErrorApp(400, `${nombre}: el valor es demasiado grande`);
  return valor;
}

export function texto(valor, nombre, { max = 120, opcional = false } = {}) {
  const limpio = typeof valor === 'string' ? valor.trim() : '';
  if (!limpio && !opcional) throw new ErrorApp(400, `${nombre}: es obligatorio`);
  if (limpio.length > max) throw new ErrorApp(400, `${nombre}: máximo ${max} caracteres`);
  return limpio;
}

export function opcion(valor, nombre, opciones) {
  if (!opciones.includes(valor)) throw new ErrorApp(400, `${nombre}: debe ser ${opciones.join(', ')}`);
  return valor;
}

export function fecha(valor, nombre) {
  const valida =
    typeof valor === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(valor) &&
    !Number.isNaN(Date.parse(valor)) &&
    new Date(valor).toISOString().startsWith(valor);
  if (!valida) throw new ErrorApp(400, `${nombre}: fecha inválida`);
  return valor;
}

export function lista(valor, nombre) {
  if (!Array.isArray(valor) || !valor.length) throw new ErrorApp(400, `${nombre}: agregá al menos uno`);
  if (valor.length > 200) throw new ErrorApp(400, `${nombre}: demasiados renglones`);
  if (valor.some((v) => !v || typeof v !== 'object')) throw new ErrorApp(400, `${nombre}: formato inválido`);
  return valor;
}

export function pin(valor) {
  if (typeof valor !== 'string' || !/^\d{4}$/.test(valor)) {
    throw new ErrorApp(400, 'El PIN debe tener 4 dígitos');
  }
  return valor;
}

export function password(valor) {
  // bcrypt ignora lo que pase de 72 bytes.
  if (typeof valor !== 'string' || valor.length < 8 || Buffer.byteLength(valor) > 72) {
    throw new ErrorApp(400, 'La contraseña debe tener entre 8 y 72 caracteres');
  }
  return valor;
}

export const id = (valor) => entero(Number(valor), 'id', { min: 1 });
