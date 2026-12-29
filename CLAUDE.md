# Gancho

Gestión local para una carnicería (stock, punto de venta, rinde de media res). Corre 100 % local en una PC con Windows, posiblemente usada desde otra PC de la red. El usuario final es un carnicero, no un técnico.

Código, base, API e interfaz están en español rioplatense. Uso e instalación: ver `README.md`.

## Comandos

- `npm run dev`: API en :3000 + Vite en :5173 (con proxy de `/api`)
- `npm test`: tests del backend. Uno solo: `node --test --test-name-pattern="desposte" backend/test/api.test.js`
- `npm run build` y `npm start`: producción local

Monorepo con npm workspaces: instalar con `npm install <paquete> -w backend` (o `-w frontend`).

## Arquitectura

- `backend/src/rutas/`: solo HTTP y permisos. La lógica y las validaciones van en `servicios/`, con funciones que reciben `db` como primer parámetro. Así las comparten la API, la demo y los tests.
- `backend/src/lanzar.js`: lo que usan `iniciar.bat` y `detener.bat`. Con datos reales deja `server.js` oculto y escribe en `data/gancho.log`; en demo corre en la ventana, para depurar. `instancia.js` reconoce y apaga el servidor de esa carpeta mediante `data/gancho.json`.
- `backend/src/db/`: conexión, migraciones y seeds. `iniciarDb(config)` deja la base lista.
- `frontend/src/components/ui.jsx`: componentes base. `Formulario` ya maneja envío y errores; `useDatos(ruta)` maneja las lecturas.
- Errores esperables: `throw new ErrorApp(status, mensaje, codigo?)`. El mensaje se le muestra tal cual al usuario.

## Invariantes (no romper)

- **Enteros siempre.** `_g` = gramos, `_c` = centavos. `cantidad` y `stock` son gramos si `unidad = 'kg'`, o unidades si no. La API también habla en enteros: kilos y pesos con coma existen solo en `frontend/src/utils/formato.js`.
- **`cortes.stock` se modifica solo con `moverStock()`**, dentro de una transacción. Todo cambio deja una fila en `stock_movimientos`, y la suma de los movimientos debe dar el stock.
- **Costos solo para `admin`.** El backend los quita de las respuestas al cajero; ocultarlos en la interfaz no alcanza.
- **Precio y costo se congelan** en `venta_detalle` al vender. Los reportes usan esos valores, no los actuales.
- **Rinde, merma y costo por kg se calculan**, no se guardan.
- **Bajas lógicas.** Cortes y usuarios con `activo = 0`; ventas y medias reses con `estado = 'anulada'` más el movimiento inverso.
- **Fechas en hora local** como texto (`utils/fechas.js`). Con UTC, una venta de las 21:30 caería en el día siguiente.
- **Backups solo con `db.backup()`**, nunca `fs.copyFile`: con WAL la copia queda incompleta.
- **Migraciones:** no editar una ya publicada. Agregar `NNN_nombre.sql` en `backend/src/db/migraciones/`; se aplica sola al iniciar.
- **Sin recursos externos** en la interfaz (CDN, Google Fonts): tiene que andar sin internet.

## Reglas de negocio decididas

- El costo real por kg es costo total / kg **rendidos**, igual para todos los cortes, y se promedia con el stock que ya había. `costo_c = 0` significa "desconocido".
- "Salió" es por período (hoy, 7 o 30 días), no por media res: en el mostrador no se sabe de cuál salió cada kilo.
- Se puede vender sin stock: avisa, no bloquea.
- Al vender por importe se cobra exactamente lo pedido y se redondea el peso.
- Una sola caja abierta a la vez (lo garantiza un índice único), obligatoria para vender. El cajero solo cierra la que abrió.
- Anular ventas: solo `admin` y con motivo. Si era en efectivo y su turno ya cerró, se registra un retiro en la caja actual.
- Corregir un desposte revierte el anterior y aplica el nuevo. Cambiar el costo de la media res hace lo mismo.
- Modo sin login: entra como dueño solo desde la PC del servidor. Las demás siguen pidiendo PIN.
- Cambiar entre demo y datos reales: `admin` o `superadmin`, reiniciando (`servicios/modo.js`). No se puede pasar a la demo con la caja real abierta. "Reiniciar la demo" conserva usuarios y claves: si no, volvería la clave de soporte de fábrica.
- `gancho.ico` (accesos directos) es el mismo dibujo que el favicon de `frontend/index.html`: si cambia uno, cambiar el otro.
- Sin ícono "Detener" en el escritorio: en el uso diario solo se cierra la página.
- `superadmin` no ve datos del negocio: solo usuarios, backups, auditoría y estado.
- Fuera del MVP: facturación ARCA, impresora de tickets, balanza y pago con dos medios.

## Aprendizajes

