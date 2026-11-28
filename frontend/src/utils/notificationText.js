import { NOTIFICATION_TYPES, NOTIFICATIONS_PATH } from '../constants/notifications.js'
import { calendarPath } from '../constants/calendar.js'
import { groupPath } from '../constants/groups.js'
import { noticePath } from '../constants/notices.js'
import { productPath } from '../constants/marketplace.js'
import { postPath } from '../constants/posts.js'
import { profilePath } from '../constants/users.js'
import { PENDING_USERS_PATH } from '../constants/admin.js'
import { SPORTS_TABS, sportsPath } from '../constants/sports.js'
import { formatDateLabel } from './calendarDates.js'
import { MODERATION_PATH } from '../constants/moderation.js'
import { displayName } from './username.js'

// ÚNICO lugar que convierte una notificación en texto y enlace (campana, página, aviso flotante).
// Para agregar un tipo nuevo (marketplace, eventos...), agrégalo aquí.
// → { text, link, parts, actorLink }
//   - text: la frase completa ("A ana le gustó tu publicación"), para el aviso flotante y lectores de pantalla.
//   - link: a dónde lleva la notificación.
//   - parts: { before, name, after } la frase partida alrededor del nombre, para que el nombre sea un
//     enlace aparte al perfil (como en Instagram). name es null si no hay actor (la generó el sistema).
//   - actorLink: perfil de quien la provocó, o null.
// Nombre del grupo de una notificación de grupo (si el grupo ya no existe, preview llega en null)
const groupName = (notification) => notification.preview ?? 'un grupo'
// Título del producto de una notificación del Marketplace (preview; null si el producto ya no existe)
const productTitle = (notification) => notification.preview ?? 'un producto'
// Cancha y fecha de un apartado (preview = { court, date, start_time, end_time }; null si ya no existe)
const courtWhat = (notification) => notification.preview?.court ?? 'una cancha'
const courtWhen = (notification) => {
  const preview = notification.preview
  return preview ? `${formatDateLabel(preview.date, { year: false })} de ${preview.start_time} a ${preview.end_time}` : 'una fecha'
}

