import { Router } from 'express';
import { requiere } from '../middleware/auth.js';
import * as usuarios from '../servicios/usuarios.js';
import { id } from '../utils/validar.js';

export default ({ db }) => {
  const r = Router();
  r.use(requiere('admin', 'superadmin'));

  r.get('/', (req, res) => res.json(usuarios.listarUsuarios(db, req.usuario)));
  r.post('/', (req, res) => res.status(201).json(usuarios.crearUsuario(db, req.usuario, req.body)));
  r.put('/:id', (req, res) => {
    usuarios.editarUsuario(db, req.usuario, id(req.params.id), req.body);
    res.json({ ok: true });
  });
  r.delete('/:id', (req, res) => {
    usuarios.editarUsuario(db, req.usuario, id(req.params.id), { activo: false });
    res.json({ ok: true });
  });
  r.post('/:id/reset', (req, res) => {
    usuarios.resetearCredencial(db, req.usuario, id(req.params.id), req.body.nueva);
    res.json({ ok: true });
  });

  return r;
};
