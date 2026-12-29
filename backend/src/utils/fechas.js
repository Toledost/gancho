// Todo se guarda en hora local: con UTC, una venta de las 21:30 en Argentina
// caería en el día siguiente.
const dos = (n) => String(n).padStart(2, '0');

export function fechaLocal(d = new Date()) {
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
}

export function fechaHora(d = new Date()) {
  return `${fechaLocal(d)} ${dos(d.getHours())}:${dos(d.getMinutes())}:${dos(d.getSeconds())}`;
}

export const ahora = () => fechaHora();

export function fechaHaceDias(dias) {
  const d = new Date();
  d.setDate(d.getDate() - dias);
  return fechaLocal(d);
}

export const enMinutos = (min) => fechaHora(new Date(Date.now() + min * 60_000));
