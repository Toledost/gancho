import { useState } from 'react';
import { api } from '../api/cliente.js';
import { useSesion } from '../context/Sesion.jsx';
import { Aviso, Boton, Formulario, Modal } from './ui.jsx';

/** Franja fija mientras se usa la demo: el riesgo es cargar ventas reales sin darse cuenta. */
export function FranjaDemo() {
  const { demo, usuario } = useSesion();
  const [abierta, setAbierta] = useState(false);
  if (!demo) return null;
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-4 bg-tinta px-4 py-1.5 text-xs font-medium text-white">
      <span>Modo demostración: los datos no son reales</span>
      {usuario.rol !== 'cajero' && (
        <button type="button" onClick={() => setAbierta(true)} className="underline hover:no-underline any-pointer-coarse:py-2">
          Pasar a los datos reales
        </button>
      )}
      {abierta && <ModalModo aDemo={false} onCerrar={() => setAbierta(false)} />}
    </div>
  );
}

/** Para la configuración: entrar a la demo, o dejarla como nueva. */
export function OpcionesDemo() {
  const { demo } = useSesion();
  const [abierta, setAbierta] = useState(false);
  const cerrar = () => setAbierta(false);
  return (
    <>
      <Boton tipo="suave" onClick={() => setAbierta(true)}>
        {demo ? 'Reiniciar la demo' : 'Probar con datos de demostración'}
      </Boton>
      {abierta && !demo && <ModalModo aDemo onCerrar={cerrar} />}
      {abierta && demo && (
        <Modal titulo="Reiniciar la demo" onCerrar={cerrar}>
          <Formulario
            boton="Reiniciar la demo"
            tipoBoton="peligro"
            onCancelar={cerrar}
            onGuardar={async () => {
              await api.post('/demo/reiniciar');
              location.reload();
            }}
          >
            <p className="text-sm text-slate-600">
              Se borra todo lo que cargaste en la demo y vuelven los ejemplos del principio. Los usuarios y sus PIN quedan
              igual. Los datos reales no se tocan.
            </p>
          </Formulario>
        </Modal>
      )}
    </>
  );
}

function ModalModo({ aDemo, onCerrar }) {
  const [cambiando, setCambiando] = useState(false);
  const [error, setError] = useState(null);

  async function cambiar() {
    setCambiando(true);
    setError(null);
    try {
      await api.post('/modo', { demo: aDemo });
      await esperarModo(aDemo);
      location.reload();
    } catch (e) {
      setError(e.message);
      setCambiando(false);
    }
  }

  return (
    <Modal titulo={aDemo ? 'Probar con datos de demostración' : 'Pasar a los datos reales'} onCerrar={() => !cambiando && onCerrar()}>
      <div className="space-y-4 text-sm font-normal text-slate-600">
        {cambiando ? (
          <Aviso tipo="ok">Gancho se está reiniciando. Esta página se recarga sola…</Aviso>
        ) : (
          <>
            {aDemo ? (
              <>
                <p>
                  Vas a ver una carnicería de ejemplo para practicar. Lo que cargues ahí no se mezcla con tus datos, que quedan
                  guardados.
                </p>
                <p>
                  Mientras uses la demo vas a ver una ventana negra: no la cierres, porque se apaga Gancho. Si apagás la PC,
                  después abrilo con el ícono del escritorio.
                </p>
              </>
            ) : (
              <p>A partir de ahora, lo que cargues es de verdad. Lo que hiciste en la demo queda aparte y no se mezcla.</p>
            )}
            <p>
              Gancho se reinicia en unos segundos y hay que volver a entrar. Cada modo tiene sus propios PIN: si es la primera
              vez, el del dueño es <b>0000</b>.
            </p>
            <Aviso>{error}</Aviso>
            <div className="flex justify-end gap-2">
              <Boton tipo="suave" onClick={onCerrar}>
                Cancelar
              </Boton>
              <Boton onClick={cambiar}>{aDemo ? 'Ir a la demo' : 'Pasar a los datos reales'}</Boton>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}

async function esperarModo(demo) {
  const limite = Date.now() + 60_000;
  while (Date.now() < limite) {
    await new Promise((ok) => setTimeout(ok, 1000));
    // Mientras se reinicia es normal que no haya conexión.
    const estado = await api.get('/auth/estado').catch(() => null);
    if (estado?.demo === demo) return;
  }
  throw new Error('Gancho no volvió a abrirse. Abrilo con el ícono del escritorio.');
}
