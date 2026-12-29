import { useCallback, useEffect, useState } from 'react';

async function pedir(metodo, ruta, cuerpo) {
  let res;
  try {
    res = await fetch(`/api${ruta}`, {
      method: metodo,
      headers: { 'Content-Type': 'application/json' },
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
    });
  } catch {
    throw new Error('No hay conexión con el sistema. ¿Está abierta la ventana de Gancho?');
  }
  const datos = await res.json().catch(() => null);
  if (!res.ok) {
    if (['SIN_SESION', 'DEBE_CAMBIAR_PIN'].includes(datos?.codigo)) {
      window.dispatchEvent(new Event('sesion-invalida'));
    }
    throw Object.assign(new Error(datos?.error ?? 'Ocurrió un error inesperado'), { codigo: datos?.codigo });
  }
  return datos;
}

export const api = {
  get: (ruta) => pedir('GET', ruta),
  post: (ruta, cuerpo = {}) => pedir('POST', ruta, cuerpo),
  put: (ruta, cuerpo) => pedir('PUT', ruta, cuerpo),
  borrar: (ruta) => pedir('DELETE', ruta),
};

/** Carga una ruta GET. "datos" es undefined hasta la primera respuesta. */
export function useDatos(ruta) {
  const [estado, setEstado] = useState({ datos: undefined, error: null });
  const [vuelta, setVuelta] = useState(0);

  useEffect(() => {
    let vigente = true;
    api.get(ruta).then(
      (datos) => vigente && setEstado({ datos, error: null }),
      (e) => vigente && setEstado((previo) => ({ ...previo, error: e.message })),
    );
    return () => {
      vigente = false;
    };
  }, [ruta, vuelta]);

  return { ...estado, recargar: useCallback(() => setVuelta((v) => v + 1), []) };
}
