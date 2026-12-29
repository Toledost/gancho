import { Router } from 'express';
import { VERSION } from '../config.js';
import { borrarCookie, esLocal, leerToken, ponerCookie } from '../middleware/auth.js';
import { leerConfig } from '../servicios/configuracion.js';
import * as usuarios from '../servicios/usuarios.js';
import { ErrorApp } from '../utils/errores.js';

export default ({ db, config }) => {
  const r = Router();

  const iniciar = (res, { token, usuario }) => {
    ponerCookie(res, token);
    res.json({ usuario });
  };

  // Lo único público: alcanza para dibujar la pantalla de ingreso.
  r.get('/estado', (req, res) => {
    const { login_activo, nombre_negocio } = leerConfig(db);
    res.json({
      usuario: req.usuario,
      usuarios: usuarios.usuariosDeMostrador(db),
      nombre_negocio,
      demo: config.demo,
      version: VERSION,
      desarrollo: Boolean(config.desarrollo),
      ingreso_directo: !login_activo && esLocal(req),
    });
  });

  r.post('/pin', (req, res) => iniciar(res, usuarios.loginPin(db, req.body.usuario_id, req.body.pin)));
  r.post('/soporte', (req, res) => iniciar(res, usuarios.loginSoporte(db, req.body.usuario, req.body.password)));

  r.post('/directo', (req, res) => {
    if (leerConfig(db).login_activo || !esLocal(req)) throw new ErrorApp(403, 'Hay que ingresar con PIN');
    iniciar(res, usuarios.loginDirecto(db));
  });

  r.post('/salir', (req, res) => {
    usuarios.cerrarSesion(db, leerToken(req));
    borrarCookie(res);
    res.json({ ok: true });
  });

  r.post('/cambiar-credencial', (req, res) => {
    if (!req.usuario) throw new ErrorApp(401, 'Iniciá sesión', 'SIN_SESION');
    usuarios.cambiarCredencial(db, req.usuario.id, req.body.actual, req.body.nueva);
    res.json({ ok: true });
  });

  return r;
};
