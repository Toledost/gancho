import { ErrorApp } from '../utils/errores.js';
import { ahora } from '../utils/fechas.js';
import { costoPorKg, porcentaje } from '../utils/unidades.js';
import { entero, fecha, lista, texto } from '../utils/validar.js';
import { auditar } from './auditoria.js';
import { moverStock, obtenerCorte } from './stock.js';

const SELECT = `
  SELECT m.*, COALESCE((SELECT SUM(peso_g) FROM desposte_detalle WHERE media_res_id = m.id), 0) AS rendido_g
  FROM medias_reses m`;

/** Rinde, merma y costos se calculan siempre: nunca se guardan. */
function conCalculos(m) {
  const despostada = m.rendido_g > 0;
  return {
    ...m,
    merma_g: despostada ? m.kg_entrada_g - m.rendido_g : null,
    rinde_pct: despostada ? porcentaje(m.rendido_g, m.kg_entrada_g) : null,
    costo_kg_entrada_c: costoPorKg(m.costo_total_c, m.kg_entrada_g),
    costo_kg_rendido_c: despostada ? costoPorKg(m.costo_total_c, m.rendido_g) : null,
  };
}

export function listarMedias(db) {
  return db.prepare(`${SELECT} ORDER BY m.numero DESC`).all().map(conCalculos);
}

export function siguienteNumero(db) {
  return db.prepare('SELECT COALESCE(MAX(numero), 0) + 1 FROM medias_reses').pluck().get();
}

function detalle(db, id) {
  return db
    .prepare(
      `SELECT d.corte_id, c.nombre, d.peso_g, d.costo_kg_c FROM desposte_detalle d
       JOIN cortes c ON c.id = d.corte_id WHERE d.media_res_id = ? ORDER BY d.id`,
    )
    .all(id);
}

export function obtenerMedia(db, id) {
  const media = db.prepare(`${SELECT} WHERE m.id = ?`).get(id);
  if (!media) throw new ErrorApp(404, 'La media res no existe');
  return { ...conCalculos(media), desposte: detalle(db, id) };
}

function obtenerVigente(db, id) {
  const media = obtenerMedia(db, id);
  if (media.estado === 'anulada') throw new ErrorApp(409, 'La media res está anulada');
  return media;
}

function validarMedia(db, datos, idActual = 0) {
  const media = {
    numero: entero(datos.numero ?? siguienteNumero(db), 'Número', { min: 1 }),
    proveedor: texto(datos.proveedor, 'Proveedor', { opcional: true }),
    fecha_ingreso: fecha(datos.fecha_ingreso, 'Fecha de ingreso'),
    kg_entrada_g: entero(datos.kg_entrada_g, 'Kg que entró', { min: 1 }),
    costo_total_c: entero(datos.costo_total_c, 'Costo total'),
  };
  if (db.prepare('SELECT 1 FROM medias_reses WHERE numero = ? AND id <> ?').get(media.numero, idActual)) {
    throw new ErrorApp(409, `Ya existe la media res N° ${media.numero}`);
  }
  return media;
}

export function crearMediaRes(db, datos) {
  const media = validarMedia(db, datos);
  const { lastInsertRowid } = db
    .prepare(
      `INSERT INTO medias_reses (numero, proveedor, fecha_ingreso, kg_entrada_g, costo_total_c)
       VALUES (@numero, @proveedor, @fecha_ingreso, @kg_entrada_g, @costo_total_c)`,
    )
    .run(media);
  return obtenerMedia(db, Number(lastInsertRowid));
}

export function editarMediaRes(db, id, datos, usuario) {
  return db.transaction(() => {
    const previa = obtenerVigente(db, id);
    const media = validarMedia(db, { numero: previa.numero, ...datos }, id);
    if (media.kg_entrada_g < previa.rendido_g) {
      throw new ErrorApp(400, 'Los kg que entraron no pueden ser menos que los rendidos');
    }
    db.prepare(
      `UPDATE medias_reses SET numero = @numero, proveedor = @proveedor, fecha_ingreso = @fecha_ingreso,
         kg_entrada_g = @kg_entrada_g, costo_total_c = @costo_total_c WHERE id = @id`,
    ).run({ ...media, id });
    // Si cambió el costo, hay que volver a repartirlo entre los cortes.
    if (media.costo_total_c !== previa.costo_total_c && previa.desposte.length) {
      guardarDesposte(db, id, previa.desposte, usuario);
    }
    return obtenerMedia(db, id);
  })();
}

function revertirDesposte(db, media, usuario, motivo, momento) {
  for (const d of media.desposte) {
    moverStock(db, {
      corte_id: d.corte_id,
      tipo: 'anulacion_desposte',
      cantidad: -d.peso_g,
      costo_unitario_c: d.costo_kg_c,
      referencia_id: media.id,
      usuario,
      motivo,
      fecha: momento,
    });
  }
  db.prepare('DELETE FROM desposte_detalle WHERE media_res_id = ?').run(media.id);
}

/** Carga o reemplaza el desposte completo: revierte el anterior y aplica el nuevo. */
export function guardarDesposte(db, id, items, usuario, momento = ahora()) {
  return db.transaction(() => {
    const media = obtenerVigente(db, id);
    const vistos = new Set();
    for (const item of lista(items, 'Desposte')) {
      const corte = obtenerCorte(db, entero(item.corte_id, 'Corte', { min: 1 }));
      entero(item.peso_g, `Peso de ${corte.nombre}`, { min: 1 });
      if (corte.unidad !== 'kg') throw new ErrorApp(400, `${corte.nombre} no se vende por kg`);
      if (vistos.has(corte.id)) throw new ErrorApp(400, `${corte.nombre} está repetido`);
      vistos.add(corte.id);
    }
    const rendido = items.reduce((suma, i) => suma + i.peso_g, 0);
    if (rendido > media.kg_entrada_g) {
      throw new ErrorApp(400, 'El desposte suma más kg de los que entraron');
    }

    if (media.desposte.length) {
      revertirDesposte(db, media, usuario, 'Corrección de desposte', momento);
      auditar(db, usuario, 'correccion_desposte', 'medias_reses', id, { antes_g: media.rendido_g, ahora_g: rendido });
    }

    const costo = costoPorKg(media.costo_total_c, rendido);
    const insertar = db.prepare(
      'INSERT INTO desposte_detalle (media_res_id, corte_id, peso_g, costo_kg_c) VALUES (?, ?, ?, ?)',
    );
    for (const { corte_id, peso_g } of items) {
      insertar.run(id, corte_id, peso_g, costo);
      moverStock(db, {
        corte_id,
        tipo: 'desposte',
        cantidad: peso_g,
        costo_unitario_c: costo,
        referencia_id: id,
        usuario,
        fecha: momento,
      });
    }
    db.prepare("UPDATE medias_reses SET estado = 'despostada' WHERE id = ?").run(id);
    return obtenerMedia(db, id);
  })();
}

export function anularMediaRes(db, id, usuario) {
  db.transaction(() => {
    const media = obtenerVigente(db, id);
    revertirDesposte(db, media, usuario, `Anulación media res N° ${media.numero}`, ahora());
    db.prepare("UPDATE medias_reses SET estado = 'anulada' WHERE id = ?").run(id);
    auditar(db, usuario, 'anulacion_media_res', 'medias_reses', id, {
      numero: media.numero,
      desposte: media.desposte,
    });
  })();
}
