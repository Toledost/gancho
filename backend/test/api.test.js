import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, beforeEach, test } from 'node:test';
import Database from 'better-sqlite3';
import { crearApp } from '../src/app.js';
import { iniciarDb } from '../src/db/conexion.js';
import { esMasNueva } from '../src/servicios/actualizacion.js';

// Cada test arranca con una base nueva y habla con la API real por HTTP.
const temporal = fs.mkdtempSync(path.join(os.tmpdir(), 'gancho-'));
let numero = 0;
let reinicios = 0;
let db, server, base, config, admin, cajero;

async function levantar(extra = {}) {
  if (server) {
    server.closeAllConnections();
    server.close();
    db.close();
  }
  const dir = path.join(temporal, String(++numero));
  config = {
    demo: false,
    rutaEnv: path.join(dir, '.env'),
    rutaDb: path.join(dir, 'carniceria.db'),
    dirBackups: path.join(dir, 'backups'),
    dirBackupsExtra: null,
    dirFrontend: path.join(dir, 'dist'),
    soporteUsuario: 'soporte',
    soportePassword: 'clave-segura-1',
    ...extra,
  };
  db = await iniciarDb(config);
  reinicios = 0;
  server = crearApp({ db, config, instancia: { reiniciar: () => reinicios++ } }).listen(0, '127.0.0.1');
  await new Promise((ok) => server.once('listening', ok));
  base = `http://127.0.0.1:${server.address().port}/api`;
}

function cliente() {
  let cookie = '';
  const pedir = async (metodo, ruta, body) => {
    const res = await fetch(base + ruta, {
      method: metodo,
      headers: { 'Content-Type': 'application/json', cookie },
      body: body && JSON.stringify(body),
    });
    const nueva = res.headers.get('set-cookie');
    if (nueva) cookie = nueva.split(';')[0];
    return { status: res.status, body: await res.json() };
  };
  return {
    get: (r) => pedir('GET', r),
    post: (r, b) => pedir('POST', r, b),
    put: (r, b) => pedir('PUT', r, b),
    del: (r) => pedir('DELETE', r),
  };
}

async function ok(promesa) {
  const r = await promesa;
  assert.ok(r.status < 300, `${r.status}: ${JSON.stringify(r.body)}`);
  return r.body;
}

const idAdmin = () => db.prepare("SELECT id FROM usuarios WHERE rol = 'admin'").pluck().get();
const stockDe = (id) => db.prepare('SELECT stock FROM cortes WHERE id = ?').pluck().get(id);
const costoDe = (id) => db.prepare('SELECT costo_c FROM cortes WHERE id = ?').pluck().get(id);

async function ingresar(id, pin, nuevo) {
  const c = cliente();
  await ok(c.post('/auth/pin', { usuario_id: id, pin }));
  await ok(c.post('/auth/cambiar-credencial', { actual: pin, nueva: nuevo }));
  return c;
}

const nuevoCorte = (datos = {}) =>
  ok(
    admin.post('/cortes', {
      plu: String(Math.random()).slice(2, 12),
      nombre: 'Asado',
      categoria: 'vacuno',
      unidad: 'kg',
      precio_c: 1_000_000,
      costo_c: 600_000,
      stock_inicial: 10_000,
      ...datos,
    }),
  );

const nuevaMedia = (datos = {}) =>
  ok(
    admin.post('/medias-reses', {
      fecha_ingreso: '2026-01-10',
      kg_entrada_g: 98_000,
      costo_total_c: 58_800_000,
      ...datos,
    }),
  );

beforeEach(async () => {
  await levantar();
  admin = await ingresar(idAdmin(), '0000', '4821');
  const { id } = await ok(admin.post('/usuarios', { nombre: 'Lucía', pin: '1111' }));
  cajero = await ingresar(id, '1111', '2580');
});

after(() => {
  server.closeAllConnections();
  server.close();
  db.close();
  fs.rmSync(temporal, { recursive: true, force: true });
});

