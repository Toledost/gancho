// Arma salida/Instalar-Gancho.exe: Gancho ya compilado, sus componentes y Node, para
// instalar con doble clic y sin internet. Necesita Inno Setup 6.
// Uso: npm run exe
import { execFileSync, execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

// Para cambiar de versión de Node alcanza con editar esto.
const NODE = 'v22.22.0';

const raiz = path.resolve(import.meta.dirname, '..');
const salida = path.join(raiz, 'salida');
const armado = path.join(salida, 'armado');
const cache = path.join(salida, 'cache');
const { version } = JSON.parse(fs.readFileSync(path.join(raiz, 'package.json'), 'utf8'));
const correr = (comando, cwd) => execSync(comando, { cwd, stdio: 'inherit' });

const iscc = [process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Programs'), process.env['ProgramFiles(x86)']]
  .filter(Boolean)
  .map((dir) => path.join(dir, 'Inno Setup 6', 'ISCC.exe'))
  .find((ruta) => fs.existsSync(ruta));
if (!iscc) throw new Error('Falta Inno Setup 6: winget install JRSoftware.InnoSetup');

// Solo lo que está en git: nada de data, .env ni archivos sueltos.
if (execSync('git status --porcelain', { cwd: raiz }).toString().trim()) {
  console.warn('OJO: hay cambios sin commitear, y van a ir en el .exe.');
}
fs.rmSync(armado, { recursive: true, force: true });
for (const archivo of execSync('git ls-files -z -co --exclude-standard', { cwd: raiz }).toString().split('\0')) {
  if (!archivo || !fs.existsSync(path.join(raiz, archivo))) continue;
  fs.cpSync(path.join(raiz, archivo), path.join(armado, archivo));
}

correr('npm ci --no-fund --no-audit', armado);
correr('npm run build', armado);
// Para funcionar alcanza con los componentes del backend; al actualizar, npm baja el resto.
correr('npm ci --omit=dev -w backend --no-fund --no-audit', armado);
// Enlaces de npm a backend y frontend: Inno los copiaría como carpetas repetidas.
for (const nombre of ['gancho-backend', 'gancho-frontend']) {
  const enlace = path.join(armado, 'node_modules', nombre);
  if (fs.lstatSync(enlace, { throwIfNoEntry: false })?.isSymbolicLink()) fs.unlinkSync(enlace);
}

const nombreNode = `node-${NODE}-win-x64`;
const zip = path.join(cache, `${nombreNode}.zip`);
const bajar = async (archivo) => {
  const res = await fetch(`https://nodejs.org/dist/${NODE}/${archivo}`);
  if (!res.ok) throw new Error(`No se pudo bajar ${archivo}: ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
};
fs.mkdirSync(cache, { recursive: true });
if (!fs.existsSync(zip)) fs.writeFileSync(zip, await bajar(`${nombreNode}.zip`));
const huella = createHash('sha256').update(fs.readFileSync(zip)).digest('hex');
if (!(await bajar('SHASUMS256.txt')).toString().includes(`${huella}  ${nombreNode}.zip`)) {
  fs.rmSync(zip);
  throw new Error('La descarga de Node no coincide con su huella oficial. Probá de nuevo.');
}
execFileSync(path.join(process.env.SystemRoot, 'System32', 'tar.exe'), ['-xf', zip, '-C', armado]);
fs.renameSync(path.join(armado, nombreNode), path.join(armado, 'node'));

execFileSync(
  iscc,
  ['/Qp', `/DVersion=${version}`, `/DOrigen=${armado}`, `/DSalida=${salida}`, path.join(import.meta.dirname, 'gancho.iss')],
  { stdio: 'inherit' },
);
fs.rmSync(armado, { recursive: true, force: true });
const exe = path.join(salida, 'Instalar-Gancho.exe');
console.log(`\nListo (versión ${version}, ${Math.round(fs.statSync(exe).size / 1024 / 1024)} MB): ${exe}`);
