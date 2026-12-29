import { Router } from 'express';
import { requiere } from '../middleware/auth.js';
import * as desposte from '../servicios/desposte.js';
import { id } from '../utils/validar.js';

export default ({ db }) => {
  const r = Router();
  r.use(requiere('admin'));

  r.get('/', (_req, res) =>
    res.json({ medias: desposte.listarMedias(db), siguiente_numero: desposte.siguienteNumero(db) }),
  );
  r.get('/:id', (req, res) => res.json(desposte.obtenerMedia(db, id(req.params.id))));
  r.post('/', (req, res) => res.status(201).json(desposte.crearMediaRes(db, req.body)));
  r.put('/:id', (req, res) => res.json(desposte.editarMediaRes(db, id(req.params.id), req.body, req.usuario)));
  r.delete('/:id', (req, res) => {
    desposte.anularMediaRes(db, id(req.params.id), req.usuario);
    res.json({ ok: true });
  });
  r.put('/:id/desposte', (req, res) =>
    res.json(desposte.guardarDesposte(db, id(req.params.id), req.body.items, req.usuario)),
  );

  return r;
};
