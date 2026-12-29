-- Sufijos: _g = gramos, _c = centavos. Siempre enteros.
-- "stock" y "cantidad" son gramos si el corte es por kg, o unidades si es por unidad.
-- Fechas: texto en hora local 'AAAA-MM-DD HH:MM:SS'.

CREATE TABLE configuracion (
  clave TEXT PRIMARY KEY,
  valor TEXT NOT NULL
) STRICT;

INSERT INTO configuracion (clave, valor) VALUES
  ('login_activo', '1'),
  ('nombre_negocio', 'Carnicería');

CREATE TABLE usuarios (
  id INTEGER PRIMARY KEY,
  nombre TEXT NOT NULL,
  usuario TEXT UNIQUE,              -- solo superadmin
  rol TEXT NOT NULL CHECK (rol IN ('superadmin', 'admin', 'cajero')),
  pin_hash TEXT,
  password_hash TEXT,               -- solo superadmin
  debe_cambiar_pin INTEGER NOT NULL DEFAULT 0,
  intentos_fallidos INTEGER NOT NULL DEFAULT 0,
  bloqueado_hasta TEXT,
  activo INTEGER NOT NULL DEFAULT 1,
  creado_en TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
) STRICT;

CREATE TABLE sesiones (
  token_hash TEXT PRIMARY KEY,
  usuario_id INTEGER NOT NULL REFERENCES usuarios(id),
  expira_en TEXT NOT NULL
) STRICT;

CREATE TABLE cortes (
  id INTEGER PRIMARY KEY,
  plu TEXT NOT NULL UNIQUE,
  nombre TEXT NOT NULL,
  categoria TEXT NOT NULL CHECK (categoria IN ('vacuno', 'cerdo', 'pollo', 'embutidos', 'otros')),
  unidad TEXT NOT NULL CHECK (unidad IN ('kg', 'unidad')),
  precio_c INTEGER NOT NULL CHECK (precio_c >= 0),            -- por kg o por unidad
  costo_c INTEGER NOT NULL DEFAULT 0 CHECK (costo_c >= 0),    -- 0 = desconocido
  stock INTEGER NOT NULL DEFAULT 0,                           -- puede ser negativo
  activo INTEGER NOT NULL DEFAULT 1
) STRICT;

CREATE TABLE stock_movimientos (
  id INTEGER PRIMARY KEY,
  corte_id INTEGER NOT NULL REFERENCES cortes(id),
  tipo TEXT NOT NULL CHECK (tipo IN
    ('inicial', 'compra', 'ajuste', 'desposte', 'anulacion_desposte', 'venta', 'anulacion_venta')),
  cantidad INTEGER NOT NULL,
  stock_resultante INTEGER NOT NULL,
  referencia_id INTEGER,            -- media_res o venta, según el tipo
  usuario_id INTEGER REFERENCES usuarios(id),
  motivo TEXT,
  fecha TEXT NOT NULL
) STRICT;
CREATE INDEX idx_stock_mov_corte ON stock_movimientos (corte_id, id);

CREATE TABLE medias_reses (
  id INTEGER PRIMARY KEY,
  numero INTEGER NOT NULL UNIQUE,
  proveedor TEXT NOT NULL DEFAULT '',
  fecha_ingreso TEXT NOT NULL,      -- 'AAAA-MM-DD'
  kg_entrada_g INTEGER NOT NULL CHECK (kg_entrada_g > 0),
  costo_total_c INTEGER NOT NULL CHECK (costo_total_c >= 0),
  estado TEXT NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'despostada', 'anulada'))
) STRICT;

CREATE TABLE desposte_detalle (
  id INTEGER PRIMARY KEY,
  media_res_id INTEGER NOT NULL REFERENCES medias_reses(id),
  corte_id INTEGER NOT NULL REFERENCES cortes(id),
  peso_g INTEGER NOT NULL CHECK (peso_g > 0),
  costo_kg_c INTEGER NOT NULL,      -- costo aplicado, necesario para poder revertirlo
  UNIQUE (media_res_id, corte_id)
) STRICT;

CREATE TABLE caja_turnos (
  id INTEGER PRIMARY KEY,
  usuario_apertura_id INTEGER NOT NULL REFERENCES usuarios(id),
  usuario_cierre_id INTEGER REFERENCES usuarios(id),
  abierto_en TEXT NOT NULL,
  cerrado_en TEXT,
  monto_inicial_c INTEGER NOT NULL CHECK (monto_inicial_c >= 0),
  efectivo_esperado_c INTEGER,      -- se congelan al cerrar
  efectivo_contado_c INTEGER,
  diferencia_c INTEGER
) STRICT;
-- La base garantiza un único turno abierto.
CREATE UNIQUE INDEX idx_unico_turno_abierto ON caja_turnos ((cerrado_en IS NULL)) WHERE cerrado_en IS NULL;

CREATE TABLE caja_movimientos (
  id INTEGER PRIMARY KEY,
  turno_id INTEGER NOT NULL REFERENCES caja_turnos(id),
  tipo TEXT NOT NULL CHECK (tipo IN ('ingreso', 'retiro')),
  monto_c INTEGER NOT NULL CHECK (monto_c > 0),
  motivo TEXT NOT NULL,
  usuario_id INTEGER NOT NULL REFERENCES usuarios(id),
  fecha TEXT NOT NULL
) STRICT;
CREATE INDEX idx_caja_mov_turno ON caja_movimientos (turno_id);

CREATE TABLE ventas (
  id INTEGER PRIMARY KEY,
  turno_id INTEGER NOT NULL REFERENCES caja_turnos(id),
  usuario_id INTEGER NOT NULL REFERENCES usuarios(id),
  fecha TEXT NOT NULL,
  medio_pago TEXT NOT NULL CHECK (medio_pago IN ('efectivo', 'debito', 'transferencia', 'qr')),
  total_c INTEGER NOT NULL,
  estado TEXT NOT NULL DEFAULT 'completada' CHECK (estado IN ('completada', 'anulada')),
  anulada_por INTEGER REFERENCES usuarios(id),
  anulada_en TEXT,
  motivo_anulacion TEXT
) STRICT;
CREATE INDEX idx_ventas_fecha ON ventas (fecha);
CREATE INDEX idx_ventas_turno ON ventas (turno_id);

CREATE TABLE venta_detalle (
  id INTEGER PRIMARY KEY,
  venta_id INTEGER NOT NULL REFERENCES ventas(id),
  corte_id INTEGER NOT NULL REFERENCES cortes(id),
  cantidad INTEGER NOT NULL CHECK (cantidad > 0),
  precio_c INTEGER NOT NULL,        -- precio y costo congelados al vender
  costo_c INTEGER NOT NULL,
  subtotal_c INTEGER NOT NULL,
  costo_total_c INTEGER NOT NULL
) STRICT;
CREATE INDEX idx_venta_detalle_venta ON venta_detalle (venta_id);
CREATE INDEX idx_venta_detalle_corte ON venta_detalle (corte_id);

CREATE TABLE auditoria (
  id INTEGER PRIMARY KEY,
  usuario_id INTEGER REFERENCES usuarios(id),
  accion TEXT NOT NULL,
  entidad TEXT NOT NULL,
  entidad_id INTEGER,
  detalle TEXT,                     -- JSON
  fecha TEXT NOT NULL
) STRICT;
