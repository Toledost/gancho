import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/cliente.js';
import { NombreVersion } from '../components/Actualizacion.jsx';
import { Aviso, Boton } from '../components/ui.jsx';
import { useSesion } from '../context/Sesion.jsx';

export default function Login() {
  const { usuarios, nombre_negocio, demo, ingreso_directo, actualizar } = useSesion();
  const [elegido, setElegido] = useState(null);

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-10">
      <h1 className="mb-1 text-center text-3xl font-bold">{nombre_negocio}</h1>
      {elegido ? (
        <TecladoPin usuario={elegido} onVolver={() => setElegido(null)} />
      ) : (
        <>
          <p className="mb-8 text-center text-slate-500">¿Quién está atendiendo?</p>
          <div className="grid gap-3">
            {ingreso_directo && <Boton onClick={() => api.post('/auth/directo').then(actualizar)}>Entrar sin PIN</Boton>}
            {usuarios.map((u) => (
              <button
                key={u.id}
                type="button"
                onClick={() => setElegido(u)}
                className="flex items-center gap-4 rounded-2xl border border-slate-200 p-4 text-left shadow-sm transition hover:border-azul"
              >
                <span className="grid size-11 place-items-center rounded-full bg-azul text-lg font-bold text-white">
                  {u.nombre[0].toUpperCase()}
                </span>
                <span>
                  <span className="block font-semibold">{u.nombre}</span>
                  <span className="text-sm text-slate-500">{u.rol === 'admin' ? 'Dueño' : 'Cajero'}</span>
                </span>
              </button>
            ))}
          </div>
          {demo && (
            <p className="mt-6 text-center text-sm text-slate-500">
              Demo: PIN inicial del dueño <b>0000</b>, de Lucía <b>1234</b>
            </p>
          )}
        </>
      )}
      <footer className="pt-12 text-center text-xs text-slate-500">
        <p>Desarrollado por @toledo.st</p>
        <p className="mt-1 font-serif text-sm font-black tracking-[2px]">[ST+NB]</p>
        <p className="mt-3">
          <NombreVersion />
        </p>
      </footer>
    </main>
  );
}

function TecladoPin({ usuario, onVolver }) {
  const { actualizar } = useSesion();
  const [pin, setPin] = useState('');
  const [error, setError] = useState(null);
  const enviando = pin.length === 4;

  const tocar = useCallback((tecla) => {
    setPin((p) => (tecla === '←' ? (p.length < 4 ? p.slice(0, -1) : p) : p.length < 4 ? p + tecla : p));
    setError(null);
  }, []);

  useEffect(() => {
    const alTeclear = (e) => {
      if (/^\d$/.test(e.key)) tocar(e.key);
      else if (e.key === 'Backspace') tocar('←');
      else if (e.key === 'Escape') onVolver();
    };
    window.addEventListener('keydown', alTeclear);
    return () => window.removeEventListener('keydown', alTeclear);
  }, [tocar, onVolver]);

  useEffect(() => {
    if (pin.length !== 4) return;
    api.post('/auth/pin', { usuario_id: usuario.id, pin }).then(actualizar, (e) => {
      setError(e.message);
      setPin('');
    });
  }, [pin, usuario.id, actualizar]);

  return (
    <div className="mx-auto w-full max-w-xs">
      <p className="text-center text-slate-500">Hola {usuario.nombre}, ingresá tu PIN</p>
      <div className="my-7 flex justify-center gap-4" role="status" aria-label={`${pin.length} de 4 números ingresados`}>
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={`size-4 rounded-full ${i < pin.length ? 'bg-azul' : 'bg-slate-200'}`} />
        ))}
      </div>
      <div className="grid grid-cols-3 gap-3">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '←'].map((t, i) =>
          t ? (
            <button
              key={t}
              type="button"
              disabled={enviando}
              aria-label={t === '←' ? 'Borrar' : t}
              onClick={(e) => {
                e.currentTarget.blur();
                tocar(t);
              }}
              className="h-16 rounded-2xl bg-slate-100 text-2xl font-semibold transition hover:bg-slate-200 active:bg-azul active:text-white"
            >
              {t}
            </button>
          ) : (
            <span key={i} />
          ),
        )}
      </div>
      <div className="mt-5 min-h-12">
        <Aviso>{error}</Aviso>
      </div>
      <Boton tipo="enlace" onClick={onVolver} className="mt-2 w-full">
        Elegir otro usuario
      </Boton>
    </div>
  );
}
