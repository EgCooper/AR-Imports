import rateLimit from 'express-rate-limit';

/**
 * Límite para login y registro (anti fuerza bruta). Solo cuentan los intentos
 * fallidos, para no bloquear a varios usuarios detrás de la misma IP.
 */
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Demasiados intentos. Intenta de nuevo en unos minutos.' },
});

/**
 * Límite para renovar sesión. Separado de authLimiter: cada usuario activo
 * renueva cada ~15 min y no debe consumir el cupo de intentos de login.
 */
export const refreshLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Demasiados intentos. Intenta de nuevo en unos minutos.' },
});

/** Límite para subida de archivos (más estricto; se combina con cuota en bytes). */
export const uploadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Demasiadas subidas. Intenta de nuevo en unos minutos.' },
});

/** Límite para listados/búsquedas (mitiga DoS vía $regex). */
export const searchLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Demasiadas búsquedas. Intenta de nuevo en un momento.' },
});