test('el PIN inicial obliga a cambiarlo y bloquea tras 5 fallos', async () => {
  await levantar();
  const c = cliente();
  await ok(c.post('/auth/pin', { usuario_id: idAdmin(), pin: '0000' }));
  assert.equal((await c.get('/cortes')).body.codigo, 'DEBE_CAMBIAR_PIN');
  assert.equal((await c.post('/auth/cambiar-credencial', { actual: '0000', nueva: '0000' })).status, 400);
  await ok(c.post('/auth/cambiar-credencial', { actual: '0000', nueva: '4821' }));
  await ok(c.get('/cortes'));

  const otro = cliente();
  for (let i = 0; i < 5; i++) {
    assert.equal((await otro.post('/auth/pin', { usuario_id: idAdmin(), pin: '9999' })).status, 401);
  }
  assert.equal((await otro.post('/auth/pin', { usuario_id: idAdmin(), pin: '4821' })).status, 429);
});

test('el cajero no ve costos ni entra a lo del dueño', async () => {
  const corte = await nuevoCorte();
  const [visto] = await ok(cajero.get('/cortes'));
  assert.equal('costo_c' in visto, false);

  await ok(cajero.post('/caja/abrir', { monto_inicial_c: 0 }));
  await ok(cajero.post('/ventas', { medio_pago: 'qr', items: [{ corte_id: corte.id, cantidad: 500 }] }));
  assert.doesNotMatch(JSON.stringify(await ok(cajero.get('/ventas'))), /costo/);

  for (const ruta of ['/dashboard', '/medias-reses', '/usuarios', '/caja/turnos', '/config', '/auditoria', '/soporte/estado']) {
    assert.equal((await cajero.get(ruta)).status, 403, ruta);
  }
  assert.equal((await cajero.post('/ventas/1/anular', { motivo: 'x' })).status, 403);
  assert.equal((await cajero.post('/backup')).status, 403);
  assert.equal((await cliente().get('/cortes')).status, 401);
});

test('el superadmin queda oculto, y el admin solo gestiona cajeros', async () => {
  const estado = await ok(cliente().get('/auth/estado'));
  assert.ok(estado.usuarios.every((u) => u.rol !== 'superadmin'));
  assert.equal((await admin.post(`/usuarios/${idAdmin()}/reset`, { nueva: '1234' })).status, 404);
  assert.equal((await admin.post('/usuarios', { nombre: 'X', pin: '1234', rol: 'admin' })).status, 400);

  const soporte = cliente();
  await ok(soporte.post('/auth/soporte', { usuario: 'soporte', password: 'clave-segura-1' }));
  const sistema = await ok(soporte.get('/soporte/estado'));
  assert.equal(sistema.integridad, 'ok');
  assert.match(sistema.version, /^\d+\.\d+\.\d+$/);
  assert.equal(estado.version, sistema.version);
  assert.equal((await soporte.del(`/usuarios/${idAdmin()}`)).status, 409);
  await ok(soporte.post(`/usuarios/${idAdmin()}/reset`, { nueva: '1234' }));
  assert.equal((await admin.get('/cortes')).status, 401, 'el reset cierra las sesiones abiertas');
});

test('el ingreso directo solo funciona con el login desactivado', async () => {
  assert.equal((await cliente().post('/auth/directo')).status, 403);
  await ok(admin.put('/config', { login_activo: false }));
  const c = cliente();
  await ok(c.post('/auth/directo'));
  await ok(c.get('/dashboard'));
});

test('el desposte suma stock, calcula el rinde y reparte el costo', async () => {
  const asado = await nuevoCorte({ stock_inicial: 0, costo_c: 0 });
  const vacio = await nuevoCorte({ nombre: 'Vacío', stock_inicial: 0, costo_c: 0 });
  const media = await nuevaMedia({ numero: 12 });
  const r = await ok(
    admin.put(`/medias-reses/${media.id}/desposte`, {
      items: [
        { corte_id: asado.id, peso_g: 50_000 },
        { corte_id: vacio.id, peso_g: 21_500 },
      ],
    }),
  );
  assert.equal(r.rendido_g, 71_500);
  assert.equal(r.rinde_pct, 73);
  assert.equal(r.merma_g, 26_500);
  assert.equal(r.costo_kg_rendido_c, 822_378); // $588.000 / 71,5 kg
  assert.equal(stockDe(asado.id), 50_000);
  assert.equal(costoDe(asado.id), 822_378);
});