- **`Modal`:** `autoFocus` no funciona si el contenido se monta antes de `showModal()`; el foco cae en la "×" y un Enter cierra el diálogo. Por eso los hijos se montan después.
- **Express 5:** `req.body` es `undefined` si no llega JSON (se normaliza en `app.js`), y el comodín se escribe `/{*ruta}`.
- **bcrypt:** pasar siempre por `utils/hash.js`, que baja el costo durante `node --test`. Sin eso la suite tarda unas 6 veces más.
- **Celular:** las tablas anchas usan `.fichas` (`index.css`): bajo 1024 px cada fila es una ficha, y cada `td` lleva su título en `data-t`. Las grillas de una columna van con `grid-cols-1`; sin eso, el contenido las estira y la página se sale. Probar los diálogos con el teclado abierto.
- **Lectura de números:** en kilos `1.250` es 1,25 kg; en pesos `5.000` es cinco mil. Usar `leerKg` y `leerPesos`, no `Number()`.
- **Los `.bat`** tienen que conservar los finales de línea CRLF (ver `.gitattributes`).
- **`.npmrc` con `ignore-scripts=true` es necesario.** `better-sqlite3` 13 ya trae su binario, pero al instalar desde el lockfile npm intenta recompilarlo y falla sin Python. No se nota si `node_modules` ya existe: probar siempre la instalación en una carpeta limpia.
- **No distribuir con `irm ... | iex`.** Microsoft Defender bloquea esa línea como `Trojan:Win32/Commando.C!ml` (el cmd solo dice "Acceso denegado"), porque es la forma típica de bajar malware. Se instala con el ZIP de GitHub (navegador o `curl`) y `instalar.bat`.
- **`instalar.ps1`** va en ASCII puro (PowerShell 5.1 lee mal las tildes). Copia con `robocopy /MIR`: lo que deba sobrevivir a una actualización va en sus exclusiones.
- **Actualizar desde la app** (`servicios/actualizacion.js`): compara la `version` de `main`, así que un push sin `npm run publicar` no le llega a nadie. Descarga y compila en `%TEMP%\gancho-actualizacion` con Gancho andando, y recién después corre el instalador **de la versión nueva** con `-DesdeApp`. No cambiar esa opción, `instalarActualizacion.js` ni sus argumentos: los llaman las versiones ya instaladas. Se niega a correr en una carpeta con `.git`: esa se muestra como "(desarrollo)" y no ofrece actualizar.
- **PowerShell con `detached: true`** desde Node termina con código 0 sin hacer nada (no tiene consola). Lanzar un Node `detached` que a su vez lance PowerShell con `windowsHide`.
- **Al lanzar otro Gancho desde el servidor** pasar `env: entornoLimpio()`: `loadEnvFile` no pisa variables existentes, y el hijo ignoraría lo que cambió en el `.env`.
- **`Instalar-Gancho.exe`** (`instalador/`): copia todo ya compilado, con Node en `node/`, y delega la configuración en `instalar.ps1 -DesdeExe`. Los datos van por variables `GANCHO_*`, no como argumentos, por la clave y las comillas. Los `.bat` y `.ps1` usan `node/` si existe. `gancho.iss` va en UTF-8 con BOM.
- **Probar el `.exe`** sin tocar el escritorio: `/VERYSILENT /SUPPRESSMSGBOXES /SINACCESOS=1 /DIR=<temporal> /CLAVE=<clave>`, con un PATH sin Node.
- **Release automático** (`.github/workflows/publicar.yml`): cada push a `main` cuya versión no tenga release arma el `.exe`, lo prueba (`npm run probar-exe`) y lo publica. El archivo se tiene que llamar siempre `Instalar-Gancho.exe`: de eso depende el link. El aviso de actualización de las carnicerías sale de `main` y no espera a que esto termine bien.
- **Probar el instalador:** `instalar.ps1 -Carpeta <temporal> -SinPreguntas -SinAbrir`, y `desinstalar.ps1 -Carpeta <temporal> -Respaldo <otra> -SinPreguntas`.
- **`desinstalar.ps1`** nunca borra datos: los copia, verifica y recién ahí borra. Se niega a correr sobre una carpeta con `.git`.

## Al terminar un cambio

Antes de subir a `main`, correr `npm run publicar` (tests, build y versión +0.0.1) y poner la versión en el commit: `feat: ...; versión 0.2.1`. La versión vive en el `package.json` de la raíz y se ve en el ingreso (con la firma), en la configuración del dueño y en `/soporte`, para saber si una carnicería está actualizada. En las pantallas de trabajo no va: molestaba. No subirla desde `build`: el instalador lo corre en cada PC.

Correr `npm test`; si tocaste la interfaz, también `npm run build` y probarla en el navegador. Si aprendiste algo no obvio o se decidió una regla de negocio, sumarlo acá.
