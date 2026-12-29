import { createHash, randomBytes } from 'node:crypto';
import { ErrorApp } from '../utils/errores.js';
import { ahora, enMinutos } from '../utils/fechas.js';
import { coincide, hashear } from '../utils/hash.js';
import * as validar from '../utils/validar.js';
import { auditar } from './auditoria.js';

const MAX_INTENTOS = 5;
const MINUTOS_BLOQUEO = 5;
export const HORAS_SESION = 12;

const hashToken = (token) => createHash('sha256').update(token).digest('hex');
const publico = ({ id, nombre, rol, debe_cambiar_pin }) => ({ id, nombre, rol, debe_cambiar_pin });

// ---------- Sesiones ----------

export function crearSesion(db, usuario) {
  const token = randomBytes(32).toString('hex');
  db.prepare('DELETE FROM sesiones WHERE expira_en < ?').run(ahora());
  db.prepare('INSERT INTO sesiones (token_hash, usuario_id, expira_en) VALUES (?, ?, ?)').run(
    hashToken(token),
    usuario.id,
    enMinutos(HORAS_SESION * 60),
  );
  return { token, usuario: publico(usuario) };
}

export function usuarioDeSesion(db, token) {
  if (!token) return null;
  const usuario = db
    .prepare(
      `SELECT u.* FROM sesiones s JOIN usuarios u ON u.id = s.usuario_id
       WHERE s.token_hash = ? AND s.expira_en > ? AND u.activo = 1`,
    )
    .get(hashToken(token), ahora());
  return usuario ? publico(usuario) : null;
}

export function cerrarSesion(db, token) {
  if (token) db.prepare('DELETE FROM sesiones WHERE token_hash = ?').run(hashToken(token));
}

// ---------- Login ----------

function verificar(db, usuario, secreto, hash) {
  if (usuario.bloqueado_hasta && usuario.bloqueado_hasta > ahora()) {
    throw new ErrorApp(429, `Demasiados intentos. Probá de nuevo a las ${usuario.bloqueado_hasta.slice(11, 16)}`);
  }
  if (typeof secreto === 'string' && hash && coincide(secreto, hash)) {
    db.prepare('UPDATE usuarios SET intentos_fallidos = 0, bloqueado_hasta = NULL WHERE id = ?').run(usuario.id);
    return;
  }
  const intentos = usuario.intentos_fallidos + 1;
  const bloquear = intentos >= MAX_INTENTOS;
  db.prepare('UPDATE usuarios SET intentos_fallidos = ?, bloqueado_hasta = ? WHERE id = ?').run(
    bloquear ? 0 : intentos,
    bloquear ? enMinutos(MINUTOS_BLOQUEO) : null,
    usuario.id,
  );
  if (bloquear) auditar(db, null, 'bloqueo_por_intentos', 'usuarios', usuario.id);
  throw new ErrorApp(401, usuario.rol === 'superadmin' ? 'Usuario o contraseña incorrectos' : 'PIN incorrecto');
}

export function usuariosDeMostrador(db) {
  return db
    .prepare("SELECT id, nombre, rol FROM usuarios WHERE activo = 1 AND rol <> 'superadmin' ORDER BY rol, nombre")
    .all();
}

export function loginPin(db, usuario_id, pin) {
  const usuario = db
    .prepare("SELECT * FROM usuarios WHERE id = ? AND activo = 1 AND rol <> 'superadmin'")
    .get(validar.id(usuario_id));
  if (!usuario) throw new ErrorApp(401, 'PIN incorrecto');
  verificar(db, usuario, pin, usuario.pin_hash);
  return crearSesion(db, usuario);
}

export function loginSoporte(db, nombre, password) {
  const usuario = db
    .prepare("SELECT * FROM usuarios WHERE usuario = ? AND activo = 1 AND rol = 'superadmin'")
    .get(typeof nombre === 'string' ? nombre.trim() : '');
  if (!usuario) throw new ErrorApp(401, 'Usuario o contraseña incorrectos');
  verificar(db, usuario, password, usuario.password_hash);
  return crearSesion(db, usuario);
}

/** Modo sin login: entra como el dueño. La ruta ya verificó que el pedido es de esta PC. */
export function loginDirecto(db) {
  const admin = db.prepare("SELECT * FROM usuarios WHERE rol = 'admin' AND activo = 1 ORDER BY id").get();
  if (!admin) throw new ErrorApp(409, 'No hay un administrador activo');
  return crearSesion(db, admin);
}

