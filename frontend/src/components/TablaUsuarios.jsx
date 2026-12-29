import { useState } from 'react';
import { api, useDatos } from '../api/cliente.js';
import { Aviso, Boton, Campo, Formulario, Modal, Tarjeta } from './ui.jsx';

/** La usan el admin (solo ve cajeros) y soporte (ve a todos): el filtro lo hace la API. */
export default function TablaUsuarios({ titulo, permiteAdmin = false }) {
  const { datos: usuarios, error, recargar } = useDatos('/usuarios');
  const [abierto, setAbierto] = useState(null); // { modo, usuario }
  const cerrar = () => setAbierto(null);
  const listo = () => {
    cerrar();
    recargar();
  };
  const u = abierto?.usuario;
  const esClave = u?.rol === 'superadmin';

  return (
    <Tarjeta titulo={titulo} accion={<Boton onClick={() => setAbierto({ modo: 'nuevo' })}>Agregar</Boton>}>
      <Aviso>{error}</Aviso>
      {usuarios?.length === 0 && <p className="text-sm text-slate-500">Todavía no hay empleados cargados.</p>}
      <ul className="divide-y divide-slate-100">
        {usuarios?.map((x) => (
          <li key={x.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <span className={x.activo ? 'font-medium' : 'text-slate-400 line-through'}>
              {x.nombre} <small className="font-normal text-slate-500">{x.rol}</small>
            </span>
            <span className="flex gap-4">
              <Boton tipo="enlace" onClick={() => setAbierto({ modo: 'editar', usuario: x })}>
                Editar
              </Boton>
              <Boton tipo="enlace" onClick={() => setAbierto({ modo: 'reset', usuario: x })}>
                {x.rol === 'superadmin' ? 'Resetear clave' : 'Resetear PIN'}
              </Boton>
            </span>
          </li>
        ))}
      </ul>

      {abierto?.modo === 'nuevo' && (
        <Modal titulo="Nuevo usuario" onCerrar={cerrar}>
          <Formulario onCancelar={cerrar} onGuardar={(d) => api.post('/usuarios', d).then(listo)}>
            <Campo etiqueta="Nombre" name="nombre" required autoFocus />
            {permiteAdmin && (
              <Campo etiqueta="Rol">
                <select name="rol" className="campo">
                  <option value="cajero">Cajero</option>
                  <option value="admin">Dueño (admin)</option>
                </select>
              </Campo>
            )}
            <Campo
              etiqueta="PIN temporal"
              name="pin"
              inputMode="numeric"
              pattern="\d{4}"
              maxLength={4}
              required
              ayuda="4 números. Lo va a tener que cambiar al entrar."
            />
          </Formulario>
        </Modal>
      )}
      {abierto?.modo === 'editar' && (
        <Modal titulo={`Editar a ${u.nombre}`} onCerrar={cerrar}>
          <Formulario
            onCancelar={cerrar}
            onGuardar={(d) => api.put(`/usuarios/${u.id}`, { nombre: d.nombre, activo: d.activo === 'on' }).then(listo)}
          >
            <Campo etiqueta="Nombre" name="nombre" defaultValue={u.nombre} required autoFocus />
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="activo" defaultChecked={Boolean(u.activo)} className="size-4 accent-azul" />
              Activo (puede ingresar)
            </label>
          </Formulario>
        </Modal>
      )}
      {abierto?.modo === 'reset' && (
        <Modal titulo={`Resetear ${esClave ? 'clave' : 'PIN'} de ${u.nombre}`} onCerrar={cerrar}>
          <Formulario onCancelar={cerrar} onGuardar={(d) => api.post(`/usuarios/${u.id}/reset`, d).then(listo)}>
            <Campo
              etiqueta={esClave ? 'Contraseña temporal' : 'PIN temporal'}
              name="nueva"
              required
              autoFocus
              {...(esClave ? { minLength: 8 } : { inputMode: 'numeric', pattern: '\\d{4}', maxLength: 4 })}
              ayuda="Se cierran sus sesiones abiertas y va a tener que cambiarlo al entrar."
            />
          </Formulario>
        </Modal>
      )}
    </Tarjeta>
  );
}
