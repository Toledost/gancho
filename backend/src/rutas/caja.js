import { Router } from 'express';
import { requiere } from '../middleware/auth.js';
import { backupSilencioso } from '../servicios/backup.js';
import * as caja from '../servicios/caja.js';

export default ({ db, config }) => {
  const r = Router();
  const todos = requiere('admin', 'cajero');

  r.get('/actual', todos, (_req, res) => {
    const turno = caja.turnoAbierto(db);
    res.json(turno ? caja.resumenTurno(db, turno) : null);
  });
  r.post('/abrir', todos, (req, res) =>
    res.status(201).json(caja.abrirTurno(db, req.body.monto_inicial_c, req.usuario)),
  );
  r.post('/movimientos', todos, (req, res) => res.status(201).json(caja.moverCaja(db, req.body, req.usuario)));
  r.post('/cerrar', todos, (req, res) => {
    const cierre = caja.cerrarTurno(db, req.body.efectivo_contado_c, req.usuario);
    backupSilencioso(db, config);
    res.json(cierre);
  });
  r.get('/turnos', requiere('admin'), (_req, res) => res.json(caja.listarTurnos(db)));

  return r;
};
