import { useState } from 'react';
import { api, useDatos } from '../api/cliente.js';
import AbrirCaja from '../components/AbrirCaja.jsx';
import { VersionInstalada } from '../components/Actualizacion.jsx';
import { OpcionesDemo } from '../components/ModoDemo.jsx';
import TablaUsuarios from '../components/TablaUsuarios.jsx';
import { Aviso, Boton, Campo, Formulario, Modal, Opciones, Tarjeta } from '../components/ui.jsx';
import { useSesion } from '../context/Sesion.jsx';
import { cantidad, fechaHora, hoy, leerPesos, pesos } from '../utils/formato.js';

const MEDIOS = { efectivo: 'Efectivo', debito: 'Débito', transferencia: 'Transferencia', qr: 'QR' };

export default function Caja() {
  const esAdmin = useSesion().usuario.rol === 'admin';
  const [seccion, setSeccion] = useState('caja');
  if (!esAdmin) return <SeccionCaja />;
  return (
    <>
      <div className="mb-6">
        <Opciones
          etiqueta="Sección"
          valor={seccion}
          onCambio={setSeccion}
          opciones={[
            ['caja', 'Caja y ventas'],
            ['turnos', 'Cierres'],
            ['usuarios', 'Usuarios y configuración'],
          ]}
        />
      </div>
      {seccion === 'caja' && <SeccionCaja esAdmin />}
      {seccion === 'turnos' && <Cierres />}
      {seccion === 'usuarios' && (
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
          <TablaUsuarios titulo="Empleados" />
          <Configuracion />
        </div>
      )}
    </>
  );
}

function SeccionCaja({ esAdmin = false }) {
  const { datos: turno, error, recargar } = useDatos('/caja/actual');
  const [cierre, setCierre] = useState(null);
  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[24rem_1fr]">
      <div className="space-y-6">
        <Aviso>{error}</Aviso>
        {cierre && (
          <Aviso tipo={cierre.diferencia_c === 0 ? 'ok' : 'alerta'}>
            Caja cerrada.{' '}
            {cierre.diferencia_c === 0
              ? 'El efectivo coincide.'
              : `${cierre.diferencia_c > 0 ? 'Sobran' : 'Faltan'} ${pesos(Math.abs(cierre.diferencia_c))}.`}
          </Aviso>
        )}
        {turno === null && (
          <AbrirCaja
            onAbierta={() => {
              setCierre(null);
              recargar();
            }}
          />
        )}
        {turno && (
          <Turno
            turno={turno}
            onCambio={recargar}
            onCerrado={(c) => {
              setCierre(c);
              recargar();
            }}
          />
        )}
      </div>
      {/* La clave vuelve a pedir las ventas cuando se abre o cierra el turno. */}
      <Ventas key={turno?.id ?? 'sin-turno'} esAdmin={esAdmin} onAnulada={recargar} />
    </div>
  );
}

