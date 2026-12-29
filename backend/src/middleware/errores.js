import { ErrorApp } from '../utils/errores.js';

// eslint-disable-next-line no-unused-vars -- Express reconoce este middleware por sus 4 parámetros
export function manejarErrores(err, _req, res, _next) {
  if (err instanceof ErrorApp) {
    return res.status(err.status).json({ error: err.message, codigo: err.codigo });
  }
  if (err.type === 'entity.parse.failed' || err.type === 'entity.too.large') {
    return res.status(err.status).json({ error: 'El pedido no es válido' });
  }
  console.error(err);
  res.status(500).json({ error: 'Error interno. No se guardó ningún cambio' });
}
