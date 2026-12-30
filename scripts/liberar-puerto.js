// Antes de levantar el dev server, apaga cualquier instancia de Gancho
// que esté corriendo desde esta misma carpeta y ocupando el puerto.
// Si el puerto lo usa OTRO programa, avisa pero no hace nada.
import { cargarConfig } from '../backend/src/config.js';
import { apagarInstancia, buscarInstancia } from '../backend/src/instancia.js';
import { setTimeout as esperar } from 'node:timers/promises';

const config = cargarConfig();
const puerto = await buscarInstancia(config);

if (!puerto) {
  // Puede haber algo en el puerto que no es Gancho (otro programa, otra instalación)
  try {
    const res = await fetch(`http://127.0.0.1:${config.puerto}/api/auth/estado`, {
      signal: AbortSignal.timeout(1000),
    });
    if (res.ok) {
      console.warn(`\nOJO: el puerto ${config.puerto} está ocupado por OTRA instalación de Gancho.`);
      console.warn('Cerrala desde su propia carpeta con detener.bat, o cambiá PORT en .env.\n');
      process.exit(1);
    }
  } catch {
    // Puerto libre, todo bien
  }
  process.exit(0);
}

console.log('Apagando la instancia de Gancho que está corriendo desde esta carpeta...');
await apagarInstancia(config);
for (let i = 0; i < 20 && (await buscarInstancia(config)); i++) await esperar(250);
console.log('Listo, puerto libre.\n');