function Turno({ turno, onCambio, onCerrado }) {
  const [abierto, setAbierto] = useState(null);
  const cerrar = () => setAbierto(null);
  return (
    <Tarjeta titulo="Caja abierta">
      <p className="mb-4 text-sm text-slate-500">
        La abrió {turno.usuario_apertura} el {fechaHora(turno.abierto_en)}
      </p>
      <dl className="space-y-2 text-sm tabular-nums">
        <Fila titulo="Efectivo inicial" valor={turno.monto_inicial_c} />
        {Object.entries(MEDIOS).map(([k, t]) => (
          <Fila key={k} titulo={`Ventas: ${t}`} valor={turno.ventas_c[k]} />
        ))}
        {turno.movimientos.map((m) => (
          <Fila key={m.id} titulo={m.motivo} valor={m.tipo === 'retiro' ? -m.monto_c : m.monto_c} />
        ))}
      </dl>
      <div className="my-5 flex flex-wrap items-baseline justify-between gap-2 rounded-2xl bg-azul p-5 text-white">
        <span>Efectivo en caja</span>
        <span className="text-2xl font-bold whitespace-nowrap tabular-nums">{pesos(turno.efectivo_esperado_c)}</span>
      </div>
      <div className="flex gap-2">
        <Boton tipo="suave" className="flex-1" onClick={() => setAbierto('movimiento')}>
          Ingreso / retiro
        </Boton>
        <Boton className="flex-1" onClick={() => setAbierto('cierre')}>
          Cerrar caja
        </Boton>
      </div>

      {abierto === 'movimiento' && (
        <Modal titulo="Ingreso o retiro de efectivo" onCerrar={cerrar}>
          <Formulario
            onCancelar={cerrar}
            onGuardar={async (d) => {
              await api.post('/caja/movimientos', { tipo: d.tipo, monto_c: leerPesos(d.monto), motivo: d.motivo });
              cerrar();
              onCambio();
            }}
          >
            <Campo etiqueta="Tipo">
              <select name="tipo" className="campo">
                <option value="retiro">Retiro (gasto, pago, plata que sacás)</option>
                <option value="ingreso">Ingreso</option>
              </select>
            </Campo>
            <Campo etiqueta="Monto ($)" name="monto" inputMode="decimal" required autoFocus />
            <Campo etiqueta="Motivo" name="motivo" required />
          </Formulario>
        </Modal>
      )}
      {abierto === 'cierre' && (
        <Modal titulo="Cerrar caja" onCerrar={cerrar}>
          <Formulario
            boton="Cerrar caja"
            onCancelar={cerrar}
            onGuardar={async (d) => onCerrado(await api.post('/caja/cerrar', { efectivo_contado_c: leerPesos(d.contado) }))}
          >
            <p className="text-slate-600">
              Tendría que haber <b>{pesos(turno.efectivo_esperado_c)}</b> en efectivo.
            </p>
            <Campo etiqueta="Efectivo que contaste ($)" name="contado" inputMode="decimal" required autoFocus />
          </Formulario>
        </Modal>
      )}
    </Tarjeta>
  );
}

function Fila({ titulo, valor }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-slate-600">{titulo}</dt>
      <dd className="font-medium whitespace-nowrap">{pesos(valor)}</dd>
    </div>
  );
}

