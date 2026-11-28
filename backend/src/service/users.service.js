const { Op } = require('sequelize');
const sequelize = require('../libs/sequelize');
const { User, Role, Profile, Friend } = require('../models');
const { HttpError } = require('../libs/errors');
const { FRIEND_STATUS, FRIENDSHIP, areFriendsSql } = require('../libs/friendship');
const { NOTIFICATION_TYPES } = require('../libs/notificationTypes');
const { canMessage } = require('../libs/chat');
const authService = require('./auth.service');
const mediaService = require('./media.service');
const postsService = require('./posts.service');
const notificationsService = require('./notifications.service');

// Límites que también usa el controller para validar
const MIN_SEARCH_LENGTH = 2;
const MAX_SEARCH_LENGTH = 100;
const MAX_SEARCH_RESULTS = 10;
const MAX_BIO = 300;
const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 50;
const REQUEST_TYPES = Object.freeze({ RECEIVED: 'received', SENT: 'sent' });

// Rol y perfil (con avatar) en la misma consulta
const userIncludes = () => [
  { model: Role, as: 'role', attributes: ['name'] },
  {
    model: Profile,
    as: 'profile',
    attributes: ['bio', 'birthdate', 'is_private'],
    include: [mediaService.avatarInclude()],
  },
];

// Formato corto de un usuario (búsqueda, amigos, autores, miembros, solicitantes...). full_name es el nombre
// principal en la app; username va con @ (requiere 'full_name' en los attributes del include).
function formatUserSummary(user) {
  return {
    id: user.id,
    username: user.username,
    full_name: user.full_name,
    role: user.role ? user.role.name : null,
    avatar_url: mediaService.getAvatarUrl(user.profile),
  };
}

// Usuario ACTIVO y APROBADO por username o 404. Un suspendido o pendiente de aprobación se trata como inexistente.
async function findActiveByUsername(username) {
  const user = await User.findOne({ where: { username, is_active: true, is_approved: true }, include: userIncludes() });
  if (!user) {
    throw new HttpError(404, 'Usuario no encontrado');
  }
  return user;
}

// En ILIKE, % y _ son comodines: se escapan para buscar el texto tal cual
function escapeLike(text) {
  return text.replace(/[\\%_]/g, (char) => `\\${char}`);
}

// --- Búsqueda y perfil público ---

// ÚNICA regla de "¿este usuario coincide con q?": q dentro del nombre completo, el username o el email, sin
// distinguir mayúsculas NI acentos ("gomez" encuentra "Gómez"; requiere la extensión unaccent de PostgreSQL).
// → { where, order } para combinar con el where y el order de una consulta de User (alias "User" de Sequelize).
// order: primero los que EMPIEZAN con q (el nombre, cualquier palabra del nombre, el username o el email), después
// el resto; dentro de cada grupo, por nombre. La usan el buscador del Navbar y la lista del panel.
function userSearchQuery(q) {
  const pattern = escapeLike(q);
  const lit = (text) => sequelize.escape(text);
  const name = 'unaccent("User"."full_name")';
  const matches = (value) =>
    `(${name} ILIKE unaccent(${lit(value)}) OR "User"."username" ILIKE ${lit(value)} OR "User"."email" ILIKE ${lit(value)})`;
  const startsWith = `(${matches(`${pattern}%`)} OR ${name} ILIKE unaccent(${lit(`% ${pattern}%`)}))`;
  return {
    where: sequelize.literal(matches(`%${pattern}%`)),
    order: [
      [sequelize.literal(`CASE WHEN ${startsWith} THEN 0 ELSE 1 END`), 'ASC'],
      ['full_name', 'ASC'],
    ],
  };
}

// Usuarios activos y aprobados que coinciden con q (userSearchQuery), máximo MAX_SEARCH_RESULTS
async function searchUsers(q) {
  const search = userSearchQuery(q);
  const users = await User.findAll({
    where: { is_active: true, is_approved: true, [Op.and]: [search.where] },
    include: userIncludes(),
    order: search.order,
    limit: MAX_SEARCH_RESULTS,
  });
  return users.map(formatUserSummary);
}

// Perfil público. posts_count cuenta solo lo que viewer puede ver; birthdate solo en tu propio perfil.
// friendship_status: relación de viewer con este usuario (+ request_id si hay una solicitud pendiente).
// can_message: viewer puede iniciarle un chat (botón "Enviar mensaje"; la regla está en libs/chat.js).
async function getProfile(viewer, username) {
  const user = await findActiveByUsername(username);
  const isMe = user.id === viewer.id;
  const [posts_count, friends_count, friendship, can_message] = await Promise.all([
    postsService.countVisiblePosts(viewer, user.id),
    countFriends(user.id),
    getFriendship(viewer.id, user.id),
    canMessage(viewer.id, user.id),
  ]);

  return {
    ...formatUserSummary(user),
    email: user.email, // visible en el perfil (la plataforma es privada e institucional)
    bio: user.profile ? user.profile.bio : null,
    is_private: user.profile ? user.profile.is_private : true,
    created_at: user.createdAt,
    posts_count,
    friends_count,
    ...friendship,
    can_message,
    is_me: isMe,
    ...(isMe && { birthdate: user.profile ? user.profile.birthdate : null }),
  };
}

