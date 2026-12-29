# Gancho

Sistema de gestión local para carnicerías: punto de venta, stock por corte, caja y rinde de media res. Funciona en una PC con Windows, sin internet.

## Requisitos

[Node.js](https://nodejs.org) 22 o superior. Solo la primera instalación necesita internet.

## Uso diario

Doble clic en **`iniciar.bat`**. La primera vez instala y compila todo; después abre directamente `http://localhost:3000`. La ventana negra tiene que quedar abierta mientras se usa el sistema.

### Primer ingreso

| Quién | Cómo entra |
|---|---|
| Dueño | PIN `0000` (obliga a cambiarlo) |
| Lucía, cajera (solo en la demo) | PIN `1234` |
| Soporte | `http://localhost:3000/soporte`, usuario `soporte`, contraseña `cambiar-esto` (obliga a cambiarla) |

### Pasar de la demo a los datos reales

Arranca en modo demostración. Para usarlo de verdad:

1. En el archivo `.env`, cambiar `DEMO=true` por `DEMO=false`.
2. Cerrar la ventana negra y volver a abrir `iniciar.bat`.

Son dos bases distintas (`data/demo.db` y `data/carniceria.db`), así que nunca se mezclan. Para reiniciar la demo, cerrar el sistema y borrar los archivos `data/demo.db*`.

### Usarlo desde otra PC o celular

Al arrancar, la ventana muestra la dirección para la red, por ejemplo `http://192.168.0.10:3000`. Si no abre, permitir Node.js en el Firewall de Windows para redes privadas. La conexión no está cifrada: usarlo solo en una red de confianza, nunca expuesto a internet.

## Copias de seguridad

Se hacen solas una vez por día y al cerrar la caja, en `data/backups/`. Se conservan las últimas 30.

**Conviene configurar una segunda carpeta** (pendrive, Drive u OneDrive), porque si se rompe el disco se pierden también las copias locales:

```
BACKUP_DIR_EXTRA=E:\backups-gancho
```

**Restaurar una copia:**

1. Cerrar el sistema.
2. Mover a otra carpeta `carniceria.db`, `carniceria.db-wal` y `carniceria.db-shm` (los que existan).
3. Copiar el backup elegido a `data/` con el nombre `carniceria.db`.
4. Abrir `iniciar.bat`.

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
```

### Actualizar una instalación

```bash
git pull
npm install
npm run build
```

Al volver a iniciar, los cambios de base se aplican solos, con un backup previo. La carpeta `data/` y el `.env` no se tocan.

Las reglas de negocio y las convenciones del código están en [CLAUDE.md](CLAUDE.md).
