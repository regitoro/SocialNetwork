const { Op, QueryTypes } = require('sequelize');
const sequelize = require('../libs/sequelize');
const { Notification, User, Profile } = require('../models');
const { HttpError } = require('../libs/errors');
const { emitToUser, runAfterCommit } = require('../libs/socket');
const {
  NOTIFICATION_TYPES,
  GROUP_NOTIFICATION_TYPES,
  MARKETPLACE_NOTIFICATION_TYPES,
  COURT_NOTIFICATION_TYPES,
  NOTIFICATION_EVENTS,
} = require('../libs/notificationTypes');

// Tipos cuyo preview es un objeto (se guarda como JSON en texto y formatNotification lo convierte)
const JSON_PREVIEW_TYPES = [NOTIFICATION_TYPES.EVENT, ...COURT_NOTIFICATION_TYPES];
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
  attributes: ['id', 'username', 'full_name'],
  include: [{ model: Profile, as: 'profile', attributes: ['avatar_id'], include: [mediaService.avatarInclude()] }],
});

// Atributo calculado "preview": un texto corto del contenido al que apunta la notificación, en la MISMA
// consulta (subconsulta por fila, sin una consulta extra por notificación):
// - notice → título de la noticia
// - group_invite, group_join_request, group_join_accepted → nombre del grupo
// - marketplace_like, marketplace_comment → título del producto
// - event → { title, group, date } del evento (JSON como texto; formatNotification lo convierte en objeto)
// - court_request, court_approved, court_rejected, court_cancelled_by_game → { court, date, start_time, end_time } del apartado (JSON)
// Los demás tipos → null. "Notification" es el alias de la tabla en el SQL que genera Sequelize.
function previewAttribute() {
  const noticeType = sequelize.escape(NOTIFICATION_TYPES.NOTICE);
  const eventType = sequelize.escape(NOTIFICATION_TYPES.EVENT);
  const groupTypes = GROUP_NOTIFICATION_TYPES.map((type) => sequelize.escape(type)).join(', ');
  const marketplaceTypes = MARKETPLACE_NOTIFICATION_TYPES.map((type) => sequelize.escape(type)).join(', ');
  const courtTypes = COURT_NOTIFICATION_TYPES.map((type) => sequelize.escape(type)).join(', ');
  return [
    sequelize.literal(
      `(CASE
        WHEN "Notification"."type" = ${noticeType}
          THEN (SELECT nt.title FROM notices AS nt WHERE nt.id = "Notification"."reference_id")
        WHEN "Notification"."type" IN (${groupTypes})
          THEN (SELECT ug.name FROM user_groups AS ug WHERE ug.id = "Notification"."reference_id")
        WHEN "Notification"."type" IN (${marketplaceTypes})
          THEN (SELECT mp.title FROM marketplace_posts AS mp WHERE mp.id = "Notification"."reference_id")
        WHEN "Notification"."type" = ${eventType}
          THEN (SELECT json_build_object('title', se.title, 'group', eg.name, 'date', se.event_date)::text
                FROM school_events AS se LEFT JOIN user_groups AS eg ON eg.id = se.group_id
                WHERE se.id = "Notification"."reference_id")
        WHEN "Notification"."type" IN (${courtTypes})
          THEN (SELECT json_build_object('court', ct.name, 'date', cr.reservation_date,
                  'start_time', to_char(cr.start_time, 'HH24:MI'), 'end_time', to_char(cr.end_time, 'HH24:MI'))::text
                FROM court_reservations AS cr JOIN courts AS ct ON ct.id = cr.court_id
                WHERE cr.id = "Notification"."reference_id")
      END)`
    ),
    'preview',
  ];
}

// Opciones de consulta comunes: actor (con avatar) + preview
const withDetails = () => ({ attributes: { include: [previewAttribute()] }, include: [actorInclude()] });

// preview de la consulta: texto, o un objeto en los tipos que lo guardan como JSON (event y los de canchas)
function parsePreview(n) {
  const preview = n.get('preview') ?? null;
  if (preview && JSON_PREVIEW_TYPES.includes(n.type)) {
    try {
      return JSON.parse(preview);
    } catch {
      return null;
    }
  }
  return preview;
}

// Formato único de respuesta (requiere el actor y el preview cargados con withDetails)
function formatNotification(n) {
  return {
    id: n.id,
    type: n.type,
    reference_id: n.reference_id,
    is_read: n.is_read,
    created_at: n.createdAt,
    preview: parsePreview(n),
    actor: n.actor
      ? { id: n.actor.id, username: n.actor.username, full_name: n.actor.full_name, avatar_url: mediaService.getAvatarUrl(n.actor.profile) }
      : null,
  };
}

