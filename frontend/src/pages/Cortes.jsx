import { useState } from 'react';
import { api, useDatos } from '../api/cliente.js';
import { Aviso, Boton, Campo, Formulario, Modal, Tarjeta } from '../components/ui.jsx';
import { useSesion } from '../context/Sesion.jsx';
import {
  cantidad,
  cantidadParaInput,
  fechaHora,
  leerCantidad,
  leerPesos,
  pesos,
  pesosParaInput,
} from '../utils/formato.js';

const CATEGORIAS = ['vacuno', 'cerdo', 'pollo', 'embutidos', 'otros'];
const TIPOS = {
  inicial: 'Stock inicial',
  compra: 'Compra',
  ajuste: 'Ajuste manual',
  desposte: 'Desposte',
  anulacion_desposte: 'Desposte revertido',
  venta: 'Venta',
  anulacion_venta: 'Venta anulada',
};

export default function Cortes() {
  const esAdmin = useSesion().usuario.rol === 'admin';
  const [inactivos, setInactivos] = useState(false);
  const { datos: cortes, error, recargar } = useDatos(`/cortes${inactivos ? '?inactivos=1' : ''}`);
  const [abierto, setAbierto] = useState(null); // { modo, corte }
  const cerrar = () => setAbierto(null);
  const listo = () => {
    cerrar();
    recargar();
  };
  const Ventana = { editar: EditarCorte, ajuste: Ajuste, compra: Compra, historial: Historial }[abierto?.modo];

  return (
    <Tarjeta
      titulo="Cortes y stock"
      accion={
        esAdmin && (
          <span className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <label className="flex items-center gap-2 text-sm text-slate-600">
              <input type="checkbox" checked={inactivos} onChange={(e) => setInactivos(e.target.checked)} className="accent-azul" />
              Ver dados de baja
            </label>
            <Boton onClick={() => setAbierto({ modo: 'editar' })}>Nuevo corte</Boton>
          </span>
        )
      }
    >
      <Aviso>{error}</Aviso>
      <div className="overflow-x-auto">
        <table className="tabla fichas">
          <thead>
            <tr>
              <th>Código</th>
              <th>Corte</th>
              <th>Categoría</th>
              <th className="text-right">Precio</th>
              {esAdmin && <th className="text-right">Costo</th>}
              <th className="text-right">Stock</th>
              {esAdmin && <th />}
            </tr>
          </thead>
          <tbody>
            {cortes?.map((c) => (
              <tr key={c.id} className={c.activo ? '' : 'text-slate-400'}>
                <td className="ficha-oculta">{c.plu}</td>
                <td className="ficha-titulo font-semibold">
                  {c.nombre}
                  <small className="ml-2 font-normal text-slate-500 capitalize lg:hidden">
                    {c.plu} · {c.categoria}
                  </small>
                </td>
                <td className="ficha-oculta capitalize">{c.categoria}</td>
                <td data-t="Precio" className="text-right whitespace-nowrap">{pesos(c.precio_c)}</td>
                {esAdmin && <td data-t="Costo" className="text-right whitespace-nowrap">{c.costo_c ? pesos(c.costo_c) : '—'}</td>}
                <td data-t="Stock" className={`text-right font-bold whitespace-nowrap ${c.stock < 0 ? 'text-red-600' : 'text-azul'}`}>
                  {cantidad(c.stock, c.unidad)}
                </td>
                {esAdmin && (
                  <td className="ficha-entera">
                    <span className="flex justify-between gap-3 lg:justify-end">
                      {[
                        ['editar', 'Editar'],
                        ['compra', 'Compra'],
                        ['ajuste', 'Ajustar'],
                        ['historial', 'Historial'],
                      ].map(([modo, texto]) => (
                        <Boton key={modo} tipo="enlace" onClick={() => setAbierto({ modo, corte: c })}>
                          {texto}
                        </Boton>
                      ))}
                    </span>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {cortes?.length === 0 && <p className="py-4 text-slate-500">Todavía no hay cortes cargados.</p>}
      {Ventana && <Ventana corte={abierto.corte} onCerrar={cerrar} onListo={listo} />}
    </Tarjeta>
  );
}

function EditarCorte({ corte, onCerrar, onListo }) {
  const [unidad, setUnidad] = useState(corte?.unidad ?? 'kg');

  async function guardar(d) {
    const cuerpo = {
      plu: d.plu,
      nombre: d.nombre,
      categoria: d.categoria,
      unidad,
      precio_c: leerPesos(d.precio),
      costo_c: d.costo.trim() ? leerPesos(d.costo) : 0,
    };
    if (corte) await api.put(`/cortes/${corte.id}`, { ...cuerpo, activo: d.activo === 'on' });
    else await api.post('/cortes', { ...cuerpo, stock_inicial: d.stock.trim() ? leerCantidad(d.stock, unidad) : 0 });
    onListo();
  }

  return (
    <Modal titulo={corte ? `Editar ${corte.nombre}` : 'Nuevo corte'} onCerrar={onCerrar}>
      <Formulario onGuardar={guardar} onCancelar={onCerrar}>
        <div className="grid grid-cols-[1fr_2fr] gap-4">
          <Campo etiqueta="Código/PLU" name="plu" defaultValue={corte?.plu} required autoFocus />
          <Campo etiqueta="Nombre" name="nombre" defaultValue={corte?.nombre} required />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Campo etiqueta="Categoría">
            <select name="categoria" defaultValue={corte?.categoria} className="campo capitalize">
              {CATEGORIAS.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </Campo>
          <Campo etiqueta="Se vende por">
            <select value={unidad} onChange={(e) => setUnidad(e.target.value)} className="campo">
              <option value="kg">Kilo</option>
              <option value="unidad">Unidad</option>
            </select>
          </Campo>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Campo etiqueta={`Precio por ${unidad} ($)`} name="precio" inputMode="decimal" defaultValue={pesosParaInput(corte?.precio_c)} required />
          <Campo
            etiqueta={`Costo por ${unidad} ($)`}
            name="costo"
            inputMode="decimal"
            defaultValue={pesosParaInput(corte?.costo_c)}
            ayuda="Se actualiza solo con cada desposte o compra."
          />
        </div>
        {corte ? (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="activo" defaultChecked={Boolean(corte.activo)} className="size-4 accent-azul" />
            Activo (aparece para vender)
          </label>
        ) : (
          <Campo etiqueta={`Stock inicial (${unidad === 'kg' ? 'kg' : 'unidades'})`} name="stock" inputMode="decimal" />
        )}
      </Formulario>
    </Modal>
  );
}

function Ajuste({ corte, onCerrar, onListo }) {
  return (
    <Modal titulo={`Ajustar stock de ${corte.nombre}`} onCerrar={onCerrar}>
      <Formulario
        onCancelar={onCerrar}
        onGuardar={(d) =>
          api
            .post(`/cortes/${corte.id}/ajuste`, { stock_nuevo: leerCantidad(d.stock, corte.unidad), motivo: d.motivo })
            .then(onListo)
        }
      >
        <p className="text-sm text-slate-600">El sistema dice que hay {cantidad(corte.stock, corte.unidad)}.</p>
        <Campo
          etiqueta={`Lo que hay de verdad (${corte.unidad === 'kg' ? 'kg' : 'unidades'})`}
          name="stock"
          inputMode="decimal"
          defaultValue={corte.stock > 0 ? cantidadParaInput(corte.stock, corte.unidad) : ''}
          required
          autoFocus
        />
        <Campo etiqueta="Motivo" name="motivo" placeholder="Conteo, merma, consumo propio…" required />
      </Formulario>
    </Modal>
  );
}

function Compra({ corte, onCerrar, onListo }) {
  return (
    <Modal titulo={`Compra de ${corte.nombre}`} onCerrar={onCerrar}>
      <Formulario
        boton="Sumar al stock"
        onCancelar={onCerrar}
        onGuardar={(d) =>
          api
            .post(`/cortes/${corte.id}/compra`, {
              cantidad: leerCantidad(d.cantidad, corte.unidad),
              costo_c: leerPesos(d.costo),
              motivo: d.motivo,
            })
            .then(onListo)
        }
      >
        <p className="text-sm text-slate-600">Para mercadería que no viene de una media res.</p>
        <div className="grid grid-cols-2 gap-4">
          <Campo etiqueta={corte.unidad === 'kg' ? 'Kilos' : 'Unidades'} name="cantidad" inputMode="decimal" required autoFocus />
          <Campo etiqueta={`Costo por ${corte.unidad} ($)`} name="costo" inputMode="decimal" required />
        </div>
        <Campo etiqueta="Proveedor o detalle (opcional)" name="motivo" />
      </Formulario>
    </Modal>
  );
}

function Historial({ corte, onCerrar }) {
  const { datos, error } = useDatos(`/cortes/${corte.id}/movimientos`);
  return (
    <Modal titulo={`Historial de ${corte.nombre}`} ancho="max-w-2xl" onCerrar={onCerrar}>
      <Aviso>{error}</Aviso>
      <div className="max-h-[60vh] overflow-auto">
        <table className="tabla fichas">
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Movimiento</th>
              <th>Usuario</th>
              <th className="text-right">Cantidad</th>
              <th className="text-right">Quedó</th>
            </tr>
          </thead>
          <tbody>
            {datos?.map((m) => (
              <tr key={m.id}>
                <td data-t="Fecha" className="whitespace-nowrap">{fechaHora(m.fecha)}</td>
                <td className="order-first ficha-titulo lg:order-none">
                  {TIPOS[m.tipo]}
                  {m.motivo && <span className="block text-xs text-slate-500">{m.motivo}</span>}
                </td>
                <td className="ficha-oculta">{m.usuario}</td>
                <td data-t="Cantidad" className={`text-right whitespace-nowrap ${m.cantidad < 0 ? '' : 'font-semibold text-azul'}`}>
                  {m.cantidad > 0 && '+'}
                  {cantidad(m.cantidad, corte.unidad)}
                </td>
                <td data-t="Quedó" className="text-right whitespace-nowrap">{cantidad(m.stock_resultante, corte.unidad)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {datos?.length === 0 && <p className="text-slate-500">Sin movimientos.</p>}
    </Modal>
  );
}
