const path = require('path');
const dotenv = require('dotenv');

// ÚNICO lugar que carga el .env y revisa las variables de entorno.
// - El .env se busca SIEMPRE en backend/.env (no en la carpeta desde donde se corre el comando): así funciona
//   igual con `npm start` dentro de backend/, con `npm start` desde la raíz o con PM2.
// - dotenv no reemplaza variables que ya existan: lo que pone PM2 (NODE_ENV=production) o la terminal gana.

const ENV_PATH = path.join(__dirname, '..', '..', '.env');
dotenv.config({ path: ENV_PATH, quiet: true });

const MIN_JWT_SECRET_LENGTH = 32;
const PLACEHOLDER_JWT_SECRET = 'cambia_esto_por_un_secreto_largo_y_aleatorio'; // el de .env.example

const isProduction = () => (process.env.NODE_ENV || '').trim() === 'production';

// true / 1 / yes (sin distinguir mayúsculas) → true
function envFlag(name) {
  return ['true', '1', 'yes'].includes((process.env[name] || '').trim().toLowerCase());
}

const value = (name) => (process.env[name] || '').trim();

function isHttpUrl(text) {
  try {
    const url = new URL(text);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

// Revisa las variables obligatorias de producción. Devuelve la lista de problemas (vacía = todo bien).
function productionEnvProblems() {
  const problems = [];
  const required = [
    'DB_HOST', 'DB_PORT', 'DB_NAME', 'DB_USER', 'DB_PASSWORD',
    'JWT_SECRET', 'PUBLIC_URL', 'FRONTEND_URL',
    'ADMIN_EMAIL', 'ADMIN_FULL_NAME', 'ADMIN_PASSWORD',
  ];
  for (const name of required) {
    if (!value(name)) problems.push(`Falta ${name}`);
  }

  const secret = value('JWT_SECRET');
  if (secret && secret.length < MIN_JWT_SECRET_LENGTH) {
    problems.push(`JWT_SECRET debe tener al menos ${MIN_JWT_SECRET_LENGTH} caracteres (tiene ${secret.length})`);
  }
  if (secret === PLACEHOLDER_JWT_SECRET) {
    problems.push('JWT_SECRET sigue siendo el valor de ejemplo; genera uno nuevo');
  }

  for (const name of ['PUBLIC_URL', 'FRONTEND_URL']) {
    if (value(name) && !isHttpUrl(value(name))) problems.push(`${name} debe ser una URL completa (https://...)`);
  }

  const port = value('DB_PORT');
  if (port && !/^\d+$/.test(port)) problems.push('DB_PORT debe ser un número');

  return problems;
}

// Al arrancar en producción: si falta algo, explica qué y detiene el proceso (mejor que fallar a medias después).
function assertProductionEnv() {
  if (!isProduction()) return;
  const problems = productionEnvProblems();
  if (problems.length === 0) return;
  console.error('\n✖ No se puede arrancar en producción. Revisa el archivo backend/.env:');
  for (const problem of problems) console.error(`  - ${problem}`);
  console.error('  (Guía: DEPLOY-SERVER.md, paso "Crear el archivo .env")\n');
  process.exit(1);
}

module.exports = { ENV_PATH, isProduction, envFlag, productionEnvProblems, assertProductionEnv, MIN_JWT_SECRET_LENGTH };
