import { assertEnv } from './config/env.js';
import { ensureAppIndexes } from './config/indexes.js';
import { closeDB, connectDB } from './config/mongo.js';
import { setAppReady } from './config/readiness.js';
import { createApp } from './createApp.js';
import { cleanupOrphanUploads } from './jobs/cleanupOrphanUploads.js';
import { logger } from './utils/logger.js';

assertEnv();

const PORT = process.env.PORT || 3001;
/** Sin HOST escucha en todas las interfaces; en la VPS usar 127.0.0.1 (solo nginx). */
const HOST = process.env.HOST || undefined;
const SHUTDOWN_TIMEOUT_MS = Number(process.env.SHUTDOWN_TIMEOUT_MS || 10_000);
const ORPHAN_CLEANUP_INTERVAL_MS = Number(
  process.env.UPLOAD_ORPHAN_CLEANUP_INTERVAL_MS || 6 * 60 * 60 * 1000
);
const STARTUP_RETRY_MS = 5_000;

const app = createApp();

let orphanCleanupTimer;

async function runOrphanCleanup() {
  try {
    const result = await cleanupOrphanUploads();
    logger.info(
      {
        totalOrphans: result.totalOrphans,
        totalDeleted: result.totalDeleted,
        minAgeHours: result.minAgeHours,
      },
      'Limpieza programada de uploads huérfanos'
    );
  } catch (error) {
    logger.warn({ err: error }, 'Falló la limpieza programada de uploads');
  }
}

let startupRetryTimer;
let isShuttingDown = false;

/**
 * Conecta MongoDB y crea índices; si falla reintenta (p. ej. tras reiniciar la VPS,
 * PM2 puede levantar Node antes que el contenedor de MongoDB).
 */
async function initializeApp() {
  try {
    await connectDB();
    await ensureAppIndexes();
    setAppReady(true);
    logger.info('Aplicación lista (readiness=true)');

    // Primera pasada tras arrancar; luego periódica (mitiga CVE-2026-5038 / disco lleno).
    orphanCleanupTimer = setInterval(runOrphanCleanup, ORPHAN_CLEANUP_INTERVAL_MS);
    orphanCleanupTimer.unref?.();
    setTimeout(runOrphanCleanup, 30_000).unref?.();
  } catch (error) {
    setAppReady(false);
    logger.error(
      { err: error, retryInMs: STARTUP_RETRY_MS },
      'Arranque incompleto: MongoDB o índices no disponibles'
    );
    if (!isShuttingDown) {
      startupRetryTimer = setTimeout(initializeApp, STARTUP_RETRY_MS);
    }
  }
}

const server = app.listen({ port: PORT, host: HOST }, (error) => {
  // Express 5 entrega aquí los errores de listen (p. ej. EADDRINUSE si otro proceso
  // ocupa el puerto). Sin esto, la app se reportaría lista sin estar escuchando.
  if (error) {
    logger.fatal({ err: error, port: PORT, host: HOST }, 'No se pudo abrir el puerto HTTP');
    process.exit(1);
  }

  logger.info(
    { port: PORT, host: HOST ?? 'todas', env: process.env.NODE_ENV || 'development' },
    'Servidor HTTP iniciado'
  );
  initializeApp();
});

async function gracefulShutdown(signal) {
  if (isShuttingDown) return;
  isShuttingDown = true;
  setAppReady(false);

  clearTimeout(startupRetryTimer);
  if (orphanCleanupTimer) {
    clearInterval(orphanCleanupTimer);
  }

  logger.info({ signal }, 'Iniciando apagado graceful');

  const forceExitTimer = setTimeout(() => {
    logger.error({ timeoutMs: SHUTDOWN_TIMEOUT_MS }, 'Apagado forzado por timeout');
    process.exit(1);
  }, SHUTDOWN_TIMEOUT_MS);
  forceExitTimer.unref();

  server.close(async (closeError) => {
    if (closeError) {
      logger.error({ err: closeError }, 'Error al cerrar servidor HTTP');
    }

    try {
      await closeDB();
      clearTimeout(forceExitTimer);
      logger.info('Apagado graceful completado');
      process.exit(0);
    } catch (error) {
      logger.error({ err: error }, 'Error durante apagado graceful');
      process.exit(1);
    }
  });
}

process.on('SIGTERM', () => {
  gracefulShutdown('SIGTERM');
});

process.on('SIGINT', () => {
  gracefulShutdown('SIGINT');
});

export default app;
