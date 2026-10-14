// Proceso de AR-Imports para PM2. Cada ambiente es un clon del repo en su propia
// carpeta (/srv/ar-imports/production, /srv/ar-imports/staging): el nombre de la
// carpeta da el nombre del proceso. La configuración del ambiente vive en server/.env.
const path = require('path');

const root = path.resolve(__dirname, '../..');
const envName = path.basename(root);

module.exports = {
  apps: [
    {
      name: `ar-imports-${envName}`,
      cwd: path.join(root, 'server'),
      script: 'src/index.js',
      // Un solo proceso: el límite de peticiones y la cuota de subida viven en memoria.
      exec_mode: 'fork',
      instances: 1,
      env: {
        NODE_ENV: 'production',
      },
      // Mayor que SHUTDOWN_TIMEOUT_MS (10 s) para que el apagado ordenado termine.
      kill_timeout: 15000,
      // Evita reinicios en bucle si falla al arrancar (p. ej. .env inválido).
      exp_backoff_restart_delay: 1000,
      max_memory_restart: '500M',
    },
  ],
};