function Ventas({ esAdmin, onAnulada }) {
  const [desde, setDesde] = useState(hoy);
  const [hasta, setHasta] = useState(hoy);
  const { datos, error, recargar } = useDatos(`/ventas?desde=${desde}&hasta=${hasta}`);
  const [anular, setAnular] = useState(null);

  return (
    <Tarjeta
      titulo={esAdmin ? 'Ventas' : 'Mis ventas de este turno'}
      accion={
        esAdmin && (
          <span className="flex w-full gap-2 text-sm sm:w-auto">
            <input type="date" aria-label="Desde" value={desde} onChange={(e) => e.target.value && setDesde(e.target.value)} className="campo min-w-0 px-2! py-1.5!" />
            <input type="date" aria-label="Hasta" value={hasta} onChange={(e) => e.target.value && setHasta(e.target.value)} className="campo min-w-0 px-2! py-1.5!" />
          </span>
        )
      }
    >
      <Aviso>{error}</Aviso>
      {datos && (
        <>
          <p className="mb-4 text-sm text-slate-600 tabular-nums">
            {datos.totales.cantidad} ventas · <b className="text-tinta">{pesos(datos.totales.total_c)}</b>
            {esAdmin && (
              <>
                {' '}
                · ganancia bruta <b className="text-azul">{pesos(datos.totales.total_c - datos.totales.costo_c)}</b>
              </>
            )}
          </p>
          <ul className="divide-y divide-slate-100 lg:max-h-[65vh] lg:overflow-y-auto">
            {datos.ventas.map((v) => (
              <li key={v.id} className={`flex items-start justify-between gap-4 py-3 ${v.estado === 'anulada' ? 'text-slate-400' : ''}`}>
                <div>
                  <p className="text-sm font-medium">
                    #{v.id} · {fechaHora(v.fecha)} · {MEDIOS[v.medio_pago]} · {v.usuario}
                  </p>
                  <p className="text-sm text-slate-500">
                    {v.items.map((i) => `${i.nombre} ${cantidad(i.cantidad, i.unidad)}`).join(', ')}
                  </p>
                  {v.estado === 'anulada' && <p className="text-xs">Anulada: {v.motivo_anulacion}</p>}
                </div>
                <div className="text-right">
                  <p className={`font-bold whitespace-nowrap tabular-nums ${v.estado === 'anulada' ? 'line-through' : ''}`}>
                    {pesos(v.total_c)}
                  </p>
                  {esAdmin && v.estado === 'completada' && (
                    <Boton tipo="enlacePeligro" onClick={() => setAnular(v)}>
                      Anular
                    </Boton>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
      {anular && (
        <Modal titulo={`Anular venta #${anular.id}`} onCerrar={() => setAnular(null)}>
          <Formulario
            boton="Anular venta"
            tipoBoton="peligro"
            onCancelar={() => setAnular(null)}
            onGuardar={async (d) => {
              await api.post(`/ventas/${anular.id}/anular`, d);
              setAnular(null);
              recargar();
              onAnulada();
            }}
          >
            <p>Se devuelven los kilos al stock y se descuentan {pesos(anular.total_c)}.</p>
            <Campo etiqueta="Motivo" name="motivo" required autoFocus />
          </Formulario>
        </Modal>
      )}
    </Tarjeta>
  );
}

function Cierres() {
  const { datos, error } = useDatos('/caja/turnos');
  return (
    <Tarjeta titulo="Cierres de caja">
      <Aviso>{error}</Aviso>
      <div className="overflow-x-auto">
        <table className="tabla fichas fichas-2">
          <thead>
            <tr>
              <th>Apertura</th>
              <th>Cierre</th>
              <th>Abrió</th>
              <th>Cerró</th>
              <th className="text-right">Ventas</th>
              <th className="text-right">Esperado</th>
              <th className="text-right">Contado</th>
              <th className="text-right">Diferencia</th>
            </tr>
          </thead>
          <tbody>
            {datos?.map((t) => (
              <tr key={t.id}>
                <td data-t="Apertura">{fechaHora(t.abierto_en)}</td>
                <td data-t="Cierre">{t.cerrado_en ? fechaHora(t.cerrado_en) : 'Abierta'}</td>
                <td data-t="Abrió">{t.usuario_apertura}</td>
                <td data-t="Cerró">{t.usuario_cierre ?? '—'}</td>
                <td data-t="Ventas" className="text-right font-semibold">{pesos(t.total_ventas_c)}</td>
                <td data-t="Esperado" className="text-right">{t.cerrado_en ? pesos(t.efectivo_esperado_c) : '—'}</td>
                <td data-t="Contado" className="text-right">{t.cerrado_en ? pesos(t.efectivo_contado_c) : '—'}</td>
                <td data-t="Diferencia" className={`text-right font-semibold ${t.diferencia_c < 0 ? 'text-red-600' : ''}`}>
                  {t.cerrado_en ? pesos(t.diferencia_c) : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Tarjeta>
  );
}

function Configuracion() {
  const { actualizar } = useSesion();
  const { datos, error } = useDatos('/config');
  const [mensaje, setMensaje] = useState(null);

  async function respaldar() {
    try {
      const { archivo, aviso } = await api.post('/backup');
      setMensaje(aviso ? { tipo: 'alerta', texto: aviso } : { tipo: 'ok', texto: `Copia guardada: ${archivo}` });
    } catch (e) {
      setMensaje({ tipo: 'error', texto: e.message });
    }
  }

  return (
    <Tarjeta titulo="Configuración">
      <Aviso>{error}</Aviso>
      {datos && (
        <Formulario
          onGuardar={async (d) => {
            await api.put('/config', { nombre_negocio: d.nombre_negocio, login_activo: d.login_activo === 'on' });
            await actualizar();
            setMensaje({ tipo: 'ok', texto: 'Configuración guardada' });
          }}
        >
          <Campo etiqueta="Nombre del negocio" name="nombre_negocio" defaultValue={datos.nombre_negocio} required />
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" name="login_activo" defaultChecked={datos.login_activo} className="mt-0.5 size-4 accent-azul" />
            <span>
              Pedir PIN al entrar
              <span className="block text-slate-500">
                Si lo desactivás, esta PC entra directo como dueño. Desde otras PC se sigue pidiendo.
              </span>
            </span>
          </label>
        </Formulario>
      )}
      <hr className="my-5 border-slate-100" />
      <div className="flex flex-wrap gap-2">
        <Boton tipo="suave" onClick={respaldar}>
          Hacer copia de seguridad ahora
        </Boton>
        <OpcionesDemo />
      </div>
      {mensaje && (
        <div className="mt-4">
          <Aviso tipo={mensaje.tipo}>{mensaje.texto}</Aviso>
        </div>
      )}
      <hr className="my-5 border-slate-100" />
      <VersionInstalada />
    </Tarjeta>
  );
}