test('corregir o anular un desposte no duplica stock ni deforma el costo', async () => {
  const c = await nuevoCorte(); // 10 kg a $6.000
  const media = await nuevaMedia({ costo_total_c: 16_000_000 });
  const cargar = (peso_g) =>
    admin.put(`/medias-reses/${media.id}/desposte`, { items: [{ corte_id: c.id, peso_g }] });

  await ok(cargar(20_000)); // $8.000/kg
  assert.equal(stockDe(c.id), 30_000);
  assert.equal(costoDe(c.id), 733_333);

  await ok(cargar(10_000)); // $16.000/kg
  assert.equal(stockDe(c.id), 20_000);
  assert.ok(Math.abs(costoDe(c.id) - 1_100_000) <= 2);

  await ok(admin.put(`/medias-reses/${media.id}`, { ...media, costo_total_c: 8_000_000 })); // $8.000/kg
  assert.equal(stockDe(c.id), 20_000);
  assert.ok(Math.abs(costoDe(c.id) - 700_000) <= 3);

  await ok(admin.del(`/medias-reses/${media.id}`));
  assert.equal(stockDe(c.id), 10_000);
  assert.ok(Math.abs(costoDe(c.id) - 600_000) <= 4);
});

test('un desposte inválido no deja nada a medias', async () => {
  const c = await nuevoCorte();
  const media = await nuevaMedia();
  const items = [{ corte_id: c.id, peso_g: 1000 }];
  for (const malos of [
    [{ corte_id: c.id, peso_g: 98_001 }],
    [...items, ...items],
    [...items, { corte_id: 9999, peso_g: 1 }],
    [],
  ]) {
    assert.ok((await admin.put(`/medias-reses/${media.id}/desposte`, { items: malos })).status >= 400);
  }
  assert.equal(stockDe(c.id), 10_000);
});

test('vender exige caja abierta, descuenta stock y permite cobrar por importe', async () => {
  const c = await nuevoCorte({ precio_c: 822_400 });
  const venta = { medio_pago: 'efectivo', items: [{ corte_id: c.id, importe_c: 500_000 }] };
  assert.equal((await cajero.post('/ventas', venta)).body.codigo, 'CAJA_CERRADA');

  await ok(cajero.post('/caja/abrir', { monto_inicial_c: 100_000 }));
  assert.equal((await admin.post('/caja/abrir', { monto_inicial_c: 0 })).status, 409);
  const r = await ok(cajero.post('/ventas', venta));
  assert.equal(r.total_c, 500_000, 'cobra exactamente lo pedido');
  assert.equal(stockDe(c.id), 10_000 - 608);
});

test('se puede vender sin stock, con aviso', async () => {
  const c = await nuevoCorte({ stock_inicial: 500 });
  await ok(cajero.post('/caja/abrir', { monto_inicial_c: 0 }));
  const r = await ok(cajero.post('/ventas', { medio_pago: 'qr', items: [{ corte_id: c.id, cantidad: 800 }] }));
  assert.equal(r.avisos.length, 1);
  assert.equal(stockDe(c.id), -300);
});

test('una venta con un renglón inválido se revierte entera', async () => {
  const c = await nuevoCorte();
  await ok(cajero.post('/caja/abrir', { monto_inicial_c: 0 }));
  const items = [{ corte_id: c.id, cantidad: 500 }];
  assert.equal((await cajero.post('/ventas', { medio_pago: 'qr', items: [...items, { corte_id: 999, cantidad: 1 }] })).status, 404);
  assert.equal((await cajero.post('/ventas', { medio_pago: 'qr', items, total_esperado_c: 1 })).body.codigo, 'PRECIO_CAMBIADO');
  assert.equal(stockDe(c.id), 10_000);
  assert.equal(db.prepare('SELECT COUNT(*) FROM ventas').pluck().get(), 0);
});

