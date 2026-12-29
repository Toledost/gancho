import { api } from '../api/cliente.js';
import { leerPesos } from '../utils/formato.js';
import { Campo, Formulario, Tarjeta } from './ui.jsx';

export default function AbrirCaja({ onAbierta }) {
  return (
    <Tarjeta titulo="La caja está cerrada" className="mx-auto max-w-md">
      <Formulario
        boton="Abrir caja"
        onGuardar={(d) => api.post('/caja/abrir', { monto_inicial_c: leerPesos(d.monto) }).then(onAbierta)}
      >
        <Campo
          etiqueta="Efectivo inicial ($)"
          name="monto"
          inputMode="decimal"
          defaultValue="0"
          required
          autoFocus
          onFocus={(e) => e.target.select()}
          ayuda="La plata que hay en el cajón para dar cambio."
        />
      </Formulario>
    </Tarjeta>
  );
}