// Posts de un usuario: misma función (y mismas reglas de visibilidad) que el feed general
async function getUserPosts(viewer, username, { cursor, limit } = {}) {
  const user = await findActiveByUsername(username);
  return postsService.getPosts(viewer, { authorId: user.id, cursor, limit });
}

// --- Mi cuenta (todas devuelven el usuario actualizado, mismo formato que /auth/me) ---

async function findOrCreateProfile(userId, transaction) {
  const [profile] = await Profile.findOrCreate({ where: { user_id: userId }, transaction });
  return profile;
}

// changes: { bio?, birthdate? } ya validados (null = borrar el dato)
async function updateMe(userId, changes) {
  const profile = await findOrCreateProfile(userId);
  await profile.update(changes);
  return authService.getMe(userId);
}

// Cambia la privacidad de la cuenta.
// Afecta al momento a TODOS sus posts de nivel Amigos (la visibilidad no se guarda en el post).
async function updatePrivacy(userId, isPrivate) {
  const profile = await findOrCreateProfile(userId);
  await profile.update({ is_private: isPrivate });
  return authService.getMe(userId);
}

// file: la imagen que recibió multer. Crea la imagen nueva, la pone como avatar y borra la anterior,
// todo en una transacción (el archivo viejo se borra solo cuando la transacción se confirma).
async function setAvatar(userId, file) {
  let images = [];
  try {
    await sequelize.transaction(async (transaction) => {
      const profile = await findOrCreateProfile(userId, transaction);
      const previousId = profile.avatar_id;
      images = await mediaService.createImages(userId, [file], transaction);
      await profile.update({ avatar_id: images[0].id }, { transaction });
      await mediaService.deleteImagesIfUnused([previousId], transaction);
    });
  } catch (error) {
    // La transacción deshizo las filas, pero el archivo nuevo ya estaba en disco: se borra
    await mediaService.discardImageFiles(images);
    throw error;
  }
  return authService.getMe(userId);
}

async function removeAvatar(userId) {
  await sequelize.transaction(async (transaction) => {
    const profile = await findOrCreateProfile(userId, transaction);
    const previousId = profile.avatar_id;
    if (!previousId) return;
    await profile.update({ avatar_id: null }, { transaction });
    await mediaService.deleteImagesIfUnused([previousId], transaction);
  });
  return authService.getMe(userId);
}

// --- Amistades ---
// Una sola fila por pareja en friends: pending (solicitud) o accepted (amigos).
// Rechazar, cancelar y eliminar amigo BORRAN la fila, así se puede volver a intentar después.

// Filtro: la fila (en cualquier sentido) entre a y b
const pairWhere = (a, b) => ({
  [Op.or]: [
    { sender_id: a, receptor_id: b },
    { sender_id: b, receptor_id: a },
  ],
});

function findPairRow(a, b, transaction) {
  return Friend.findOne({ where: pairWhere(a, b), transaction });
}

// ÚNICO lugar que traduce una fila de friends al friendship_status que ve viewerId.
// → { friendship_status, request_id } (request_id solo con una solicitud pendiente; si no, null)
function toFriendship(viewerId, otherId, row) {
  if (viewerId === otherId) return { friendship_status: FRIENDSHIP.SELF, request_id: null };
  if (!row) return { friendship_status: FRIENDSHIP.NONE, request_id: null };
  if (row.status === FRIEND_STATUS.ACCEPTED) return { friendship_status: FRIENDSHIP.FRIENDS, request_id: null };
  const sentByMe = row.sender_id === viewerId;
  return {
    friendship_status: sentByMe ? FRIENDSHIP.PENDING_SENT : FRIENDSHIP.PENDING_RECEIVED,
    request_id: row.id,
  };
}

async function getFriendship(viewerId, otherId) {
  const row = viewerId === otherId ? null : await findPairRow(viewerId, otherId);
  return toFriendship(viewerId, otherId, row);
}

// Respuesta de cada acción: el nuevo estado real, para que el frontend no tenga que adivinarlo
function friendshipResult(viewerId, otherId, row) {
  return { user_id: otherId, ...toFriendship(viewerId, otherId, row) };
}

// Amigos ACTIVOS de userId (los suspendidos no se cuentan ni se listan)
function countFriends(userId) {
  return User.count({
    where: { is_active: true, [Op.and]: [sequelize.literal(areFriendsSql('"User"."id"', userId))] },
  });
}