test('el cierre de caja calcula el efectivo esperado y la diferencia', async () => {
  const c = await nuevoCorte();
  await ok(cajero.post('/caja/abrir', { monto_inicial_c: 100_000 }));
  for (const medio_pago of ['efectivo', 'debito']) {
    await ok(cajero.post('/ventas', { medio_pago, items: [{ corte_id: c.id, cantidad: 1000 }] }));
  }
  await ok(cajero.post('/caja/movimientos', { tipo: 'retiro', monto_c: 200_000, motivo: 'Hielo' }));
  const cierre = await ok(cajero.post('/caja/cerrar', { efectivo_contado_c: 890_000 }));
  assert.equal(cierre.efectivo_esperado_c, 900_000);
  assert.equal(cierre.diferencia_c, -10_000);
});

test('un cajero no cierra la caja que abrió otra persona', async () => {
  await ok(admin.post('/caja/abrir', { monto_inicial_c: 0 }));
  assert.equal((await cajero.post('/caja/cerrar', { efectivo_contado_c: 0 })).status, 403);
});

test('anular una venta devuelve stock y, si el turno cerró, saca la plata de la caja actual', async () => {
  const c = await nuevoCorte();
  await ok(cajero.post('/caja/abrir', { monto_inicial_c: 0 }));
  const v = await ok(cajero.post('/ventas', { medio_pago: 'efectivo', items: [{ corte_id: c.id, cantidad: 1000 }] }));
  await ok(cajero.post('/caja/cerrar', { efectivo_contado_c: 1_000_000 }));

  assert.equal((await admin.post(`/ventas/${v.id}/anular`, { motivo: 'Error' })).body.codigo, 'CAJA_CERRADA');
  assert.equal(stockDe(c.id), 9_000);

  await ok(admin.post('/caja/abrir', { monto_inicial_c: 5_000_000 }));
  assert.equal((await admin.post(`/ventas/${v.id}/anular`, {})).status, 400, 'el motivo es obligatorio');
  await ok(admin.post(`/ventas/${v.id}/anular`, { motivo: 'Error' }));
  assert.equal((await admin.post(`/ventas/${v.id}/anular`, { motivo: 'Error' })).status, 409);
  assert.equal(stockDe(c.id), 10_000);
  assert.equal((await ok(admin.get('/caja/actual'))).efectivo_esperado_c, 4_000_000);
  assert.ok((await ok(admin.get('/auditoria'))).some((a) => a.accion === 'anulacion_venta'));
});

test('el ajuste manual exige motivo y queda auditado', async () => {
  const c = await nuevoCorte();
  assert.equal((await admin.post(`/cortes/${c.id}/ajuste`, { stock_nuevo: 9_500 })).status, 400);
  await ok(admin.post(`/cortes/${c.id}/ajuste`, { stock_nuevo: 9_500, motivo: 'Conteo' }));
  assert.equal(stockDe(c.id), 9_500);
  assert.ok((await ok(admin.get('/auditoria'))).some((a) => a.accion === 'ajuste_stock'));
});

test('nadie puede apagar el servidor sin la clave de la instancia', async () => {
  assert.equal((await admin.del('/instancia')).status, 403);
  assert.equal((await admin.get('/instancia')).status, 403);
});

test('actualización: compara versiones, avisa sin internet y no pisa la carpeta de desarrollo', async () => {
  assert.ok(esMasNueva('0.2.10', '0.2.9') && esMasNueva('1.0.0', '0.9.9'));
  assert.ok(!esMasNueva('0.2.1', '0.2.1') && !esMasNueva('0.2.9', '0.3.0'));

  const publicar = (version) => (config.urlVersion = `data:application/json,{"version":"${version}"}`);
  const buscar = () => admin.post('/actualizacion/buscar', { forzar: true });
  publicar('999.0.0');
  assert.equal((await ok(buscar())).nueva, '999.0.0');
  publicar('0.0.1');
  assert.equal((await ok(buscar())).nueva, null);
  assert.equal((await admin.post('/actualizacion')).status, 409, 'no hay nada para instalar');
  config.urlVersion = 'http://127.0.0.1:1/';
  assert.equal((await buscar()).status, 503);

  publicar('999.0.0');
  assert.equal((await ok(admin.get('/auth/estado'))).desarrollo, false);
  config.desarrollo = true;
  assert.equal((await ok(admin.get('/auth/estado'))).desarrollo, true);
  assert.equal((await admin.post('/actualizacion')).status, 409);
  assert.equal((await ok(admin.get('/actualizacion'))).fase, null);
  assert.equal((await cajero.post('/actualizacion')).status, 403);
  assert.equal((await cajero.post('/actualizacion/buscar')).status, 403);
});

