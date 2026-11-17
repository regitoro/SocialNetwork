const { Server } = require('socket.io');
const { verifyToken } = require('./jwt');
const authService = require('../service/auth.service');

// ÚNICO lugar que conoce Socket.IO. Los services solo usan emitToUser(userId, event, payload).
// Cada usuario conectado entra a su sala "user:<id>": si tiene varias pestañas abiertas (varios sockets),
// todas están en la misma sala y todas reciben los eventos.

let io = null;

const userRoom = (userId) => `user:${userId}`;

// Middleware de conexión: mismo criterio que authenticate (libs/auth.middleware.js) pero para sockets.
// El frontend manda el token así: io(URL, { auth: { token } })
async function authenticateSocket(socket, next) {
  try {
    const token = socket.handshake.auth?.token;
    if (!token) throw new Error('Sin token');
    const payload = verifyToken(token); // lanza si es inválido o expiró
    // Usuario actual desde la BD: rechaza cuentas borradas o suspendidas
    socket.data.user = await authService.getActiveUser(payload.id);
    next();
  } catch {
    next(new Error('No autorizado')); // el cliente lo recibe en el evento connect_error
  }
}

// Se llama una vez desde server.js con el servidor HTTP (el mismo que atiende la API)
function initSocket(server) {
  if (io) return io;
  io = new Server(server, { cors: { origin: process.env.CORS_ORIGIN } });
  io.use(authenticateSocket);

  // Se requiere aquí (y no arriba) para evitar una dependencia circular:
  // chat.socket → chat.service → este archivo (emitToUser)
  const { registerChatHandlers } = require('../controller/chat.socket');

  io.on('connection', (socket) => {
    socket.join(userRoom(socket.data.user.id));
    registerChatHandlers(socket); // "escribiendo..." (los mensajes se envían por la API)
  });

  return io;
}

function getIO() {
  if (!io) throw new Error('Socket.IO no se ha inicializado (falta initSocket en server.js)');
  return io;
}

// Envía un evento a todas las pestañas de un usuario. Nunca lanza: si falla (o Socket.IO no está iniciado,
// por ejemplo en el seed), solo se registra y la acción principal sigue. Devuelve true si se emitió.
function emitToUser(userId, event, payload) {
  if (!io) return false;
  try {
    io.to(userRoom(userId)).emit(event, payload);
    return true;
  } catch (error) {
    console.error(`No se pudo emitir "${event}" al usuario ${userId}:`, error);
    return false;
  }
}

// Cierra todas las conexiones de un usuario (todas sus pestañas). Se usa al suspender una cuenta: el socket ya
// autenticado seguiría recibiendo eventos aunque la cuenta esté suspendida. Igual que emitToUser, nunca lanza.
// disconnectSockets(true) cierra la conexión de verdad; engine.io termina de enviar lo que estaba en cola antes.
function disconnectUser(userId) {
  if (!io) return false;
  try {
    io.in(userRoom(userId)).disconnectSockets(true);
    return true;
  } catch (error) {
    console.error(`No se pudieron desconectar los sockets del usuario ${userId}:`, error);
    return false;
  }
}

// Ejecuta fn cuando la transacción haga commit (o enseguida si no hay transacción). Para emitir eventos
// SOLO de lo que de verdad se guardó. Es "fire and forget": si algo falla al emitir solo se registra;
// la acción principal ya se guardó.
function runAfterCommit(transaction, fn) {
  const run = () =>
    Promise.resolve()
      .then(fn)
      .catch((error) => console.error('Error al emitir un evento de Socket.IO:', error));
  if (transaction) transaction.afterCommit(run);
  else run();
}

module.exports = { initSocket, getIO, emitToUser, disconnectUser, runAfterCommit };
