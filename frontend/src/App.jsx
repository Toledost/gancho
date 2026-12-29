import { Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { AvisoActualizacion } from './components/Actualizacion.jsx';
import { FranjaDemo } from './components/ModoDemo.jsx';
import { useSesion } from './context/Sesion.jsx';
import Caja from './pages/Caja.jsx';
import CambiarCredencial from './pages/CambiarCredencial.jsx';
import Cortes from './pages/Cortes.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Login from './pages/Login.jsx';
import MediasReses from './pages/MediasReses.jsx';
import Soporte, { LoginSoporte } from './pages/Soporte.jsx';
import Vender from './pages/Vender.jsx';

const PAGINAS = [
  { ruta: '/', texto: 'Dashboard', Pagina: Dashboard, roles: ['admin'] },
  { ruta: '/vender', texto: 'Vender', Pagina: Vender, roles: ['admin', 'cajero'] },
  { ruta: '/medias-reses', texto: 'Medias Reses', corto: 'Medias', Pagina: MediasReses, roles: ['admin'] },
  { ruta: '/cortes', texto: 'Cortes y Stock', corto: 'Cortes', Pagina: Cortes, roles: ['admin', 'cajero'] },
  { ruta: '/caja', texto: 'Caja y Usuarios', corto: 'Caja', textoCajero: 'Caja', Pagina: Caja, roles: ['admin', 'cajero'] },
];

export default function App() {
  const { usuario } = useSesion();
  const { pathname } = useLocation();
  const enSoporte = pathname === '/soporte';

  if (enSoporte && usuario?.rol !== 'superadmin') return <LoginSoporte />;
  if (!usuario) return <Login />;
  if (usuario.debe_cambiar_pin) return <CambiarCredencial />;
  if (usuario.rol === 'superadmin') {
    return enSoporte ? (
      <Marco paginas={[]}>
        <Soporte />
      </Marco>
    ) : (
      <Navigate to="/soporte" replace />
    );
  }

  const paginas = PAGINAS.filter((p) => p.roles.includes(usuario.rol));
  return (
    <Marco paginas={paginas}>
      <Routes>
        {paginas.map(({ ruta, Pagina }) => (
          <Route key={ruta} path={ruta} element={<Pagina />} />
        ))}
        <Route path="*" element={<Navigate to={paginas[0].ruta} replace />} />
      </Routes>
    </Marco>
  );
}

function Marco({ paginas, children }) {
  const { usuario, nombre_negocio, desarrollo, salir } = useSesion();
  return (
    <>
      <FranjaDemo />
      {usuario.rol !== 'cajero' && !desarrollo && <AvisoActualizacion />}
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <strong className="text-lg">{nombre_negocio}</strong>
          <nav className="order-last flex w-full justify-between overflow-x-auto lg:order-none lg:justify-start lg:gap-1 lg:w-auto lg:flex-1">
            {paginas.map((p) => (
              <NavLink
                key={p.ruta}
                to={p.ruta}
                end
                className={({ isActive }) =>
                  `rounded-xl px-2 py-2.5 text-sm font-medium whitespace-nowrap transition sm:px-3 lg:py-2 ${
                    isActive ? 'bg-azul text-white' : 'text-slate-600 hover:bg-slate-100'
                  }`
                }
              >
                <span className="lg:hidden">{p.corto ?? p.texto}</span>
                <span className="hidden lg:inline">{(usuario.rol === 'cajero' && p.textoCajero) || p.texto}</span>
              </NavLink>
            ))}
          </nav>
          <span className="ml-auto text-sm text-slate-500">
            {usuario.nombre}
            <button type="button" onClick={salir} className="-mr-2 ml-1 px-2 py-2 font-medium text-azul hover:underline">
              Salir
            </button>
          </span>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6">{children}</main>
    </>
  );
}
