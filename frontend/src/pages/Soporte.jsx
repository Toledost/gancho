import { useState } from 'react';
import { api, useDatos } from '../api/cliente.js';
import { VersionInstalada } from '../components/Actualizacion.jsx';
import { OpcionesDemo } from '../components/ModoDemo.jsx';
import TablaUsuarios from '../components/TablaUsuarios.jsx';
import { Aviso, Boton, Campo, Formulario, Tarjeta } from '../components/ui.jsx';
import { useSesion } from '../context/Sesion.jsx';
import { fechaHora } from '../utils/formato.js';

export function LoginSoporte() {
  const { actualizar } = useSesion();
  return (
    <main className="mx-auto max-w-md px-4 py-16">
      <Tarjeta titulo="Soporte">
        <Formulario boton="Ingresar" onGuardar={(d) => api.post('/auth/soporte', d).then(actualizar)}>
          <Campo etiqueta="Usuario" name="usuario" required autoFocus />
          <Campo etiqueta="Contraseña" name="password" type="password" required />
        </Formulario>
      </Tarjeta>
    </main>
  );
}

export default function Soporte() {
  const { datos: e, error, recargar } = useDatos('/soporte/estado');
  const { datos: auditoria } = useDatos('/auditoria');
  const [mensaje, setMensaje] = useState(null);

  async function respaldar() {
    try {
      const { archivo, aviso } = await api.post('/backup');
      setMensaje(aviso ? { tipo: 'alerta', texto: aviso } : { tipo: 'ok', texto: `Copia guardada: ${archivo}` });
      recargar();
    } catch (err) {
      setMensaje({ tipo: 'error', texto: err.message });
    }
  }

  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
      <Tarjeta titulo="Base de datos" accion={<Boton onClick={respaldar}>Hacer backup</Boton>}>
        <Aviso>{error}</Aviso>
        {mensaje && <Aviso tipo={mensaje.tipo}>{mensaje.texto}</Aviso>}
        {e && (
          <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
            {[
              ['Versión de la base', e.version_db],
              ['Integridad', e.integridad],
              ['Tamaño', `${Math.round(e.tamano_db / 1024)} KB`],
              ['Archivo', e.ruta_db],
              ['Node', e.version_node],
              ['Segunda carpeta', e.backup_extra ?? 'Sin configurar'],
              ['Backups', e.backups.length],
              ['Último', e.backups[0] ?? 'Ninguno'],
            ].map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-slate-500">{k}</dt>
                <dd className="font-medium break-all">{v}</dd>
              </div>
            ))}
          </dl>
        )}
        <hr className="my-5 border-slate-100" />
        <VersionInstalada />
        <div className="mt-4">
          <OpcionesDemo />
        </div>
      </Tarjeta>
      <TablaUsuarios titulo="Usuarios" permiteAdmin />
      <Tarjeta titulo="Auditoría" className="lg:col-span-2">
        <div className="max-h-96 overflow-auto">
          <table className="tabla">
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Usuario</th>
                <th>Acción</th>
                <th>Detalle</th>
              </tr>
            </thead>
            <tbody>
              {auditoria?.map((a) => (
                <tr key={a.id}>
                  <td className="whitespace-nowrap">{fechaHora(a.fecha)}</td>
                  <td>{a.usuario ?? 'Sistema'}</td>
                  <td className="whitespace-nowrap">{a.accion.replaceAll('_', ' ')}</td>
                  <td className="text-xs break-all text-slate-500">{a.detalle}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {auditoria?.length === 0 && <p className="text-sm text-slate-500">Sin registros todavía.</p>}
      </Tarjeta>
    </div>
  );
}
