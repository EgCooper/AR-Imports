import dotenv from 'dotenv';

dotenv.config();

const WEAK_SECRETS = new Set([
  'tu_clave_secreta_aqui',
  'cambia_este_secreto_por_uno_largo_y_aleatorio',
  'secret',
  'changeme',
  'jwt_secret',
  'password',
  '123456',
  '123456789',
]);

/**
 * Indica si un JWT_SECRET es inseguro (vacío, corto o valor de ejemplo conocido).
 * @param {string|undefined} secret
 * @returns {boolean}
 */
export function isWeakJwtSecret(secret) {
  return !secret || secret.length < 32 || WEAK_SECRETS.has(secret.toLowerCase());
}

/**
 * Valida variables de entorno críticas al arrancar el servidor.
 * Termina el proceso si JWT_SECRET o DATABASE_URL no son seguros/válidos.
 */
export function assertEnv() {
  if (isWeakJwtSecret(process.env.JWT_SECRET)) {
    console.error(
      'JWT_SECRET inválido: define un secreto de al menos 32 caracteres (no uses el valor de ejemplo).'
    );
    process.exit(1);
  }

  if (!process.env.DATABASE_URL) {
    console.error('DATABASE_URL no está definida en las variables de entorno');
    process.exit(1);
  }
}

/**
 * Orígenes permitidos para CORS (lista separada por comas).
 * @returns {string[]}
 */
export function getCorsOrigins() {
  const raw = process.env.CORS_ORIGIN || 'http://localhost:5173';
  return raw
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}

/**
 * Valor de `trust proxy` para Express (TRUST_PROXY). Default: 1 salto (nginx).
 * Un número indica cuántos proxies hay delante; otro valor se pasa tal cual
 * (p. ej. 'loopback' o lista de rangos IP).
 * @returns {number|string}
 */
export function getTrustProxy() {
  const raw = process.env.TRUST_PROXY?.trim();
  if (!raw) return 1;
  return /^\d+$/.test(raw) ? Number(raw) : raw;
}

/**
 * Registro público solo si ALLOW_REGISTER=true, o en desarrollo si no se define.
 * En producción queda deshabilitado por defecto.
 * @returns {boolean}
 */
export function isRegisterAllowed() {
  if (process.env.ALLOW_REGISTER === 'true') return true;
  if (process.env.ALLOW_REGISTER === 'false') return false;
  return process.env.NODE_ENV !== 'production';
}
