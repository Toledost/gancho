import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/cliente.js';
import { Aviso, Boton, Modal } from './ui.jsx';

const ESPERA_MAXIMA = 15 * 60 * 1000;

/** Avisa arriba de todo si hay una versión nueva, y deja actualizar. Solo dueño y soporte. */
export function useActualizacion(habilitada) {
  const [nueva, setNueva] = useState(null);
  const [abierta, setAbierta] = useState(false);
  const [mensaje, setMensaje] = useState(null);
  const [buscando, setBuscando] = useState(false);

  // Al entrar se busca en silencio: sin internet Gancho funciona igual y no molesta.
  useEffect(() => {
    if (!habilitada) return;
    api.post('/actualizacion/buscar').then((r) => setNueva(r.nueva), () => {});
  }, [habilitada]);

  async function buscar() {
    setBuscando(true);
    setMensaje(null);
    try {
      const r = await api.post('/actualizacion/buscar', { forzar: true });
      setNueva(r.nueva);
      if (r.nueva) setAbierta(true);
      else setMensaje('Ya tenés la última versión.');
    } catch (e) {
      setMensaje(e.message);
    } finally {
      setBuscando(false);
    }
  }

  const cerrar = useCallback(() => setAbierta(false), []);
  if (!habilitada) return {};
  return {
    aviso: (
      <>
        {nueva && (
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 bg-blue-50 px-4 py-2 text-sm">
            <span>Hay una versión nueva de Gancho ({nueva}).</span>
            <Boton tipo="enlace" onClick={() => setAbierta(true)}>
              Actualizar
            </Boton>
          </div>
        )}
        {abierta && <ModalActualizar nueva={nueva} onCerrar={cerrar} />}
      </>
    ),
    boton: (
      <div className="mt-1" role="status">
        <Boton tipo="enlace" onClick={buscar} disabled={buscando}>
          {buscando ? 'Buscando…' : 'Buscar actualizaciones'}
        </Boton>
        {mensaje && <p>{mensaje}</p>}
      </div>
    ),
  };
}

function ModalActualizar({ nueva, onCerrar }) {
  const [fase, setFase] = useState(null); // null | 'preparando' | 'instalando'
  const [error, setError] = useState(null);

  async function empezar() {
    setError(null);
    setFase('preparando');
    try {
      const { version } = await api.post('/actualizacion');
      await seguir(version, setFase);
      location.reload();
    } catch (e) {
      setError(e.message);
      setFase(null);
    }
  }

  return (
    <Modal titulo={`Actualizar a la versión ${nueva}`} onCerrar={() => !fase && onCerrar()}>
      {fase ? (
        <Aviso tipo="ok">
          {fase === 'preparando'
            ? 'Descargando y preparando la versión nueva. Puede tardar unos minutos…'
            : 'Instalando. Gancho se reinicia y esta página se recarga sola…'}
        </Aviso>
      ) : (
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            Tarda unos minutos y al final Gancho se reinicia solo. Los datos se conservan y antes se hace un backup. Si hay
            una venta sin cobrar, en esta PC o en otra, terminala primero.
          </p>
          <Aviso>{error}</Aviso>
          <div className="flex justify-end gap-2">
            <Boton tipo="suave" onClick={onCerrar}>
              Ahora no
            </Boton>
            <Boton onClick={empezar}>Actualizar ahora</Boton>
          </div>
        </div>
      )}
    </Modal>
  );
}

/** Espera hasta que responda la versión nueva. Mientras se instala, es normal que no haya conexión. */
async function seguir(versionAnterior, setFase) {
  const limite = Date.now() + ESPERA_MAXIMA;
  let reiniciando = false;
  while (Date.now() < limite) {
    await new Promise((ok) => setTimeout(ok, 2000));
    let e;
    try {
      e = await api.get('/actualizacion');
    } catch (err) {
      if (err.codigo) throw err;
      reiniciando = true;
      setFase('instalando');
      continue;
    }
    if (e.version !== versionAnterior) return;
    if (e.error) throw new Error(e.error);
    if (e.fase) setFase(e.fase);
    else if (reiniciando) break;
  }
  throw new Error('No se pudo completar la actualización. Abrí Gancho con el ícono del escritorio y avisá a soporte.');
}
