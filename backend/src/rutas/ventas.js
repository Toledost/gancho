import { Router } from 'express';
import { requiere } from '../middleware/auth.js';
import * as ventas from '../servicios/ventas.js';
import { fechaLocal } from '../utils/fechas.js';
import { fecha, id } from '../utils/validar.js';

export default ({ db }) => {
  const r = Router();

  r.get('/', requiere('admin', 'cajero'), (req, res) => {
    const desde = fecha(req.query.desde ?? fechaLocal(), 'Desde');
    const hasta = fecha(req.query.hasta ?? fechaLocal(), 'Hasta');
    res.json(ventas.listarVentas(db, req.usuario, desde, hasta));
  });
  r.post('/', requiere('admin', 'cajero'), (req, res) =>
    res.status(201).json(ventas.crearVenta(db, req.body, req.usuario)),
  );
  r.post('/:id/anular', requiere('admin'), (req, res) => {
    ventas.anularVenta(db, id(req.params.id), req.body.motivo, req.usuario);
    res.json({ ok: true });
  });

  return r;
};