function getUnreadCount(userId) {
  return Notification.count({ where: { user_id: userId, is_read: false } });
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
    const full = await Notification.findByPk(notification.id, withDetails());
    if (!full) return; // ya se borró (ej. quitó el like muy rápido): no hay nada que avisar
    await emitWithCount(userId, NOTIFICATION_EVENTS.NEW, { notification: formatNotification(full) });
  });
  return notification;
}

// La misma notificación para MUCHOS usuarios (ej. una noticia de prioridad alta a todos los activos).
// - Inserta todas las filas en UNA sola consulta (bulkCreate).
// - Al hacer commit emite notification:new a cada usuario SIN una consulta por usuario: el actor y el preview
//   son iguales para todas, así que se cargan una vez. Por eso va unread_count: null (contarlo sería una
//   consulta por usuario); el frontend suma 1 a su contador cuando llega null.
// No se notifica al actor. Devuelve las filas creadas.
async function notifyMany(userIds, { actorId = null, type, referenceId = null }, { transaction } = {}) {
  const recipients = [...new Set(userIds)].filter((id) => id !== actorId);
  if (recipients.length === 0) return [];

  const rows = await Notification.bulkCreate(
    recipients.map((userId) => ({ user_id: userId, actor_id: actorId, type, reference_id: referenceId })),
    { transaction }
  );

  runAfterCommit(transaction, async () => {
    const sample = await Notification.findByPk(rows[0].id, withDetails());
    if (!sample) return; // ya se borraron (ej. se borró la noticia enseguida)
    const shared = formatNotification(sample);
    rows.forEach((row) =>
      emitToUser(row.user_id, NOTIFICATION_EVENTS.NEW, {
        notification: { ...shared, id: row.id, is_read: false, created_at: row.createdAt },
        unread_count: null,
      })
    );
  });
  return rows;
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

// Quita los avisos de esos tipos que provocaron actorIds sobre referenceId, sin importar quién los recibió
// (ej. la solicitud de ingreso de un usuario a un grupo llegó a TODOS los admins: al aprobarla, rechazarla o
// cancelarla se quita de todos). actorIds: un id o un arreglo de ids.
function removeNotificationsByActor({ actorIds, types, referenceId }, { transaction } = {}) {
  return removeWhere({ actor_id: actorIds, type: types, reference_id: referenceId }, transaction);
}

// Igual que removeNotificationsByReference, pero para avisos que pueden tener MUCHOS destinatarios
// (los de notifyMany): borra en UNA sola consulta (DELETE ... RETURNING) y no cuenta por usuario.
// Emite notification:removed { ids, unread_count: null, unread_removed } (cuántas de esas ids no estaban
// leídas): el frontend se las resta a su contador. Devuelve cuántas borró.
async function removeManyByReference({ types, referenceId }, { transaction } = {}) {
  const rows = await sequelize.query(
    `DELETE FROM notifications WHERE type IN (:types) AND reference_id = :referenceId
     RETURNING id, user_id, is_read`,
    { replacements: { types, referenceId }, type: QueryTypes.SELECT, transaction }
  );
  if (rows.length === 0) return 0;

  const byUser = new Map(); // user_id → { ids, unread_removed }
  rows.forEach((row) => {
    const entry = byUser.get(row.user_id) || { ids: [], unread_removed: 0 };
    entry.ids.push(row.id);
    if (!row.is_read) entry.unread_removed++;
    byUser.set(row.user_id, entry);
  });
  runAfterCommit(transaction, () =>
    byUser.forEach((entry, userId) =>
      emitToUser(userId, NOTIFICATION_EVENTS.REMOVED, { ...entry, unread_count: null })
    )
  );
  return rows.length;
}

// --- Consultas y "leídas" (endpoints) ---

// De la más nueva a la más vieja: notificaciones con id < cursor → { notifications, nextCursor }
async function getNotifications(userId, { cursor, limit } = {}) {
  const size = Math.min(limit || DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE);
  const where = { user_id: userId };
  if (cursor) where.id = { [Op.lt]: cursor };

  const rows = await Notification.findAll({
    where,
    ...withDetails(),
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
  notifyMany,
  removeNotification,
  removeNotificationsByReference,
  removeNotificationsByActor,
  removeManyByReference,
  getNotifications,
  getUnreadCount,
  markAsRead,
  markAllAsRead,
};
