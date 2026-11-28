// Mismos valores que el backend (libs/notificationTypes.js). Úsalos siempre desde aquí, nunca escritos a mano.
export const NOTIFICATION_TYPES = Object.freeze({
  LIKE: 'like', // reference_id = id del post
  COMMENT: 'comment', // reference_id = id del post
  COMMENT_REPLY: 'comment_reply', // reference_id = id del post (respondieron tu comentario)
  MENTION: 'mention', // reference_id = id del post (te mencionaron en un comentario)
  FRIEND_REQUEST: 'friend_request', // reference_id = id de la solicitud
  FRIEND_ACCEPTED: 'friend_accepted', // reference_id = id del usuario que aceptó
  MESSAGE: 'message',
  GROUP_INVITE: 'group_invite', // reference_id = id del grupo (preview = su nombre)
  MARKETPLACE_LIKE: 'marketplace_like',
  MARKETPLACE_COMMENT: 'marketplace_comment',
  MARKETPLACE_COMMENT_REPLY: 'marketplace_comment_reply', // reference_id = id del producto (preview = su título)
  MARKETPLACE_MENTION: 'marketplace_mention', // reference_id = id del producto (preview = su título)
  EVENT: 'event', // reference_id = id del evento de grupo (preview = { title, group, date })
  NOTICE: 'notice', // reference_id = id de la noticia (preview = su título)
  GROUP_JOIN_REQUEST: 'group_join_request', // reference_id = id del grupo (preview = su nombre)
  GROUP_JOIN_ACCEPTED: 'group_join_accepted', // reference_id = id del grupo (preview = su nombre)
  ACCOUNT_REQUEST: 'account_request', // reference_id = id de quien se registró (solo a los administradores)
  // Canchas: reference_id = id del apartado; preview = { court, date, start_time, end_time }
  COURT_REQUEST: 'court_request', // a los responsables (Administrador y Administrativo)
  COURT_APPROVED: 'court_approved', // al solicitante
  COURT_REJECTED: 'court_rejected', // al solicitante (también si se rechazó solo por "Horario ocupado")
  COURT_CANCELLED_BY_GAME: 'court_cancelled_by_game', // al solicitante: un partido oficial ocupó su apartado aprobado
  // Moderación: reference_id = id del aviso (moderation_actions); sin actor (no se revela quién reportó ni moderó)
  MODERATION_WARNING: 'moderation_warning',
  CONTENT_REMOVED: 'content_removed',
})
export const MODERATION_NOTIFICATION_TYPES = Object.freeze([
  NOTIFICATION_TYPES.MODERATION_WARNING,
  NOTIFICATION_TYPES.CONTENT_REMOVED,
])

// Eventos de Socket.IO que manda el servidor
export const NOTIFICATION_EVENTS = Object.freeze({
  NEW: 'notification:new', // { notification, unread_count } (unread_count null en avisos masivos: sumar 1)
  REMOVED: 'notification:removed', // { ids, unread_count, unread_removed? } (null en borrados masivos: restar unread_removed)
  COUNT: 'notification:count', // { unread_count }
})

// Cuántas notificaciones muestra la campana (las demás están en /notificaciones)
export const BELL_PREVIEW_SIZE = 10

// Cuánto tiempo se ve el aviso flotante de una notificación nueva
export const TOAST_DURATION_MS = 5000

export const NOTIFICATIONS_PATH = '/notificaciones'