function guardarCredencial(db, usuario, nueva, debeCambiar) {
  const columna = usuario.rol === 'superadmin' ? 'password_hash' : 'pin_hash';
  db.prepare(
    `UPDATE usuarios SET ${columna} = ?, debe_cambiar_pin = ?, intentos_fallidos = 0, bloqueado_hasta = NULL
     WHERE id = ?`,
  ).run(hashear(nueva), debeCambiar, usuario.id);
}

const validarCredencial = (usuario, valor) =>
  usuario.rol === 'superadmin' ? validar.password(valor) : validar.pin(valor);

/** Cambio hecho por la propia persona (PIN, o contraseña si es superadmin). */
export function cambiarCredencial(db, id, actual, nueva) {
  const usuario = db.prepare('SELECT * FROM usuarios WHERE id = ?').get(id);
  verificar(db, usuario, actual, usuario.pin_hash ?? usuario.password_hash);
  validarCredencial(usuario, nueva);
  if (nueva === actual) throw new ErrorApp(400, 'Tiene que ser distinto del actual');
  if (nueva === '0000') throw new ErrorApp(400, 'Elegí un PIN distinto de 0000');
  guardarCredencial(db, usuario, nueva, 0);
}

// ---------- Gestión ----------

/** El superadmin gestiona a todos; el admin, solo a cajeros. */
function obtenerGestionable(db, actor, id) {
  const usuario = db.prepare('SELECT * FROM usuarios WHERE id = ?').get(id);
  if (!usuario || (actor.rol !== 'superadmin' && usuario.rol !== 'cajero')) {
    throw new ErrorApp(404, 'El usuario no existe');
  }
  return usuario;
}

export function listarUsuarios(db, actor) {
  return db
    .prepare(
      `SELECT id, nombre, usuario, rol, activo, debe_cambiar_pin, bloqueado_hasta, creado_en FROM usuarios
       ${actor.rol === 'superadmin' ? '' : "WHERE rol = 'cajero'"} ORDER BY activo DESC, rol, nombre`,
    )
    .all();
}

export function crearUsuario(db, actor, datos) {
  const rol = validar.opcion(datos.rol ?? 'cajero', 'Rol', actor.rol === 'superadmin' ? ['cajero', 'admin'] : ['cajero']);
  const nombre = validar.texto(datos.nombre, 'Nombre', { max: 40 });
  const { lastInsertRowid } = db
    .prepare('INSERT INTO usuarios (nombre, rol, pin_hash, debe_cambiar_pin) VALUES (?, ?, ?, 1)')
    .run(nombre, rol, hashear(validar.pin(datos.pin)));
  auditar(db, actor, 'alta_usuario', 'usuarios', Number(lastInsertRowid), { nombre, rol });
  return { id: Number(lastInsertRowid), nombre, rol };
}

export function editarUsuario(db, actor, id, datos) {
  db.transaction(() => {
    const previo = obtenerGestionable(db, actor, id);
    const nombre = validar.texto(datos.nombre ?? previo.nombre, 'Nombre', { max: 40 });
    const activo = datos.activo === undefined ? previo.activo : datos.activo ? 1 : 0;
    if (previo.activo && !activo) {
      const otros = db
        .prepare('SELECT COUNT(*) FROM usuarios WHERE rol = ? AND activo = 1 AND id <> ?')
        .pluck()
        .get(previo.rol, id);
      if (previo.rol !== 'cajero' && !otros) throw new ErrorApp(409, `No se puede desactivar al único ${previo.rol}`);
      db.prepare('DELETE FROM sesiones WHERE usuario_id = ?').run(id);
    }
    db.prepare('UPDATE usuarios SET nombre = ?, activo = ? WHERE id = ?').run(nombre, activo, id);
    auditar(db, actor, 'edicion_usuario', 'usuarios', id, {
      nombre: [previo.nombre, nombre],
      activo: [previo.activo, activo],
    });
  })();
}

/** La credencial nueva es temporal: la persona debe cambiarla al entrar. */
export function resetearCredencial(db, actor, id, nueva) {
  db.transaction(() => {
    const usuario = obtenerGestionable(db, actor, id);
    guardarCredencial(db, usuario, validarCredencial(usuario, nueva), 1);
    db.prepare('DELETE FROM sesiones WHERE usuario_id = ?').run(id);
    auditar(db, actor, 'reset_credencial', 'usuarios', id, { nombre: usuario.nombre });
  })();
}
