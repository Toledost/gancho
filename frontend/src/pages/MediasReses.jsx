import { useState } from 'react';
import { api, useDatos } from '../api/cliente.js';
import { Aviso, Boton, Campo, Formulario, Modal, Tarjeta } from '../components/ui.jsx';
import { fecha, hoy, kg, kgParaInput, leerKg, leerPesos, pct, pesos, pesosParaInput } from '../utils/formato.js';

export default function MediasReses() {
  const { datos, error, recargar } = useDatos('/medias-reses');
  const [abierto, setAbierto] = useState(null); // { modo, media }
  const cerrar = () => setAbierto(null);
  const listo = () => {
    cerrar();
    recargar();
  };

  async function abrirDesposte(m) {
    const [media, cortes] = await Promise.all([api.get(`/medias-reses/${m.id}`), api.get('/cortes?inactivos=1')]);
    setAbierto({ modo: 'desposte', media, cortes });
  }

  return (
    <Tarjeta titulo="Medias reses" accion={<Boton onClick={() => setAbierto({ modo: 'editar' })}>Nueva media res</Boton>}>
      <Aviso>{error}</Aviso>
      {datos?.medias.length === 0 && <p className="text-slate-500">Todavía no cargaste ninguna media res.</p>}
      {datos?.medias.length > 0 && (
        <div className="overflow-x-auto">
          <table className="tabla fichas">
            <thead>
              <tr>
                <th>N°</th>
                <th>Ingreso</th>
                <th>Proveedor</th>
                <th className="text-right">Entró</th>
                <th className="text-right">Rindió</th>
                <th className="text-right">Rinde</th>
                <th className="text-right">Merma</th>
                <th className="text-right">Pagaste/kg</th>
                <th className="text-right">Costo real/kg</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {datos.medias.map((m) => (
                <tr key={m.id} className={m.estado === 'anulada' ? 'text-slate-400' : ''}>
                  <td className="ficha-titulo font-bold">
                    <span className="lg:hidden">N° </span>
                    {m.numero}
                    <small className="ml-2 font-normal text-slate-500 lg:hidden">
                      {fecha(m.fecha_ingreso)}
                      {m.proveedor && ` · ${m.proveedor}`}
                    </small>
                  </td>
                  <td className="ficha-oculta">{fecha(m.fecha_ingreso)}</td>
                  <td className="ficha-oculta">{m.proveedor || '—'}</td>
                  <td data-t="Entró" className="text-right whitespace-nowrap">{kg(m.kg_entrada_g)}</td>
                  {m.rinde_pct === null ? (
                    <td colSpan={3} className="text-center text-slate-500 max-lg:col-span-2 max-lg:self-end">
                      {m.estado === 'anulada' ? 'Anulada' : 'Falta el desposte'}
                    </td>
                  ) : (
                    <>
                      <td data-t="Rindió" className="text-right font-bold whitespace-nowrap text-azul">{kg(m.rendido_g)}</td>
                      <td data-t="Rinde" className="text-right whitespace-nowrap">{pct(m.rinde_pct)}</td>
                      <td data-t="Merma" className="text-right whitespace-nowrap">{kg(m.merma_g)}</td>
                    </>
                  )}
                  <td data-t="Pagaste/kg" className="text-right whitespace-nowrap">{pesos(m.costo_kg_entrada_c)}</td>
                  <td data-t="Costo real/kg" className="text-right whitespace-nowrap">
                    {m.costo_kg_rendido_c === null ? '—' : pesos(m.costo_kg_rendido_c)}
                  </td>
                  <td className="ficha-entera">
                    {m.estado !== 'anulada' && (
                      <span className="flex gap-6 lg:justify-end lg:gap-3">
                        <Boton tipo="enlace" onClick={() => abrirDesposte(m)}>
                          Desposte
                        </Boton>
                        <Boton tipo="enlace" onClick={() => setAbierto({ modo: 'editar', media: m })}>
                          Editar
                        </Boton>
                        <Boton tipo="enlacePeligro" onClick={() => setAbierto({ modo: 'anular', media: m })}>
                          Anular
                        </Boton>
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {abierto?.modo === 'editar' && (
        <EditarMedia media={abierto.media} siguiente={datos.siguiente_numero} onCerrar={cerrar} onListo={listo} />
      )}
      {abierto?.modo === 'desposte' && (
        <Desposte media={abierto.media} cortes={abierto.cortes} onCerrar={cerrar} onListo={listo} />
      )}
      {abierto?.modo === 'anular' && (
        <Modal titulo={`Anular media res N° ${abierto.media.numero}`} onCerrar={cerrar}>
          <Formulario
            boton="Anular"
            tipoBoton="peligro"
            onCancelar={cerrar}
            onGuardar={() => api.borrar(`/medias-reses/${abierto.media.id}`).then(listo)}
          >
            <p>Los kilos de su desposte se van a descontar del stock. No se puede deshacer.</p>
          </Formulario>
        </Modal>
      )}
    </Tarjeta>
  );
}

function EditarMedia({ media, siguiente, onCerrar, onListo }) {
  async function guardar(d) {
    const cuerpo = {
      numero: Number(d.numero),
      proveedor: d.proveedor,
      fecha_ingreso: d.fecha_ingreso,
      kg_entrada_g: leerKg(d.kg),
      costo_total_c: leerPesos(d.costo),
    };
    await (media ? api.put(`/medias-reses/${media.id}`, cuerpo) : api.post('/medias-reses', cuerpo));
    onListo();
  }
  return (
    <Modal titulo={media ? `Media res N° ${media.numero}` : 'Nueva media res'} onCerrar={onCerrar}>
      <Formulario onGuardar={guardar} onCancelar={onCerrar}>
        <div className="grid grid-cols-2 gap-4">
          <Campo etiqueta="Número" name="numero" type="number" min="1" defaultValue={media?.numero ?? siguiente} required />
          <Campo etiqueta="Fecha de ingreso" name="fecha_ingreso" type="date" defaultValue={media?.fecha_ingreso ?? hoy()} required />
        </div>
        <Campo etiqueta="Proveedor" name="proveedor" defaultValue={media?.proveedor} />
        <div className="grid grid-cols-2 gap-4">
          <Campo etiqueta="Kg que entró" name="kg" inputMode="decimal" placeholder="98,0" defaultValue={kgParaInput(media?.kg_entrada_g)} required autoFocus />
          <Campo etiqueta="Costo total ($)" name="costo" inputMode="decimal" placeholder="588.000" defaultValue={pesosParaInput(media?.costo_total_c)} required />
        </div>
      </Formulario>
    </Modal>
  );
}

function Desposte({ media, cortes, onCerrar, onListo }) {
  const cargados = Object.fromEntries(media.desposte.map((d) => [d.corte_id, kgParaInput(d.peso_g)]));
  const [pesosPorCorte, setPesos] = useState(cargados);
  // Los inactivos solo aparecen si ya formaban parte de este desposte.
  const lista = cortes
    .filter((c) => c.unidad === 'kg' && (c.activo || cargados[c.id]))
    .sort((a, b) => (b.categoria === 'vacuno') - (a.categoria === 'vacuno'));

  const items = Object.entries(pesosPorCorte)
    .filter(([, texto]) => texto.trim())
    .map(([id, texto]) => ({ corte_id: Number(id), peso_g: leerKg(texto) }));
  const rendido = items.reduce((s, i) => s + (i.peso_g || 0), 0);
  const excede = rendido > media.kg_entrada_g;

  return (
    <Modal titulo={`Desposte de la media res N° ${media.numero}`} ancho="max-w-2xl" onCerrar={onCerrar}>
      <Formulario
        boton="Guardar desposte"
        onCancelar={onCerrar}
        onGuardar={async () => {
          if (items.some((i) => !(i.peso_g > 0))) throw new Error('Hay un peso mal escrito. Ejemplo: 12,5');
          await api.put(`/medias-reses/${media.id}/desposte`, { items });
          onListo();
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-azul p-4 text-white tabular-nums">
          <span>
            Rindió <b className="text-2xl">{kg(rendido)}</b> de {kg(media.kg_entrada_g)}
          </span>
          <span className="text-sm">
            {excede
              ? 'Suma más de lo que entró'
              : `${pct((rendido / media.kg_entrada_g) * 100)} · merma ${kg(media.kg_entrada_g - rendido)}`}
          </span>
        </div>
        <div className="grid gap-x-6 gap-y-2 p-1 sm:max-h-[50vh] sm:grid-cols-2 sm:overflow-y-auto">
          {lista.map((c, i) => (
            <label key={c.id} className="flex items-center justify-between gap-3">
              <span>{c.nombre}</span>
              <span className="flex items-center gap-2 text-sm text-slate-500">
                <input
                  autoFocus={i === 0}
                  inputMode="decimal"
                  autoComplete="off"
                  value={pesosPorCorte[c.id] ?? ''}
                  onChange={(e) => setPesos({ ...pesosPorCorte, [c.id]: e.target.value })}
                  className="campo w-28! text-right tabular-nums"
                />
                kg
              </span>
            </label>
          ))}
        </div>
        <p className="text-sm text-slate-500">
          Al guardar, estos kilos se suman al stock. Si ya había un desposte cargado, se reemplaza.
        </p>
      </Formulario>
    </Modal>
  );
}
