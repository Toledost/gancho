import { Router } from 'express';
import { requiere } from '../middleware/auth.js';
import * as cortes from '../servicios/cortes.js';
import { id } from '../utils/validar.js';

export default ({ db }) => {
  const r = Router();
  const admin = requiere('admin');

  r.get('/', requiere('admin', 'cajero'), (req, res) => {
    const inactivos = req.usuario.rol === 'admin' && req.query.inactivos === '1';
    res.json(cortes.listarCortes(db, { usuario: req.usuario, inactivos }));
  });
  r.post('/', admin, (req, res) => res.status(201).json(cortes.crearCorte(db, req.body, req.usuario)));
  r.put('/:id', admin, (req, res) => res.json(cortes.editarCorte(db, id(req.params.id), req.body, req.usuario)));
  r.delete('/:id', admin, (req, res) => {
    cortes.desactivarCorte(db, id(req.params.id), req.usuario);
    res.json({ ok: true });
  });
  r.post('/:id/ajuste', admin, (req, res) =>
    res.json(cortes.ajustarStock(db, id(req.params.id), req.body, req.usuario)),
  );
  r.post('/:id/compra', admin, (req, res) =>
    res.json(cortes.registrarCompra(db, id(req.params.id), req.body, req.usuario)),
  );
  r.get('/:id/movimientos', admin, (req, res) => res.json(cortes.movimientosDeCorte(db, id(req.params.id))));

  return r;
};