test('cambiar a la demo: solo cambia DEMO en el .env, y no con la caja abierta', async () => {
  const previo = 'PORT=3000\r\nDEMO=false\r\nBACKUP_DIR_EXTRA=\r\n';
  fs.writeFileSync(config.rutaEnv, previo);
  assert.equal((await cajero.post('/modo', { demo: true })).status, 403);
  assert.equal((await admin.post('/modo', {})).status, 400);
  assert.equal((await admin.post('/modo', { demo: false })).status, 409);
  assert.equal((await admin.post('/demo/reiniciar')).status, 409, 'jamás borrar los datos reales');

  await ok(admin.post('/caja/abrir', { monto_inicial_c: 0 }));
  assert.equal((await admin.post('/modo', { demo: true })).status, 409);
  await ok(admin.post('/caja/cerrar', { efectivo_contado_c: 0 }));
  assert.equal(fs.readFileSync(config.rutaEnv, 'utf8'), previo);
  assert.equal(reinicios, 0);

  await ok(admin.post('/modo', { demo: true }));
  assert.equal(fs.readFileSync(config.rutaEnv, 'utf8'), previo.replace('DEMO=false', 'DEMO=true'));
  assert.equal(reinicios, 1);
});

test('reiniciar la demo borra lo cargado y conserva usuarios y sesión', async () => {
  await levantar({ demo: true });
  admin = await ingresar(idAdmin(), '0000', '4821');
  const contar = () => ['cortes', 'ventas', 'usuarios'].map((t) => db.prepare(`SELECT COUNT(*) FROM ${t}`).pluck().get());
  const antes = contar();
  await nuevoCorte();
  await ok(admin.post('/demo/reiniciar'));
  assert.deepEqual(contar(), antes);
  assert.equal((await ok(admin.get('/dashboard?dias=7'))).medias_reses[0].rendido_g, 71_500);
});

test('el backup es una base válida con los datos', async () => {
  await levantar({ dirBackupsExtra: path.join(temporal, 'extra') });
  admin = await ingresar(idAdmin(), '0000', '4821');
  await nuevoCorte();
  const { archivo, aviso } = await ok(admin.post('/backup'));
  assert.equal(aviso, null);
  for (const dir of [config.dirBackups, config.dirBackupsExtra]) {
    const copia = new Database(path.join(dir, archivo), { readonly: true });
    assert.equal(copia.prepare('SELECT COUNT(*) FROM cortes').pluck().get(), 1);
    copia.close();
  }
});

test('la demo muestra la media res 12 y el stock coincide con sus movimientos', async () => {
  await levantar({ demo: true });
  admin = await ingresar(idAdmin(), '0000', '4821');
  const d = await ok(admin.get('/dashboard?dias=7'));
  const m = d.medias_reses[0];
  assert.deepEqual([m.numero, m.kg_entrada_g, m.rendido_g, m.rinde_pct], [12, 98_000, 71_500, 73]);
  assert.equal(Math.max(...d.cortes.map((c) => c.ritmo_pct)), 100);
  for (const c of d.cortes) {
    const suma = db.prepare('SELECT SUM(cantidad) FROM stock_movimientos WHERE corte_id = ?').pluck().get(c.id);
    assert.equal(suma, c.stock, c.nombre);
    assert.ok(c.stock >= 0 && c.margen_pct > 0, `${c.nombre}: ${JSON.stringify(c)}`);
  }
});
