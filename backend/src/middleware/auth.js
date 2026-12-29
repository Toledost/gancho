import { HORAS_SESION, usuarioDeSesion } from '../servicios/usuarios.js';
import { ErrorApp } from '../utils/errores.js';

const COOKIE = 'gancho_sesion';

export function leerToken(req) {
  const par = (req.headers.cookie ?? '').split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`));
  return par?.slice(COOKIE.length + 1);
}

export function ponerCookie(res, token) {
  // Sin "secure": en la red local se usa http.
  res.cookie(COOKIE, token, { httpOnly: true, sameSite: 'strict', maxAge: HORAS_SESION * 3_600_000 });
}

export const borrarCookie = (res) => res.clearCookie(COOKIE, { httpOnly: true, sameSite: 'strict' });

export const cargarUsuario = (db) => (req, _res, next) => {
  req.usuario = usuarioDeSesion(db, leerToken(req));
  next();
};

/** Exige sesión, uno de los roles indicados y que no quede un PIN por cambiar. */
export const requiere = (...roles) => (req, _res, next) => {
  if (!req.usuario) throw new ErrorApp(401, 'Iniciá sesión', 'SIN_SESION');
  if (!roles.includes(req.usuario.rol)) throw new ErrorApp(403, 'No tenés permiso para esto');
  if (req.usuario.debe_cambiar_pin) throw new ErrorApp(403, 'Primero cambiá tu PIN', 'DEBE_CAMBIAR_PIN');
  next();
};

export const esLocal = (req) =>
  ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress);
