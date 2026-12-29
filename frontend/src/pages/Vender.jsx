import { useRef, useState } from 'react';
import { api, useDatos } from '../api/cliente.js';
import AbrirCaja from '../components/AbrirCaja.jsx';
import { Aviso, Boton, Formulario, Modal, Opciones, Tarjeta } from '../components/ui.jsx';
import { cantidad, importe, leerCantidad, leerPesos, pesos } from '../utils/formato.js';

const MEDIOS = [
  ['efectivo', 'Efectivo'],
  ['debito', 'Débito'],
  ['transferencia', 'Transferencia'],
  ['qr', 'QR'],
];

// Con pantalla táctil, el foco automático abriría el teclado y taparía los cortes.
const CON_TECLADO = matchMedia('(pointer: fine)').matches;

const normalizar = (t) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export default function Vender() {
  const caja = useDatos('/caja/actual');
  const { datos: cortes, error, recargar } = useDatos('/cortes');
  const [busqueda, setBusqueda] = useState('');
  const [elegido, setElegido] = useState(null);
  const [items, setItems] = useState([]);
  const [medio, setMedio] = useState('efectivo');
  const [mensaje, setMensaje] = useState(null);
  const [cobrando, setCobrando] = useState(false);
  const venta = useRef(null);

  if (caja.error || error) return <Aviso>{caja.error ?? error}</Aviso>;
  if (caja.datos === undefined || !cortes) return null;
  if (!caja.datos) return <AbrirCaja onAbierta={caja.recargar} />;

  const texto = normalizar(busqueda.trim());
  const visibles = cortes.filter((c) => normalizar(c.nombre).includes(texto) || c.plu.startsWith(texto));
  const total = items.reduce((s, i) => s + i.subtotal_c, 0);

  function agregar(item) {
    setItems((previos) => [...previos, { ...item, clave: crypto.getRandomValues(new Uint32Array(1))[0] }]);
    setElegido(null);
    setBusqueda('');
    setMensaje(null);
  }

  async function cobrar() {
    setCobrando(true);
    try {
      const hecha = await api.post('/ventas', {
        medio_pago: medio,
        total_esperado_c: total,
        items: items.map(({ corte, cantidad: n, importe_c }) =>
          importe_c ? { corte_id: corte.id, importe_c } : { corte_id: corte.id, cantidad: n },
        ),
      });
      setItems([]);
      setMedio('efectivo');
      setMensaje(
        hecha.avisos.length
          ? { tipo: 'alerta', texto: `Venta registrada. ${hecha.avisos.join('. ')}.` }
          : { tipo: 'ok', texto: `Venta registrada: ${pesos(hecha.total_c)}` },
      );
      recargar();
    } catch (e) {
      setMensaje({ tipo: 'error', texto: e.message });
      if (e.codigo === 'CAJA_CERRADA') caja.recargar();
      if (e.codigo === 'PRECIO_CAMBIADO') {
        const nuevos = await api.get('/cortes').catch(() => cortes);
        setItems((previos) =>
          previos.map((i) => {
            const corte = nuevos.find((c) => c.id === i.corte.id) ?? i.corte;
            return i.importe_c
              ? { ...i, corte, cantidad: Math.round((i.importe_c * 1000) / corte.precio_c) }
              : { ...i, corte, subtotal_c: importe(corte.unidad, corte.precio_c, i.cantidad) };
          }),
        );
        recargar();
      }
    } finally {
      setCobrando(false);
    }
  }

  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[1fr_24rem]">
      <div>
        <input
          type="search"
          aria-label="Buscar corte"
          placeholder={CON_TECLADO ? 'Buscar por nombre o código, y Enter' : 'Buscar por nombre o código'}
          className="campo mb-4"
          autoFocus={CON_TECLADO}
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || !texto) return;
            e.preventDefault(); // que el mismo Enter no accione el diálogo que se abre
            const c = cortes.find((x) => x.plu === texto) ?? visibles[0];
            if (c) setElegido(c);
          }}
        />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
          {visibles.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setElegido(c)}
              className="rounded-2xl border border-slate-200 p-4 text-left shadow-sm transition hover:border-azul"
            >
              <span className="block font-semibold">{c.nombre}</span>
              <span className="mt-1 block font-bold text-azul tabular-nums">
                {pesos(c.precio_c)}
                <small className="font-normal text-slate-500"> /{c.unidad === 'kg' ? 'kg' : 'u.'}</small>
              </span>
              <span className={`mt-1 block text-xs tabular-nums ${c.stock <= 0 ? 'text-red-600' : 'text-slate-500'}`}>
                Quedan {cantidad(c.stock, c.unidad)}
              </span>
            </button>
          ))}
        </div>
        {!visibles.length && <p className="text-slate-500">No hay cortes que coincidan.</p>}
        {/* En el celular la venta queda debajo de los cortes: esta barra la tiene siempre a mano. */}
        {items.length > 0 && (
          <button
            type="button"
            onClick={() => venta.current.scrollIntoView({ behavior: 'smooth' })}
            className="sticky bottom-3 mt-4 flex w-full items-center justify-between rounded-2xl bg-azul px-5 py-4 text-white shadow-lg lg:hidden"
          >
            <span className="font-semibold">Ver venta ({items.length})</span>
            <span className="text-xl font-bold tabular-nums">{pesos(total)}</span>
          </button>
        )}
      </div>

      <div ref={venta} className="scroll-mt-32 lg:sticky lg:top-24">
        <Tarjeta titulo="Venta actual">
          {items.length ? (
            <ul className="mb-4 divide-y divide-slate-100">
              {items.map((i) => (
                <li key={i.clave} className="flex items-center justify-between gap-3 py-2.5 tabular-nums">
                  <span>
                    <span className="block font-medium">{i.corte.nombre}</span>
                    <span className="text-sm text-slate-500">{cantidad(i.cantidad, i.corte.unidad)}</span>
                  </span>
                  <span className="flex items-center gap-3 font-semibold">
                    {pesos(i.subtotal_c)}
                    <button
                      type="button"
                      aria-label={`Quitar ${i.corte.nombre}`}
                      onClick={() => setItems(items.filter((x) => x !== i))}
                      className="-mr-2 px-3 py-2 text-xl leading-none text-slate-400 hover:text-red-600"
                    >
                      ×
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mb-4 text-sm text-slate-500">Elegí un corte para empezar.</p>
          )}

          <div className="mb-4 grid grid-cols-2 gap-2">
            {MEDIOS.map(([v, t]) => (
              <button
                key={v}
                type="button"
                aria-pressed={v === medio}
                onClick={() => setMedio(v)}
                className={`rounded-xl border py-2.5 text-sm font-semibold transition ${
                  v === medio ? 'border-azul bg-blue-50 text-azul' : 'border-slate-200 hover:border-slate-400'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={cobrar}
            disabled={!items.length || cobrando}
            className="flex w-full items-center justify-between rounded-2xl bg-azul p-5 text-white transition hover:bg-azul-claro disabled:opacity-40"
          >
            <span className="font-semibold">{cobrando ? 'Registrando…' : 'Cobrar'}</span>
            <span className="text-2xl font-bold tabular-nums">{pesos(total)}</span>
          </button>
          {mensaje && (
            <div className="mt-4">
              <Aviso tipo={mensaje.tipo}>{mensaje.texto}</Aviso>
            </div>
          )}
        </Tarjeta>
      </div>

      {elegido && <CargarCantidad corte={elegido} onAgregar={agregar} onCerrar={() => setElegido(null)} />}
    </div>
  );
}

function CargarCantidad({ corte, onAgregar, onCerrar }) {
  const porKg = corte.unidad === 'kg';
  const [modo, setModo] = useState('cantidad');
  const [valor, setValor] = useState('');

  const porImporte = modo === 'importe';
  const leido = porImporte ? leerPesos(valor) : leerCantidad(valor, corte.unidad);
  const n = porImporte ? Math.round((leido * 1000) / corte.precio_c) : leido;
  const subtotal_c = porImporte ? leido : importe(corte.unidad, corte.precio_c, leido);
  const valido = n > 0 && subtotal_c > 0 && Number.isFinite(n);

  return (
    <Modal titulo={corte.nombre} onCerrar={onCerrar}>
      <Formulario
        boton="Agregar"
        onCancelar={onCerrar}
        onGuardar={async () => {
          if (!valido) throw new Error(porImporte ? 'Ingresá un importe válido' : 'Ingresá una cantidad válida');
          onAgregar({ corte, cantidad: n, subtotal_c, importe_c: porImporte ? leido : undefined });
        }}
      >
        <div className="flex items-center justify-between">
          <span className="text-slate-600">
            {pesos(corte.precio_c)} por {porKg ? 'kg' : 'unidad'}
          </span>
          {porKg && (
            <Opciones
              etiqueta="Cargar por"
              opciones={[
                ['cantidad', 'Kilos'],
                ['importe', 'Pesos'],
              ]}
              valor={modo}
              onCambio={(m) => {
                setModo(m);
                setValor('');
              }}
            />
          )}
        </div>
        <input
          key={modo}
          autoFocus
          inputMode="decimal"
          autoComplete="off"
          aria-label={porImporte ? 'Importe en pesos' : porKg ? 'Kilos' : 'Unidades'}
          placeholder={porImporte ? '5.000' : porKg ? '1,250' : '1'}
          value={valor}
          onChange={(e) => setValor(e.target.value)}
          className="campo py-4! text-center text-4xl! font-bold tabular-nums"
        />
        <p className="text-center text-lg font-semibold text-azul tabular-nums" role="status">
          {valido ? `${cantidad(n, corte.unidad)} = ${pesos(subtotal_c)}` : '\u00a0'}
        </p>
      </Formulario>
    </Modal>
  );
}