export function getNotificationInfo(notification) {
  const { type, reference_id: referenceId, actor } = notification
  // El texto usa el NOMBRE COMPLETO del actor (el enlace va a su perfil, por su username)
  const name = actor ? displayName(actor) : null
  const actorLink = actor ? profilePath(actor.username) : null

  // before + nombre + after. Sin actor se usa "Alguien" (sin enlace).
  const build = (before, after, link) => ({
    text: `${before}${name ?? 'Alguien'}${after}`,
    link,
    parts: { before, name: name ?? 'Alguien', after },
    actorLink,
  })

  switch (type) {
    case NOTIFICATION_TYPES.LIKE:
      return build('A ', ' le gustó tu publicación', postPath(referenceId))
    case NOTIFICATION_TYPES.COMMENT:
      return build('', ' comentó tu publicación', postPath(referenceId))
    case NOTIFICATION_TYPES.COMMENT_REPLY:
      return build('', ' respondió a tu comentario', postPath(referenceId))
    case NOTIFICATION_TYPES.MENTION:
      return build('', ' te mencionó en un comentario', postPath(referenceId))
    case NOTIFICATION_TYPES.FRIEND_REQUEST:
      // Directo a la pestaña de solicitudes recibidas
      return build('', ' te envió una solicitud de amistad', '/amigos?tab=recibidas')
    case NOTIFICATION_TYPES.FRIEND_ACCEPTED:
      return build('', ' aceptó tu solicitud de amistad', actorLink ?? '/amigos')
    case NOTIFICATION_TYPES.NOTICE: {
      // El nombre del autor no va en la frase (es un aviso de la institución); su foto sí lleva a su perfil.
      // preview = título de la noticia (lo manda el backend)
      const text = notification.preview ? `Nuevo aviso importante: ${notification.preview}` : 'Nuevo aviso importante'
      return { text, link: noticePath(referenceId), parts: { before: text, name: null, after: '' }, actorLink }
    }
    // Grupos: preview = nombre del grupo (lo manda el backend)
    case NOTIFICATION_TYPES.GROUP_INVITE:
      return build('', ` te agregó al grupo ${groupName(notification)}`, groupPath(referenceId))
    case NOTIFICATION_TYPES.GROUP_JOIN_REQUEST:
      return build('', ` quiere unirse a ${groupName(notification)}`, groupPath(referenceId))
    case NOTIFICATION_TYPES.GROUP_JOIN_ACCEPTED: {
      // La frase no lleva el nombre de quien aceptó; su foto sí lleva a su perfil
      const text = `Tu solicitud para unirte a ${groupName(notification)} fue aceptada`
      return { text, link: groupPath(referenceId), parts: { before: text, name: null, after: '' }, actorLink }
    }
    case NOTIFICATION_TYPES.EVENT: {
      // preview = { title, group, date } del evento (null si ya se borró)
      const event = notification.preview
      return build(
        '',
        event ? ` programó ${event.title} en ${event.group}` : ' programó un evento en un grupo',
        calendarPath(event?.date),
      )
    }
    // Marketplace: preview = título del producto (lo manda el backend)
    case NOTIFICATION_TYPES.MARKETPLACE_LIKE:
      return build('A ', ` le interesa tu producto ${productTitle(notification)}`, productPath(referenceId))
    case NOTIFICATION_TYPES.MARKETPLACE_COMMENT:
      return build('', ` preguntó sobre tu producto ${productTitle(notification)}`, productPath(referenceId))
    // Respuestas y menciones: el mismo texto que en los posts, más el producto (enlace al producto)
    case NOTIFICATION_TYPES.MARKETPLACE_COMMENT_REPLY:
      return build('', ` respondió a tu comentario en ${productTitle(notification)}`, productPath(referenceId))
    case NOTIFICATION_TYPES.MARKETPLACE_MENTION:
      return build('', ` te mencionó en un comentario de ${productTitle(notification)}`, productPath(referenceId))
    // Alguien se registró: lleva a las cuentas por aprobar. Su perfil todavía no existe (está pendiente), así que
    // el nombre y la foto no llevan a ningún lado.
    case NOTIFICATION_TYPES.ACCOUNT_REQUEST:
      return { ...build('', ' solicitó una cuenta', PENDING_USERS_PATH), actorLink: null }
    // Canchas de Deportes
    case NOTIFICATION_TYPES.COURT_REQUEST:
      return build('', ` solicitó apartar ${courtWhat(notification)} el ${courtWhen(notification)}`, sportsPath(SPORTS_TABS.REQUESTS))
    case NOTIFICATION_TYPES.COURT_APPROVED:
    case NOTIFICATION_TYPES.COURT_REJECTED: {
      // La frase no lleva el nombre de quien la revisó; su foto sí lleva a su perfil
      const result = type === NOTIFICATION_TYPES.COURT_APPROVED ? 'aprobado' : 'rechazado'
      const text = `Tu apartado de ${courtWhat(notification)} el ${courtWhen(notification)} fue ${result}`
      return { text, link: sportsPath(SPORTS_TABS.MINE), parts: { before: text, name: null, after: '' }, actorLink }
    }
    case NOTIFICATION_TYPES.COURT_CANCELLED_BY_GAME: {
      const text = `Tu apartado de ${courtWhat(notification)} el ${courtWhen(notification)} se canceló por un partido oficial. Lo sentimos`
      return { text, link: sportsPath(SPORTS_TABS.MINE), parts: { before: text, name: null, after: '' }, actorLink }
    }
    // Moderación: sin actor (no se revela quién reportó ni quién moderó)
    case NOTIFICATION_TYPES.MODERATION_WARNING:
    case NOTIFICATION_TYPES.CONTENT_REMOVED: {
      const text =
        type === NOTIFICATION_TYPES.MODERATION_WARNING ? 'Recibiste una advertencia de moderación' : 'Se eliminó contenido tuyo'
      return { text, link: MODERATION_PATH, parts: { before: text, name: null, after: '' }, actorLink: null }
    }
    default: {
      // TODO: texto del tipo "message" (los mensajes del chat no crean notificaciones por ahora)
      const text = 'Tienes una notificación nueva'
      return { text, link: NOTIFICATIONS_PATH, parts: { before: text, name: null, after: '' }, actorLink: null }
    }
  }
}
