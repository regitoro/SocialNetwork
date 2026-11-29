// Configuración de PM2 (el programa que mantiene vivo el servidor en regi-server).
// Uso (desde la raíz del proyecto):
//   pm2 start ecosystem.config.cjs     → arranca TataNet
//   pm2 reload tatanet                 → reinicia (lo hace npm run deploy)
//   pm2 logs tatanet                   → registros en vivo
// Las demás variables (puerto 4000, base de datos, JWT...) se leen de backend/.env.
const path = require('path');

module.exports = {
  apps: [
    {
      name: 'tatanet',
      cwd: path.join(__dirname, 'backend'),
      script: 'server.js',
      // UNA sola instancia: Socket.IO y los límites de peticiones guardan su estado en la memoria del proceso
      instances: 1,
      exec_mode: 'fork',
      env: {
        NODE_ENV: 'production',
        SERVE_FRONTEND: 'true',
      },
      autorestart: true, // si el proceso se cae, PM2 lo vuelve a levantar
      max_memory_restart: '500M', // si pasa de 500 MB de RAM, lo reinicia
      exp_backoff_restart_delay: 1000, // si falla al arrancar, espera cada vez más entre intentos (no lo martilla)
      max_restarts: 15,
      min_uptime: '10s', // menos de 10 s vivo cuenta como arranque fallido
      kill_timeout: 5000, // tiempo para cerrar conexiones al reiniciar
      time: true, // agrega la hora a cada línea de los registros
    },
  ],
};
