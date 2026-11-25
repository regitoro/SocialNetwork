const { Server } = require('socket.io');
const { verifyToken } = require('./jwt');
const authService = require('../service/auth.service');
const { GroupMember } = require('../models');
const { MEMBER_STATUS, groupRoom } = require('./groups');

// ÚNICO lugar que conoce Socket.IO. Los services solo usan emitToUser / emitToRoom y las funciones de salas.
// Cada usuario conectado entra a su sala "user:<id>": si tiene varias pestañas abiertas (varios sockets),
// todas están en la misma sala y todas reciben los eventos.
// Además, cada socket entra a la sala "group:<id>" de cada grupo donde es miembro activo (chat del grupo).

let io = null;

const userRoom = (userId) => `user:${userId}`;

// Middleware de conexión: mismo criterio que authenticate (libs/auth.middleware.js) pero para sockets.
// El frontend manda el token así: io(URL, { auth: { token } })
async function authenticateSocket(socket, next) {
  try {
    const token = socket.handshake.auth?.token;
    if (!token) throw new Error('Sin token');
    const payload = verifyToken(token); // lanza si es inválido o expiró
    // Usuario actual desde la BD (mismas reglas que authenticate): rechaza cuentas borradas, suspendidas o
    // pendientes, tokens anteriores al último cambio de contraseña y a quien debe cambiar su contraseña temporal
    socket.data.user = await authService.getActiveUser(payload);
    socket.data.groupRooms = await loadGroupRooms(socket.data.user.id);
    next();
  } catch {
    next(new Error('No autorizado')); // el cliente lo recibe en el evento connect_error
  }
}

// Salas de los grupos donde userId es miembro activo, con UNA sola consulta
async function loadGroupRooms(userId) {
  const rows = await GroupMember.findAll({
    where: { user_id: userId, status: MEMBER_STATUS.ACTIVE },
    attributes: ['group_id'],
    raw: true,
  });
  return rows.map((row) => groupRoom(row.group_id));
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
    socket.join([userRoom(socket.data.user.id), ...socket.data.groupRooms]);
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

// Envía un evento a todos los sockets de una sala (ej. "group:<id>"). Nunca lanza, igual que emitToUser.
function emitToRoom(room, event, payload) {
  if (!io) return false;
  try {
    io.to(room).emit(event, payload);
    return true;
  } catch (error) {
    console.error(`No se pudo emitir "${event}" a la sala ${room}:`, error);
    return false;
  }
}

// Mete (o saca) a todas las pestañas conectadas de un usuario en una sala. Se usa al entrar o salir de un grupo:
// los sockets ya conectados no vuelven a pasar por loadGroupRooms. Nunca lanza.
function addUserToRoom(userId, room) {
  if (!io) return false;
  try {
    io.in(userRoom(userId)).socketsJoin(room);
    return true;
  } catch (error) {
    console.error(`No se pudo unir al usuario ${userId} a la sala ${room}:`, error);
    return false;
  }
}

function removeUserFromRoom(userId, room) {
  if (!io) return false;
  try {
    io.in(userRoom(userId)).socketsLeave(room);
    return true;
  } catch (error) {
    console.error(`No se pudo sacar al usuario ${userId} de la sala ${room}:`, error);
    return false;
  }
}

// Saca a TODOS los sockets de una sala (ej. al borrar un grupo). Nunca lanza.
function closeRoom(room) {
  if (!io) return false;
  try {
    io.in(room).socketsLeave(room);
    return true;
  } catch (error) {
    console.error(`No se pudo cerrar la sala ${room}:`, error);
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

module.exports = {
  initSocket,
  getIO,
  emitToUser,
  emitToRoom,
  addUserToRoom,
  removeUserFromRoom,
  closeRoom,
  disconnectUser,
  runAfterCommit,
};
