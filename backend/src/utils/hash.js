import bcrypt from 'bcryptjs';

// Node define NODE_TEST_CONTEXT solo bajo "node --test": ahí se usa el costo
// mínimo para que la suite sea rápida.
const COSTO = process.env.NODE_TEST_CONTEXT ? 4 : 10;

export const hashear = (secreto) => bcrypt.hashSync(secreto, COSTO);
export const coincide = (secreto, hash) => bcrypt.compareSync(secreto, hash);
