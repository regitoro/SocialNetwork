// Constantes de las notificaciones. Úsalas siempre desde aquí, nunca escritas a mano.
// No requiere ningún otro módulo para evitar dependencias circulares (el modelo la importa).

// Valores del enum notifications.type. Están todos aunque por ahora solo se usen los 4 primeros.
const NOTIFICATION_TYPES = Object.freeze({
  LIKE: 'like', // reference_id = id del post
  COMMENT: 'comment', // reference_id = id del post
  FRIEND_REQUEST: 'friend_request', // reference_id = id de la solicitud (fila de friends)
  FRIEND_ACCEPTED: 'friend_accepted', // reference_id = id del usuario que aceptó
  MESSAGE: 'message', // TODO: chat
  GROUP_INVITE: 'group_invite', // TODO: grupos
  MARKETPLACE_LIKE: 'marketplace_like', // TODO: marketplace
  MARKETPLACE_COMMENT: 'marketplace_comment', // TODO: marketplace
  EVENT: 'event', // TODO: calendario
  NOTICE: 'notice', // reference_id = id de la noticia (solo las de prioridad alta, a todos los activos)
});

// Eventos de Socket.IO que el servidor emite al usuario (sala user:<id>)
const NOTIFICATION_EVENTS = Object.freeze({
  // unread_count: null cuando es un aviso masivo (notifyMany): el frontend suma 1
  NEW: 'notification:new', // { notification, unread_count }
  // unread_count: null en un borrado masivo (removeManyByReference): el frontend resta unread_removed
  REMOVED: 'notification:removed', // { ids, unread_count, unread_removed? }
  COUNT: 'notification:count', // { unread_count }  (al marcar como leídas, para las otras pestañas)
});

module.exports = { NOTIFICATION_TYPES, NOTIFICATION_EVENTS };
