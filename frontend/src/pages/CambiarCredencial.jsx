import { api } from '../api/cliente.js';
import Firma from '../components/Firma.jsx';
import { Boton, Campo, Formulario, Tarjeta } from '../components/ui.jsx';
import { useSesion } from '../context/Sesion.jsx';

export default function CambiarCredencial() {
  const { usuario, actualizar, salir } = useSesion();
  const esClave = usuario.rol === 'superadmin';
  const nombre = esClave ? 'contraseña' : 'PIN';
  const reglas = esClave
    ? { type: 'password', minLength: 8 }
    : { type: 'password', inputMode: 'numeric', pattern: '\\d{4}', maxLength: 4 };

  async function guardar({ actual, nueva, repetida }) {
    if (nueva !== repetida) throw new Error('Los dos valores nuevos no coinciden');
    await api.post('/auth/cambiar-credencial', { actual, nueva });
    await actualizar();
  }

  return (
    <main className="mx-auto max-w-md px-4 py-16">
      <Tarjeta titulo={`Elegí tu ${nombre}`}>
        <p className="mb-5 text-sm text-slate-600">
          Hola {usuario.nombre}. Estás usando un {esClave ? 'acceso' : 'PIN'} temporal: cambialo para continuar.
        </p>
        <Formulario onGuardar={guardar} boton="Cambiar y entrar">
          <Campo etiqueta="Actual" name="actual" type="password" required autoFocus />
          <Campo etiqueta={esClave ? 'Nueva (mínimo 8 caracteres)' : 'Nuevo (4 números)'} name="nueva" required {...reglas} />
          <Campo etiqueta="Repetir" name="repetida" required {...reglas} />
        </Formulario>
        <Boton tipo="enlace" onClick={salir} className="mt-4">
          Salir
        </Boton>
      </Tarjeta>
      <Firma />
    </main>
  );
}
