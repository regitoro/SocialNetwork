// Constantes de las notificaciones. Úsalas siempre desde aquí, nunca escritas a mano.
// No requiere ningún otro módulo para evitar dependencias circulares (el modelo la importa).

// Valores del enum notifications.type. Están todos aunque todavía no se usen (los que tienen TODO).
const NOTIFICATION_TYPES = Object.freeze({
  LIKE: 'like', // reference_id = id del post
  COMMENT: 'comment', // reference_id = id del post
  COMMENT_REPLY: 'comment_reply', // reference_id = id del post (al autor del comentario al que respondieron)
  MENTION: 'mention', // reference_id = id del post (a quien mencionaron con @usuario en un comentario)
  FRIEND_REQUEST: 'friend_request', // reference_id = id de la solicitud (fila de friends)
  FRIEND_ACCEPTED: 'friend_accepted', // reference_id = id del usuario que aceptó
  MESSAGE: 'message', // TODO: chat
  GROUP_INVITE: 'group_invite', // reference_id = id del grupo (un admin te agregó directamente)
  MARKETPLACE_LIKE: 'marketplace_like', // reference_id = id del producto (al vendedor: "le interesa tu producto")
  MARKETPLACE_COMMENT: 'marketplace_comment', // reference_id = id del producto (al vendedor: una pregunta)
  MARKETPLACE_COMMENT_REPLY: 'marketplace_comment_reply', // reference_id = id del producto (respondieron tu pregunta)
  MARKETPLACE_MENTION: 'marketplace_mention', // reference_id = id del producto (te mencionaron en una pregunta)
  EVENT: 'event', // reference_id = id del evento de grupo (a los miembros del grupo al crearlo)
  NOTICE: 'notice', // reference_id = id de la noticia (solo las de prioridad alta, a todos los activos)
  GROUP_JOIN_REQUEST: 'group_join_request', // reference_id = id del grupo (a sus admins; actor = quien pide entrar)
  GROUP_JOIN_ACCEPTED: 'group_join_accepted', // reference_id = id del grupo (a quien aceptaron)
  ACCOUNT_REQUEST: 'account_request', // reference_id = id del usuario que se registró (a los administradores)
  COURT_REQUEST: 'court_request', // reference_id = id del apartado (a los responsables: Administrador y Administrativo)
  COURT_APPROVED: 'court_approved', // reference_id = id del apartado (al solicitante)
  COURT_REJECTED: 'court_rejected', // reference_id = id del apartado (al solicitante; también si se rechazó solo)
  // reference_id = id del apartado (al solicitante): un partido oficial ocupó su horario y su apartado APROBADO se canceló
  COURT_CANCELLED_BY_GAME: 'court_cancelled_by_game',
  // reference_id = id de moderation_actions. actor_id = null (los avisos de moderación no revelan a nadie)
  MODERATION_WARNING: 'moderation_warning', // recibiste una advertencia
  CONTENT_REMOVED: 'content_removed', // se eliminó contenido tuyo
});

// Tipos cuyo reference_id es el id de un post (al borrar el post se borran todos)
const POST_NOTIFICATION_TYPES = Object.freeze([
  NOTIFICATION_TYPES.LIKE,
  NOTIFICATION_TYPES.COMMENT,
  NOTIFICATION_TYPES.COMMENT_REPLY,
  NOTIFICATION_TYPES.MENTION,
]);

// Tipos cuyo reference_id es el id de un grupo (su preview es el nombre del grupo)
const GROUP_NOTIFICATION_TYPES = Object.freeze([
  NOTIFICATION_TYPES.GROUP_INVITE,
  NOTIFICATION_TYPES.GROUP_JOIN_REQUEST,
  NOTIFICATION_TYPES.GROUP_JOIN_ACCEPTED,
]);

// Tipos cuyo reference_id es el id de un producto del Marketplace (su preview es el título del producto)
const MARKETPLACE_NOTIFICATION_TYPES = Object.freeze([
  NOTIFICATION_TYPES.MARKETPLACE_LIKE,
  NOTIFICATION_TYPES.MARKETPLACE_COMMENT,
  NOTIFICATION_TYPES.MARKETPLACE_COMMENT_REPLY,
  NOTIFICATION_TYPES.MARKETPLACE_MENTION,
]);

// Tipos cuyo reference_id es el id de un apartado de cancha (su preview es { court, date, start_time, end_time })
const COURT_NOTIFICATION_TYPES = Object.freeze([
  NOTIFICATION_TYPES.COURT_REQUEST,
  NOTIFICATION_TYPES.COURT_APPROVED,
  NOTIFICATION_TYPES.COURT_REJECTED,
  NOTIFICATION_TYPES.COURT_CANCELLED_BY_GAME,
]);

// Tipos cuyo reference_id es el id de un aviso de moderación (moderation_actions)
const MODERATION_NOTIFICATION_TYPES = Object.freeze([
  NOTIFICATION_TYPES.MODERATION_WARNING,
  NOTIFICATION_TYPES.CONTENT_REMOVED,
]);

// Eventos de Socket.IO que el servidor emite al usuario (sala user:<id>)
const NOTIFICATION_EVENTS = Object.freeze({
  // unread_count: null cuando es un aviso masivo (notifyMany): el frontend suma 1
  NEW: 'notification:new', // { notification, unread_count }
  // unread_count: null en un borrado masivo (removeManyByReference): el frontend resta unread_removed
  REMOVED: 'notification:removed', // { ids, unread_count, unread_removed? }
  COUNT: 'notification:count', // { unread_count }  (al marcar como leídas, para las otras pestañas)
});

module.exports = {
  NOTIFICATION_TYPES,
  POST_NOTIFICATION_TYPES,
  GROUP_NOTIFICATION_TYPES,
  MARKETPLACE_NOTIFICATION_TYPES,
  COURT_NOTIFICATION_TYPES,
  MODERATION_NOTIFICATION_TYPES,
  NOTIFICATION_EVENTS,
};
