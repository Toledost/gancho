import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useDatos } from '../api/cliente.js';
import { Aviso, Barra, Opciones, Tarjeta } from '../components/ui.jsx';
import { cantidad, kg, pct, pesos } from '../utils/formato.js';

const PERIODOS = [
  [1, 'Hoy'],
  [7, '7 días'],
  [30, '30 días'],
];

export default function Dashboard() {
  const [dias, setDias] = useState(7);
  const { datos, error } = useDatos(`/dashboard?dias=${dias}`);

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Dashboard</h1>
        <Opciones etiqueta="Período de ventas" opciones={PERIODOS} valor={dias} onCambio={setDias} />
      </div>
      <Aviso>{error}</Aviso>
      {datos && (
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-3">
          <TarjetaMedia medias={datos.medias_reses} />
          <TarjetaStock cortes={datos.cortes} />
          <TarjetaRitmo cortes={datos.cortes} />
        </div>
      )}
    </>
  );
}

function TarjetaMedia({ medias }) {
  const [elegida, setElegida] = useState(null);
  const m = medias.find((x) => x.id === elegida) ?? medias[0];
  if (!m) {
    return (
      <Tarjeta titulo="Media res">
        <p className="text-sm text-slate-500">
          Todavía no hay ninguna.{' '}
          <Link to="/medias-reses" className="font-medium text-azul">
            Cargar la primera
          </Link>
        </p>
      </Tarjeta>
    );
  }
  return (
    <Tarjeta
      titulo={`Media res N° ${m.numero}`}
      accion={
        medias.length > 1 && (
          <select
            aria-label="Elegir media res"
            value={m.id}
            onChange={(e) => setElegida(Number(e.target.value))}
            className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-sm any-pointer-coarse:py-2 any-pointer-coarse:text-base"
          >
            {medias.map((x) => (
              <option key={x.id} value={x.id}>
                N° {x.numero}
              </option>
            ))}
          </select>
        )
      }
    >
      <div className="mb-4 flex items-baseline justify-between px-1">
        <span className="text-slate-600">Entró</span>
        <span className="text-2xl font-bold tabular-nums">{kg(m.kg_entrada_g)}</span>
      </div>
      <div className="rounded-2xl bg-azul p-5 text-white">
        {m.rinde_pct === null ? (
          <p className="font-medium">Falta cargar el desposte</p>
        ) : (
          <>
            <div className="flex items-baseline justify-between">
              <span>Rindió</span>
              <span className="text-3xl font-bold tabular-nums">{kg(m.rendido_g)}</span>
            </div>
            <p className="mt-1 text-right text-sm text-white/85 tabular-nums">{pct(m.rinde_pct)} de rinde</p>
          </>
        )}
      </div>
      {m.rinde_pct !== null && (
        <dl className="mt-4 space-y-1.5 px-1 text-sm text-slate-600 tabular-nums">
          <div className="flex justify-between">
            <dt>Merma</dt>
            <dd>{kg(m.merma_g)}</dd>
          </div>
          <div className="flex justify-between">
            <dt>Costo real por kg</dt>
            <dd>{pesos(m.costo_kg_rendido_c)}</dd>
          </div>
        </dl>
      )}
    </Tarjeta>
  );
}

function TarjetaStock({ cortes }) {
  return (
    <Tarjeta titulo="Stock por corte">
      <table className="tabla">
        <thead>
          <tr>
            <th>Corte</th>
            <th className="text-right">Salió</th>
            <th className="pr-0! text-right">Te queda</th>
          </tr>
        </thead>
        <tbody>
          {cortes.map((c) => (
            <tr key={c.id}>
              <td className="font-medium">{c.nombre}</td>
              <td className="text-right whitespace-nowrap text-slate-600">{cantidad(c.salio, c.unidad)}</td>
              <td className={`pr-0! text-right font-bold whitespace-nowrap ${c.stock < 0 ? 'text-red-600' : 'text-azul'}`}>
                {cantidad(c.stock, c.unidad)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Tarjeta>
  );
}

function TarjetaRitmo({ cortes }) {
  return (
    <Tarjeta titulo="Ritmo de venta / Margen">
      <ul className="space-y-5">
        {cortes.map((c) => (
          <li key={c.id} className="space-y-2">
            <h3 className="font-semibold">{c.nombre}</h3>
            <Barra etiqueta="Ritmo de venta" valor={c.ritmo_pct} texto={cantidad(c.salio, c.unidad)} color="bg-azul" />
            <Barra
              etiqueta="Margen"
              valor={c.margen_pct ?? 0}
              texto={c.margen_pct === null ? 'falta costo' : pct(c.margen_pct)}
              color="bg-tinta"
            />
          </li>
        ))}
      </ul>
    </Tarjeta>
  );
}
