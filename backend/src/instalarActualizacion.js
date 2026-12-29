// Corre el instalador de ESTA copia (la recién descargada) sobre la carpeta indicada.
// Lo lanza servicios/actualizacion.js. Existe porque PowerShell lanzado con "detached"
// termina enseguida, sin error y sin hacer nada: necesita una consola, aunque esté oculta.
import { spawn } from 'node:child_process';
import path from 'node:path';

const [carpeta] = process.argv.slice(2);
const instalador = path.resolve(import.meta.dirname, '../../instalar.ps1');

spawn(
  'powershell.exe',
  ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', instalador, '-Carpeta', carpeta, '-DesdeApp'],
  { windowsHide: true, stdio: 'inherit' },
)
  .on('error', (e) => {
    console.error(e);
    process.exit(1);
  })
  .on('exit', (codigo) => process.exit(codigo ?? 1));