function pageSize(limit) {
  return Math.min(limit || DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE);
}

// Se pide un registro de más para saber si hay otra página sin hacer un COUNT
function paginate(rows, limit) {
  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  return { page, nextCursor: hasMore ? page[page.length - 1].id : null };
}

// El otro usuario de la solicitud, con rol y avatar en la misma consulta
const senderInclude = () => ({ model: User, as: 'sender', attributes: ['id', 'username', 'full_name'], include: userIncludes() });
const receptorInclude = () => ({
  model: User,
  as: 'receptor',
  attributes: ['id', 'username', 'full_name'],
  include: userIncludes(),
});

// Mis amigos, de la amistad más reciente a la más vieja. El cursor es el id de la fila de friends.
// → { friends: [{ id, username, role, avatar_url, friends_since }], nextCursor }
async function getMyFriends(userId, { cursor, limit } = {}) {
  const size = pageSize(limit);
  const where = {
    status: FRIEND_STATUS.ACCEPTED,
    [Op.or]: [
      { sender_id: userId, '$receptor.is_active$': true },
      { receptor_id: userId, '$sender.is_active$': true },
    ],
  };
  if (cursor) where.id = { [Op.lt]: cursor };

  const rows = await Friend.findAll({
    where,
    include: [senderInclude(), receptorInclude()],
    order: [['id', 'DESC']],
    limit: size + 1,
    subQuery: false,
  });
  const { page, nextCursor } = paginate(rows, size);
  return {
    friends: page.map((row) => ({
      ...formatUserSummary(row.sender_id === userId ? row.receptor : row.sender),
      friends_since: row.updatedAt, // se actualiza al aceptar
    })),
    nextCursor,
  };
}

// Solicitudes pendientes recibidas o enviadas (de/para usuarios activos), de la más nueva a la más vieja.
// Al consultar las RECIBIDAS se marcan todas como leídas (el contador del menú vuelve a 0).
// is_read se devuelve como estaba ANTES de marcarlas, para que el frontend pueda resaltar las nuevas.
// → { requests: [{ id, user, is_read, created_at }], nextCursor }
async function getFriendRequests(userId, type, { cursor, limit } = {}) {
  const received = type === REQUEST_TYPES.RECEIVED;
  const other = received ? 'sender' : 'receptor';
  const size = pageSize(limit);
  const where = {
    status: FRIEND_STATUS.PENDING,
    [received ? 'receptor_id' : 'sender_id']: userId,
    [`$${other}.is_active$`]: true,
  };
  if (cursor) where.id = { [Op.lt]: cursor };

  const rows = await Friend.findAll({
    where,
    include: [received ? senderInclude() : receptorInclude()],
    order: [['id', 'DESC']],
    limit: size + 1,
    subQuery: false,
  });

  if (received) {
    await Friend.update(
      { is_read: true },
      { where: { receptor_id: userId, status: FRIEND_STATUS.PENDING, is_read: false } }
    );
  }

  const { page, nextCursor } = paginate(rows, size);
  return {
    requests: page.map((row) => ({
      id: row.id,
      user: formatUserSummary(row[other]),
      is_read: row.is_read,
      created_at: row.createdAt,
    })),
    nextCursor,
  };
}

// Solicitudes recibidas sin leer (para el contador del menú)
function countUnreadFriendRequests(userId) {
  return Friend.count({
    where: { receptor_id: userId, status: FRIEND_STATUS.PENDING, is_read: false, '$sender.is_active$': true },
    include: [{ model: User, as: 'sender', attributes: [] }],
  });
}

// Datos de los avisos de amistad (los mismos para crearlos con notify y quitarlos con removeNotification)
// - friend_request: para quien RECIBE la solicitud; reference_id = id de la fila de friends.
// - friend_accepted: para quien la ENVIÓ; reference_id = id de quien aceptó (también es el actor).
const friendRequestNotification = (row) => ({
  userId: row.receptor_id,
  actorId: row.sender_id,
  type: NOTIFICATION_TYPES.FRIEND_REQUEST,
  referenceId: row.id,
});
const friendAcceptedNotification = (row) => ({
  userId: row.sender_id,
  actorId: row.receptor_id,
  type: NOTIFICATION_TYPES.FRIEND_ACCEPTED,
  referenceId: row.receptor_id,
});

// Acepta una solicitud pendiente dentro de transaction: avisa al emisor y quita el aviso de "te envió una
// solicitud" que tenía el receptor (ya no hay nada que responder). La usan aceptar y la aceptación automática.
async function acceptRow(row, transaction) {
  await row.update({ status: FRIEND_STATUS.ACCEPTED, is_read: true }, { transaction });
  await notificationsService.notify(friendAcceptedNotification(row), { transaction });
  await notificationsService.removeNotification(friendRequestNotification(row), { transaction });
  return row;
}

