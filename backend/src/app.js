import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { cargarUsuario, esLocal } from './middleware/auth.js';
import { manejarErrores } from './middleware/errores.js';
import auth from './rutas/auth.js';
import caja from './rutas/caja.js';
import cortes from './rutas/cortes.js';
import mediasReses from './rutas/mediasReses.js';
import sistema from './rutas/sistema.js';
import usuarios from './rutas/usuarios.js';
import ventas from './rutas/ventas.js';
import { ErrorApp } from './utils/errores.js';

export function crearApp(ctx) {
  const app = express();
  app.disable('x-powered-by');

  const api = express.Router();
  // Solo para lanzar.js: reconocer y apagar este servidor con la clave de data/gancho.json.
  api.all('/instancia', (req, res) => {
    const clave = ctx.instancia?.clave;
    if (!clave || !esLocal(req) || req.get('x-gancho-clave') !== clave) {
      throw new ErrorApp(403, 'No tenés permiso para esto');
    }
    if (req.method === 'DELETE') res.on('finish', () => setImmediate(ctx.instancia.apagar));
    res.json({ ok: true });
  });
  api.use(express.json({ limit: '200kb' }));
  api.use((req, _res, next) => {
    req.body ??= {}; // Express 5 deja body sin definir si no llega JSON
    next();
  });
  api.use(cargarUsuario(ctx.db));
  api.use('/auth', auth(ctx));
  api.use('/usuarios', usuarios(ctx));
  api.use('/cortes', cortes(ctx));
  api.use('/medias-reses', mediasReses(ctx));
  api.use('/ventas', ventas(ctx));
  api.use('/caja', caja(ctx));
  api.use(sistema(ctx));
  api.use(() => {
    throw new ErrorApp(404, 'Esa ruta no existe');
  });
  app.use('/api', api);

  const index = path.join(ctx.config.dirFrontend, 'index.html');
  app.use(express.static(ctx.config.dirFrontend));
  app.get('/{*ruta}', (_req, res) => {
    if (fs.existsSync(index)) return res.sendFile(index);
    res.status(503).send('Falta compilar la interfaz: ejecutá "npm run build".');
  });

  app.use(manejarErrores);
  return app;
}
