import { Router } from 'express';
import { VERSION } from '../config.js';
import { versionDb } from '../db/migrar.js';
import { requiere } from '../middleware/auth.js';
import { actualizar, buscarActualizacion, estadoActualizacion } from '../servicios/actualizacion.js';
import { hacerBackup, listarBackups } from '../servicios/backup.js';
import { guardarConfig, leerConfig } from '../servicios/configuracion.js';
import { datosDashboard } from '../servicios/dashboard.js';
import { cambiarModo, reiniciarDemo } from '../servicios/modo.js';
import { entero } from '../utils/validar.js';

/** Dashboard, configuración, backup, auditoría y soporte. */
export default ({ db, config, instancia }) => {
  const r = Router();

  r.get('/dashboard', requiere('admin'), (req, res) =>
    res.json(datosDashboard(db, entero(Number(req.query.dias ?? 7), 'Días', { min: 1, max: 365 }))),
  );

  r.get('/config', requiere('admin'), (_req, res) => res.json(leerConfig(db)));
  r.put('/config', requiere('admin'), (req, res) => res.json(guardarConfig(db, req.body, req.usuario)));

  r.post('/backup', requiere('admin', 'superadmin'), async (_req, res) =>
    res.status(201).json(await hacerBackup(db, config)),
  );

  r.get('/auditoria', requiere('admin', 'superadmin'), (_req, res) =>
    res.json(
      db
        .prepare(
          `SELECT a.*, u.nombre AS usuario FROM auditoria a
           LEFT JOIN usuarios u ON u.id = a.usuario_id ORDER BY a.id DESC LIMIT 100`,
        )
        .all(),
    ),
  );

  r.get('/soporte/estado', requiere('superadmin'), (_req, res) =>
    res.json({
      version: VERSION,
      version_db: versionDb(db),
      version_node: process.version,
      ruta_db: config.rutaDb,
      // El tamaño del archivo no cuenta lo que todavía está en el WAL.
      tamano_db: db.pragma('page_count', { simple: true }) * db.pragma('page_size', { simple: true }),
      integridad: db.pragma('quick_check', { simple: true }),
      demo: config.demo,
      backup_extra: config.dirBackupsExtra,
      backups: listarBackups(config.dirBackups, config),
    }),
  );

  r.post('/modo', requiere('admin', 'superadmin'), (req, res) => {
    cambiarModo(db, config, req.usuario, req.body.demo, instancia.reiniciar);
    res.status(202).json({ ok: true });
  });
  r.post('/demo/reiniciar', requiere('admin', 'superadmin'), (req, res) => {
    reiniciarDemo(db, config, req.usuario);
    res.json({ ok: true });
  });

  r.get('/actualizacion', requiere('admin', 'superadmin'), (_req, res) => res.json(estadoActualizacion()));
  r.post('/actualizacion/buscar', requiere('admin', 'superadmin'), async (req, res) =>
    res.json(await buscarActualizacion(config, req.body.forzar === true)),
  );
  r.post('/actualizacion', requiere('admin', 'superadmin'), async (req, res) =>
    res.status(202).json(await actualizar(db, config, req.usuario)),
  );

  return r;
};
