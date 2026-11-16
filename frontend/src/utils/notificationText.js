import { NOTIFICATION_TYPES, NOTIFICATIONS_PATH } from '../constants/notifications.js'
import { postPath } from '../constants/posts.js'
import { profilePath } from '../constants/users.js'

// ÚNICO lugar que convierte una notificación en texto y enlace (campana, página, aviso flotante).
// Para agregar un tipo nuevo (chat, grupos...), agrégalo aquí.
// → { text, link }
export function getNotificationInfo(notification) {
  const { type, reference_id: referenceId, actor } = notification
  const name = actor?.username ?? 'Alguien'

  switch (type) {
    case NOTIFICATION_TYPES.LIKE:
      return { text: `A ${name} le gustó tu publicación`, link: postPath(referenceId) }
    case NOTIFICATION_TYPES.COMMENT:
      return { text: `${name} comentó tu publicación`, link: postPath(referenceId) }
    case NOTIFICATION_TYPES.FRIEND_REQUEST:
      // Directo a la pestaña de solicitudes recibidas
      return { text: `${name} te envió una solicitud de amistad`, link: '/amigos?tab=recibidas' }
    case NOTIFICATION_TYPES.FRIEND_ACCEPTED:
      return { text: `${name} aceptó tu solicitud de amistad`, link: actor ? profilePath(actor.username) : '/amigos' }
    default:
      // TODO: textos de los tipos que todavía no se usan (mensajes, grupos, marketplace, eventos, noticias)
      return { text: 'Tienes una notificación nueva', link: NOTIFICATIONS_PATH }
  }
}
