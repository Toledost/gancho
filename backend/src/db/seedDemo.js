import { abrirTurno, cerrarTurno, resumenTurno, turnoAbierto } from '../servicios/caja.js';
import { crearCorte } from '../servicios/cortes.js';
import { crearMediaRes, guardarDesposte } from '../servicios/desposte.js';
import { crearVenta } from '../servicios/ventas.js';
import { ahora, fechaHaceDias } from '../utils/fechas.js';
import { hashear } from '../utils/hash.js';

const PESOS = 100;

// plu, nombre, categoría, unidad, precio $, costo $, stock inicial (g o unidades)
const CORTES = [
  ['101', 'Asado', 'vacuno', 'kg', 14500, 0, 0],
  ['102', 'Vacío', 'vacuno', 'kg', 17900, 0, 0],
  ['103', 'Nalga', 'vacuno', 'kg', 16800, 0, 0],
  ['104', 'Bife', 'vacuno', 'kg', 15600, 0, 0],
  ['105', 'Cuadrada', 'vacuno', 'kg', 14900, 0, 0],
  ['106', 'Paleta', 'vacuno', 'kg', 12900, 0, 0],
  ['107', 'Picada común', 'vacuno', 'kg', 9900, 0, 0],
  ['201', 'Bondiola', 'cerdo', 'kg', 11800, 7600, 9500],
  ['301', 'Pata y muslo', 'pollo', 'kg', 4900, 3300, 14000],
  ['401', 'Chorizo', 'embutidos', 'kg', 9800, 6100, 8000],
  ['501', 'Maple de huevos', 'otros', 'unidad', 7500, 5600, 12],
];

// Gramos por corte. La N° 12 suma 71.500 g sobre 98.000 g de entrada.
const DESPOSTES = [
  { numero: 11, dias: 13, entrada: 94000, pagoKg: 5900, pesos: [13500, 6200, 9000, 11700, 7600, 9800, 9700], vende: 12 },
  { numero: 12, dias: 6, entrada: 98000, pagoKg: 6000, pesos: [14200, 6800, 9500, 12400, 8100, 10300, 10200], vende: 5 },
];

/** Generador fijo: la demo muestra siempre los mismos números. */
function crearAzar(semilla) {
  let s = semilla;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

export function seedDemo(db) {
  if (db.prepare('SELECT 1 FROM cortes').get()) return;

  db.transaction(() => {
    const admin = db.prepare("SELECT * FROM usuarios WHERE rol = 'admin'").get();
    // Al reiniciar la demo los usuarios se conservan.
    const cajeroId =
      db.prepare("SELECT id FROM usuarios WHERE rol = 'cajero' ORDER BY id").pluck().get() ??
      db.prepare("INSERT INTO usuarios (nombre, rol, pin_hash) VALUES ('Lucía', 'cajero', ?)").run(hashear('1234'))
        .lastInsertRowid;
    const cajero = { id: Number(cajeroId), rol: 'cajero' };

    const cortes = CORTES.map(([plu, nombre, categoria, unidad, precio, costo, stock]) =>
      crearCorte(
        db,
        { plu, nombre, categoria, unidad, precio_c: precio * PESOS, costo_c: costo * PESOS, stock_inicial: stock },
        admin,
      ),
    );

    const azar = crearAzar(12);
    // Los primeros cortes salen más, para que el ritmo de venta tenga contraste.
    const elegir = () => cortes[Math.floor(azar() ** 1.5 * cortes.length)];
    const medios = ['efectivo', 'efectivo', 'debito', 'transferencia', 'qr'];

    for (const d of DESPOSTES) {
      const media = crearMediaRes(
        db,
        {
          numero: d.numero,
          proveedor: 'Frigorífico Don Ramón',
          fecha_ingreso: fechaHaceDias(d.dias),
          kg_entrada_g: d.entrada,
          costo_total_c: (d.entrada / 1000) * d.pagoKg * PESOS,
        },
        admin,
      );
      guardarDesposte(
        db,
        media.id,
        d.pesos.map((peso_g, i) => ({ corte_id: cortes[i].id, peso_g })),
        admin,
        `${fechaHaceDias(d.dias)} 08:00:00`,
      );

      const hasta = d.numero === 12 ? 0 : 7;
      for (let dia = d.vende; dia >= hasta; dia--) {
        const fecha = fechaHaceDias(dia);
        const momento = (hora) => (dia === 0 ? ahora() : `${fecha} ${String(hora).padStart(2, '0')}:15:00`);
        abrirTurno(db, 20000 * PESOS, cajero, momento(8));

        const tickets = dia === 0 ? 4 : 9;
        for (let t = 0; t < tickets; t++) {
          const items = new Map();
          for (let i = 0; i < 1 + Math.floor(azar() * 2); i++) {
            const corte = elegir();
            const cantidad = corte.unidad === 'kg' ? 300 + Math.floor(azar() * 180) * 5 : 1;
            const stock = db.prepare('SELECT stock FROM cortes WHERE id = ?').pluck().get(corte.id);
            if (stock > cantidad) items.set(corte.id, { corte_id: corte.id, cantidad });
          }
          if (!items.size) continue;
          crearVenta(
            db,
            { medio_pago: medios[Math.floor(azar() * medios.length)], items: [...items.values()] },
            cajero,
            momento(9 + t),
          );
        }

        // El turno de hoy queda abierto para poder vender apenas se levanta la demo.
        if (dia > 0) {
          const turno = turnoAbierto(db);
          cerrarTurno(db, resumenTurno(db, turno).efectivo_esperado_c, cajero, momento(20));
        }
      }
    }
  })();
}
