import { useEffect, useRef, useState } from 'react';

export function Tarjeta({ titulo, accion, className = '', children }) {
  return (
    <section className={`rounded-3xl border border-slate-200 bg-white p-6 shadow-sm ${className}`}>
      {(titulo || accion) && (
        <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-bold tracking-wide uppercase">{titulo}</h2>
          {accion}
        </header>
      )}
      {children}
    </section>
  );
}

const ESTILOS = {
  primario: 'bg-azul text-white hover:bg-azul-claro',
  suave: 'bg-slate-100 text-tinta hover:bg-slate-200',
  peligro: 'bg-red-600 text-white hover:bg-red-700',
  enlace: 'text-azul hover:underline',
  enlacePeligro: 'text-red-600 hover:underline',
};

export function Boton({ tipo = 'primario', className = '', ...props }) {
  const tamano = tipo.startsWith('enlace') ? 'text-sm font-medium any-pointer-coarse:py-2.5' : 'rounded-xl px-4 py-2.5 font-semibold';
  return (
    <button
      type="button"
      className={`${tamano} transition disabled:cursor-not-allowed disabled:opacity-50 ${ESTILOS[tipo]} ${className}`}
      {...props}
    />
  );
}

export function Campo({ etiqueta, ayuda, children, ...props }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-slate-700">{etiqueta}</span>
      {children ?? <input className="campo" autoComplete="off" {...props} />}
      {ayuda && <span className="mt-1 block text-xs text-slate-500">{ayuda}</span>}
    </label>
  );
}

export function Aviso({ tipo = 'error', children }) {
  if (!children) return null;
  const color = { error: 'bg-red-50 text-red-700', ok: 'bg-blue-50 text-azul', alerta: 'bg-amber-50 text-amber-800' };
  return (
    <p role={tipo === 'error' ? 'alert' : 'status'} className={`rounded-xl px-4 py-3 text-sm font-medium ${color[tipo]}`}>
      {children}
    </p>
  );
}

export function Barra({ etiqueta, valor, texto, color }) {
  return (
    <div>
      <div className="mb-1 flex justify-between text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
        <span>{etiqueta}</span>
        <span className="tabular-nums normal-case">{texto}</span>
      </div>
      <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
        <div
          className={`h-full rounded-full transition-[width] duration-500 ${color}`}
          style={{ width: `${Math.min(100, Math.max(0, valor))}%` }}
        />
      </div>
    </div>
  );
}

export function Opciones({ opciones, valor, onCambio, etiqueta }) {
  return (
    <div role="group" aria-label={etiqueta} className="inline-flex rounded-xl bg-slate-100 p-1">
      {opciones.map(([v, texto]) => (
        <button
          key={v}
          type="button"
          aria-pressed={v === valor}
          onClick={() => onCambio(v)}
          className={`rounded-lg px-3 py-1.5 text-sm font-medium transition any-pointer-coarse:py-2 ${
            v === valor ? 'bg-white text-azul shadow-sm' : 'text-slate-600 hover:text-tinta'
          }`}
        >
          {texto}
        </button>
      ))}
    </div>
  );
}

export function Modal({ titulo, ancho = 'max-w-md', onCerrar, children }) {
  const ref = useRef(null);
  // El contenido se monta con el diálogo ya visible: antes de eso autoFocus no
  // tiene efecto y el foco quedaría en el botón de cerrar.
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const dialogo = ref.current;
    dialogo.showModal();
    setVisible(true);
    return () => dialogo.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={titulo}
      onCancel={(e) => {
        e.preventDefault();
        onCerrar();
      }}
      className={`m-auto max-h-[calc(100dvh-1rem)] w-[calc(100%-2rem)] ${ancho} rounded-3xl bg-white p-4 sm:p-6 text-tinta shadow-xl backdrop:bg-slate-900/40`}
    >
      <header className="mb-3 flex items-center justify-between gap-4 sm:mb-5">
        <h2 className="text-lg font-bold">{titulo}</h2>
        <button type="button" onClick={onCerrar} aria-label="Cerrar" className="-m-2 p-3 text-2xl leading-none text-slate-400 hover:text-tinta">
          ×
        </button>
      </header>
      {visible && children}
    </dialog>
  );
}

/** Formulario con estado de envío y error. onGuardar recibe los campos como objeto. */
export function Formulario({ onGuardar, onCancelar, boton = 'Guardar', tipoBoton, children }) {
  const [error, setError] = useState(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(e) {
    e.preventDefault();
    const datos = Object.fromEntries(new FormData(e.currentTarget));
    setEnviando(true);
    setError(null);
    try {
      await onGuardar(datos);
    } catch (err) {
      setError(err.message);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={enviar} className="space-y-3 sm:space-y-4">
      {children}
      <Aviso>{error}</Aviso>
      <div className="flex justify-end gap-2">
        {onCancelar && (
          <Boton tipo="suave" onClick={onCancelar}>
            Cancelar
          </Boton>
        )}
        <Boton type="submit" tipo={tipoBoton} disabled={enviando}>
          {enviando ? 'Guardando…' : boton}
        </Boton>
      </div>
    </form>
  );
}
