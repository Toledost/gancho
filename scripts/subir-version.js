// Sube el último número de la versión (0.2.0 → 0.2.1) en el package.json de la raíz,
// que es la fuente de verdad, y lo copia al lockfile.
// Lo llama `npm run publicar`. No va en `build`: ese lo corre el instalador en cada PC.
import fs from 'node:fs';
import path from 'node:path';

const raiz = path.resolve(import.meta.dirname, '..');
const leer = (archivo) => JSON.parse(fs.readFileSync(path.join(raiz, archivo), 'utf8'));
const guardar = (archivo, datos) =>
  fs.writeFileSync(path.join(raiz, archivo), `${JSON.stringify(datos, null, 2)}\n`);

const paquete = leer('package.json');
const lock = leer('package-lock.json');
const [mayor, menor, parche] = paquete.version.split('.').map(Number);
const version = `${mayor}.${menor}.${parche + 1}`;

paquete.version = version;
lock.version = version;
lock.packages[''].version = version;
guardar('package.json', paquete);
guardar('package-lock.json', lock);
console.log(`Versión → ${version}`);
