import { useSesion } from '../context/Sesion.jsx';

/** Pie de todas las pantallas: versión instalada y autoría. */
export default function Firma({ children }) {
  const { version } = useSesion();
  return (
    <footer className="py-8 text-center text-xs text-slate-500">
      <p>Gancho {version}</p>
      {children}
      <p className="mt-3">Desarrollado por @toledo.st</p>
      <p className="mt-1 font-serif text-sm font-black tracking-[2px]">[ST+NB]</p>
    </footer>
  );
}