// Usuario activo y aprobado por id o 404 (a un suspendido o pendiente no se le pueden enviar solicitudes)
async function findActiveById(id, transaction) {
  const user = await User.findOne({ where: { id, is_active: true, is_approved: true }, attributes: ['id'], transaction });
  if (!user) {
    throw new HttpError(404, 'Usuario no encontrado');
  }
  return user;
}

// Envía una solicitud de userId → targetId.
// Si targetId ya le había enviado una, se ACEPTA automáticamente la suya (no se crea una segunda fila).
async function sendFriendRequest(userId, targetId) {
  if (userId === targetId) {
    throw new HttpError(400, 'No puedes enviarte una solicitud de amistad a ti mismo');
  }

  const row = await sequelize.transaction(async (transaction) => {
    await findActiveById(targetId, transaction);
    // Bloqueo por pareja (se libera al terminar la transacción): si A y B se envían solicitud al mismo
    // tiempo, la segunda petición espera a la primera y ya ve su fila. Así nunca existen A→B y B→A a la vez.
    await sequelize.query('SELECT pg_advisory_xact_lock(:low, :high)', {
      replacements: { low: Math.min(userId, targetId), high: Math.max(userId, targetId) },
      transaction,
    });

    const existing = await findPairRow(userId, targetId, transaction);
    if (!existing) {
      const created = await Friend.create({ sender_id: userId, receptor_id: targetId }, { transaction });
      await notificationsService.notify(friendRequestNotification(created), { transaction });
      return created;
    }
    if (existing.status === FRIEND_STATUS.ACCEPTED) {
      throw new HttpError(409, 'Ya son amigos');
    }
    if (existing.sender_id === userId) {
      throw new HttpError(409, 'Ya le enviaste una solicitud de amistad a este usuario');
    }
    // La otra persona ya le había enviado una: se acepta la suya (y se le avisa con friend_accepted)
    return acceptRow(existing, transaction);
  });

  return friendshipResult(userId, targetId, row);
}

// Solicitud PENDIENTE en la que participa userId, o 404 (no se revela si existe una ajena).
// Tampoco cuentan las solicitudes de/para usuarios suspendidos.
async function findMyPendingRequest(userId, requestId) {
  const row = await Friend.findOne({
    where: {
      id: requestId,
      status: FRIEND_STATUS.PENDING,
      [Op.or]: [
        { sender_id: userId, '$receptor.is_active$': true },
        { receptor_id: userId, '$sender.is_active$': true },
      ],
    },
    include: [
      { model: User, as: 'sender', attributes: [] },
      { model: User, as: 'receptor', attributes: [] },
    ],
  });
  if (!row) {
    throw new HttpError(404, 'Solicitud de amistad no encontrada');
  }
  return row;
}

// Solo el RECEPTOR puede aceptar
async function acceptFriendRequest(userId, requestId) {
  const row = await findMyPendingRequest(userId, requestId);
  if (row.receptor_id !== userId) {
    throw new HttpError(403, 'Solo quien recibió la solicitud puede aceptarla');
  }
  await sequelize.transaction((transaction) => acceptRow(row, transaction));
  return friendshipResult(userId, row.sender_id, row);
}

// Receptor → rechazar. Emisor → cancelar. En los dos casos se borra la fila.
async function deleteFriendRequest(userId, requestId) {
  const row = await findMyPendingRequest(userId, requestId);
  const otherId = row.sender_id === userId ? row.receptor_id : row.sender_id;
  // Se borra la fila y el aviso que había recibido el receptor
  await sequelize.transaction(async (transaction) => {
    await row.destroy({ transaction });
    await notificationsService.removeNotification(friendRequestNotification(row), { transaction });
  });
  return friendshipResult(userId, otherId, null);
}

async function removeFriend(userId, friendId) {
  const deleted = await Friend.destroy({
    where: { status: FRIEND_STATUS.ACCEPTED, ...pairWhere(userId, friendId) },
  });
  if (!deleted) {
    throw new HttpError(404, 'No son amigos');
  }
  return friendshipResult(userId, friendId, null);
}

module.exports = {
  userIncludes,
  formatUserSummary,
  userSearchQuery,
  escapeLike,
  escapeLike,
  MIN_SEARCH_LENGTH,
  MAX_SEARCH_LENGTH,
  MAX_BIO,
  REQUEST_TYPES,
  searchUsers,
  getProfile,
  getUserPosts,
  updateMe,
  updatePrivacy,
  setAvatar,
  removeAvatar,
  getMyFriends,
  getFriendRequests,
  countUnreadFriendRequests,
  sendFriendRequest,
  acceptFriendRequest,
  deleteFriendRequest,
  removeFriend,
};
