// Crea la base según el entorno y termina. Lo usa instalar.ps1.
import { cargarConfig } from '../config.js';
import { iniciarDb } from './conexion.js';

const db = await iniciarDb(cargarConfig());
db.close();
