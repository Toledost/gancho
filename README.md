# Gancho

Sistema de gestión local para carnicerías: punto de venta, stock por corte, caja y rinde de media res. Funciona en una PC con Windows, sin internet.

## Instalar o actualizar

Descargar [Instalar-Gancho.exe](https://github.com/Toledost/gancho/releases/latest/download/Instalar-Gancho.exe) y hacer doble clic. No necesita internet ni nada instalado (Windows 10 u 11 de 64 bits). Como no tiene firma digital, Windows puede avisar "Windows protegió su PC": tocar **Más información → Ejecutar de todas formas**.

### Con el cmd

Con internet, abrir el **cmd** y pegar esta línea entera. No hace falta tener nada instalado:

```bat
%SystemRoot%\System32\curl.exe -L -o "%USERPROFILE%\gancho.zip" https://github.com/Toledost/gancho/archive/refs/heads/main.zip && %SystemRoot%\System32\tar.exe -xf "%USERPROFILE%\gancho.zip" -C "%USERPROFILE%" && "%USERPROFILE%\gancho-main\instalar.bat"
```

Instala Node.js si falta, copia el sistema en `C:\gancho`, pide los datos iniciales, crea los íconos y abre Gancho.

**Para actualizar**, desde la versión 0.2.2: cuando hay una versión nueva, al dueño y a soporte les aparece un aviso arriba con el botón **Actualizar**. También se puede tocar **Buscar actualizaciones**, en Caja y Usuarios → Usuarios y configuración. Necesita internet, y si falla, el detalle está en `data/actualizacion.log`.

También sirve la misma línea del cmd. Cierra Gancho solo y conserva los datos y la configuración. (Si la versión instalada todavía mostraba la ventana negra, cerrarla antes.)

Sin el cmd: descargar [el ZIP](https://github.com/Toledost/gancho/archive/refs/heads/main.zip), extraerlo y hacer doble clic en `instalar.bat`. También se puede llevar la carpeta en un pendrive.

La versión instalada figura en la pantalla de ingreso.

## Uso diario

Gancho arranca solo con Windows, sin ventanas. El ícono **Gancho** del escritorio lo abre en el navegador. Para terminar alcanza con cerrar la página: Gancho sigue andando por si lo usa otra PC, y se apaga con Windows. No necesita internet.

Para apagarlo a mano (por ejemplo, para restaurar un backup): doble clic en `C:\gancho\detener.bat`.

**En modo demo** es distinto: no arranca con Windows y muestra una ventana negra con lo que va pasando, que tiene que quedar abierta.

Si algo falla con datos reales, el detalle está en `data/gancho.log`.

### Primer ingreso

| Quién | Cómo entra |
|---|---|
| Dueño | PIN `0000` (obliga a cambiarlo) |
| Lucía, cajera (solo en la demo) | PIN `1234` |
| Soporte | `http://localhost:3000/soporte`, usuario `soporte`, con la clave elegida al instalar. Sin instalador: `cambiar-esto` (obliga a cambiarla) |

### Pasar de la demo a los datos reales

El instalador pregunta con cuál empezar; sin instalador, arranca en modo demostración. Para pasar a los datos reales, el dueño o soporte toca **Pasar a los datos reales** en la franja negra de arriba. Para volver a practicar: Caja y Usuarios → Usuarios y configuración → **Probar con datos de demostración**. Gancho se reinicia solo, y cada modo tiene sus propios usuarios y PIN.

Son dos bases distintas (`data/demo.db` y `data/carniceria.db`), así que nunca se mezclan. Para dejar la demo como nueva, en esa misma pantalla está **Reiniciar la demo**.

### Usarlo desde otra PC o celular

Si al instalar se respondió que no, cambiar `HOST=0.0.0.0` en `.env`. La dirección, por ejemplo `http://192.168.0.10:3000`, figura en `data/gancho.log` (en la demo, en la ventana). Los dos equipos tienen que estar en la misma red: sus IP empiezan igual. Si no abre, permitir Node.js en el Firewall de Windows para redes privadas. La conexión no está cifrada: usarlo solo en una red de confianza, nunca expuesto a internet.

## Copias de seguridad

Se hacen solas una vez por día y al cerrar la caja, en `data/backups/`. Se conservan las últimas 30.

**Conviene configurar una segunda carpeta** (pendrive, Drive u OneDrive), porque si se rompe el disco se pierden también las copias locales:

```
BACKUP_DIR_EXTRA=E:\backups-gancho
```

**Restaurar una copia:**

1. Apagar Gancho con `detener.bat`.
2. Mover a otra carpeta `carniceria.db`, `carniceria.db-wal` y `carniceria.db-shm` (los que existan).
3. Copiar el backup elegido a `data/` con el nombre `carniceria.db`.
4. Abrir Gancho.

## Desinstalar

Desde Configuración → Aplicaciones → Gancho, o con doble clic en `C:\gancho\desinstalar.bat`. Las ventas y los backups **no se borran**: quedan en Documentos, en una carpeta `Gancho-datos-...`.

## Configuración (`.env`)

| Variable | Por defecto | Para qué |
|---|---|---|
| `HOST` | `0.0.0.0` | `127.0.0.1` lo limita a esta PC |
| `PORT` | `3000` | Puerto |
| `DEMO` | `true` | Datos de demostración o reales |
| `BACKUP_DIR_EXTRA` | vacío | Segunda carpeta para backups |
| `SOPORTE_USUARIO`, `SOPORTE_PASSWORD` | `soporte`, `cambiar-esto` | Superadmin inicial. Solo se leen al crear la base |

## Desarrollo

```bash
npm install          # instala backend y frontend
cp .env.example .env
npm run dev          # API en :3000 e interfaz con recarga en http://localhost:5173
npm test             # tests del backend
npm run build        # compila la interfaz en frontend/dist
npm start            # producción local: la API sirve la interfaz compilada
npm run exe          # arma salida/Instalar-Gancho.exe (necesita Inno Setup 6)
npm run probar-exe   # lo instala en una carpeta temporal y comprueba que abra
```

Requiere [Node.js](https://nodejs.org) 22 o superior. Al iniciar, los cambios de base se aplican solos, con un backup previo.

**Lo que se sube a `main` es lo que reciben las carnicerías** la próxima vez que instalen o actualicen. Antes de subir, correr `npm run publicar`: pasa los tests, compila y aumenta la versión.

**El instalador se publica solo:** al subir una versión nueva a `main`, GitHub corre los tests, arma `Instalar-Gancho.exe`, prueba instalarlo y crea el release con su tag ([publicar.yml](.github/workflows/publicar.yml)). El link de descarga queda apuntando a esa versión. Se sigue en la pestaña [Actions](https://github.com/Toledost/gancho/actions); si algo falla no se publica nada, y se reintenta con **Run workflow**.

Las reglas de negocio y las convenciones del código están en [CLAUDE.md](CLAUDE.md).
