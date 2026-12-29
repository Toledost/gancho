import { createContext, use, useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api/cliente.js';

const Contexto = createContext(null);
export const useSesion = () => use(Contexto);

export function ProveedorSesion({ children }) {
  const [estado, setEstado] = useState(null);
  const [error, setError] = useState(null);
  const intentoDirecto = useRef(false);

  const actualizar = useCallback(async () => {
    try {
      let e = await api.get('/auth/estado');
      // Sin login configurado se entra solo, una vez: después de "Salir" se muestra la pantalla.
      if (!e.usuario && e.ingreso_directo && !intentoDirecto.current && location.pathname !== '/soporte') {
        intentoDirecto.current = true;
        await api.post('/auth/directo');
        e = await api.get('/auth/estado');
      }
      setEstado(e);
      setError(null);
    } catch (e) {
      setError(e.message);
    }
  }, []);

  useEffect(() => {
    actualizar();
    window.addEventListener('sesion-invalida', actualizar);
    return () => window.removeEventListener('sesion-invalida', actualizar);
  }, [actualizar]);

  const salir = async () => {
    intentoDirecto.current = true;
    await api.post('/auth/salir');
    await actualizar();
  };

  if (!estado) {
    return (
      <p className="p-10 text-center text-slate-500" role="status">
        {error ?? 'Cargando…'}
      </p>
    );
  }
  return <Contexto value={{ ...estado, actualizar, salir }}>{children}</Contexto>;
}
