const { Op } = require('sequelize');
const { Notification, User, Profile } = require('../models');
const { HttpError } = require('../libs/errors');
const { emitToUser } = require('../libs/socket');
const { NOTIFICATION_EVENTS } = require('../libs/notificationTypes');
const mediaService = require('./media.service');

// Guarda las notificaciones y las emite en tiempo real. Los demás services llaman a notify / removeNotification
// pasando su transacción: el aviso por socket sale SOLO cuando la transacción hace commit (si se deshace,
// nadie recibe un aviso de algo que no pasó).

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 50;

// Actor con su avatar, en la misma consulta de la notificación (sin una consulta extra por notificación)
const actorInclude = () => ({
  model: User,
  as: 'actor',
  attributes: ['id', 'username'],
  include: [{ model: Profile, as: 'profile', attributes: ['avatar_id'], include: [mediaService.avatarInclude()] }],
});

// Formato único de respuesta (requiere el actor cargado con actorInclude)
function formatNotification(n) {
  return {
    id: n.id,
    type: n.type,
    reference_id: n.reference_id,
    is_read: n.is_read,
    created_at: n.createdAt,
    actor: n.actor
      ? { id: n.actor.id, username: n.actor.username, avatar_url: mediaService.getAvatarUrl(n.actor.profile) }
      : null,
  };
}

function getUnreadCount(userId) {
  return Notification.count({ where: { user_id: userId, is_read: false } });
}

// Ejecuta fn cuando la transacción haga commit (o enseguida si no hay transacción).
// Es "fire and forget": si algo falla al emitir solo se registra; la acción principal ya se guardó.
function runAfterCommit(transaction, fn) {
  const run = () => Promise.resolve().then(fn).catch((error) => console.error('Error al emitir una notificación:', error));
  if (transaction) transaction.afterCommit(run);
  else run();
}

// Emite a userId un evento con su contador actual de no leídas (+ datos extra)
async function emitWithCount(userId, event, extra = {}) {
  const unread_count = await getUnreadCount(userId);
  emitToUser(userId, event, { ...extra, unread_count });
  return unread_count;
}

// --- Crear y quitar (los usan los demás services) ---

// Crea una notificación para userId y la emite (notification:new) al hacer commit.
// No se notifica a uno mismo (darte like a ti mismo no genera aviso). Devuelve la fila o null.
async function notify({ userId, actorId = null, type, referenceId = null }, { transaction } = {}) {
  if (actorId !== null && userId === actorId) return null;

  const notification = await Notification.create(
    { user_id: userId, actor_id: actorId, type, reference_id: referenceId },
    { transaction }
  );

  runAfterCommit(transaction, async () => {
    const full = await Notification.findByPk(notification.id, { include: [actorInclude()] });
    if (!full) return; // ya se borró (ej. quitó el like muy rápido): no hay nada que avisar
    await emitWithCount(userId, NOTIFICATION_EVENTS.NEW, { notification: formatNotification(full) });
  });
  return notification;
}

// Borra las notificaciones que cumplan where y avisa (notification:removed) a cada usuario afectado
// con los ids borrados y su nuevo contador. Devuelve cuántas borró.
async function removeWhere(where, transaction) {
  const rows = await Notification.findAll({ where, attributes: ['id', 'user_id'], transaction });
  if (rows.length === 0) return 0;

  await Notification.destroy({ where: { id: rows.map((row) => row.id) }, transaction });

  const idsByUser = new Map();
  rows.forEach((row) => idsByUser.set(row.user_id, [...(idsByUser.get(row.user_id) || []), row.id]));
  runAfterCommit(transaction, () =>
    Promise.all([...idsByUser].map(([userId, ids]) => emitWithCount(userId, NOTIFICATION_EVENTS.REMOVED, { ids })))
  );
  return rows.length;
}

// Quita LA notificación de una acción que se deshizo (quitar like, cancelar o rechazar una solicitud...).
// Recibe los mismos datos con que se creó con notify.
function removeNotification({ userId, actorId = null, type, referenceId = null }, { transaction } = {}) {
  return removeWhere({ user_id: userId, actor_id: actorId, type, reference_id: referenceId }, transaction);
}

// Quita TODAS las notificaciones de esos tipos que apuntan a referenceId (ej. al borrar un post,
// sus avisos de like y comentario), sean de quien sean
function removeNotificationsByReference({ types, referenceId }, { transaction } = {}) {
  return removeWhere({ type: types, reference_id: referenceId }, transaction);
}

// --- Consultas y "leídas" (endpoints) ---

// De la más nueva a la más vieja: notificaciones con id < cursor → { notifications, nextCursor }
async function getNotifications(userId, { cursor, limit } = {}) {
  const size = Math.min(limit || DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE);
  const where = { user_id: userId };
  if (cursor) where.id = { [Op.lt]: cursor };

  const rows = await Notification.findAll({
    where,
    include: [actorInclude()],
    order: [['id', 'DESC']],
    limit: size + 1, // uno de más para saber si hay otra página sin hacer un COUNT
  });
  const hasMore = rows.length > size;
  const page = hasMore ? rows.slice(0, size) : rows;
  return { notifications: page.map(formatNotification), nextCursor: hasMore ? page[page.length - 1].id : null };
}

// Marca una notificación propia como leída (404 si no es suya) → { unread_count }
// Emite notification:count para que las otras pestañas abiertas actualicen su contador.
async function markAsRead(userId, id) {
  const [updated] = await Notification.update({ is_read: true }, { where: { id, user_id: userId } });
  if (!updated) {
    throw new HttpError(404, 'Notificación no encontrada');
  }
  return { unread_count: await emitWithCount(userId, NOTIFICATION_EVENTS.COUNT) };
}

// → { unread_count } (0, salvo que llegue una nueva justo en ese momento)
async function markAllAsRead(userId) {
  await Notification.update({ is_read: true }, { where: { user_id: userId, is_read: false } });
  return { unread_count: await emitWithCount(userId, NOTIFICATION_EVENTS.COUNT) };
}

module.exports = {
  formatNotification,
  notify,
  removeNotification,
  removeNotificationsByReference,
  getNotifications,
  getUnreadCount,
  markAsRead,
  markAllAsRead,
};
