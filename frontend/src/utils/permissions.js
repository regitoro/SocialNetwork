import { ROLES } from '../constants/roles.js'
import { NOTICE_PUBLISHER_ROLES } from '../constants/notices.js'

// Las mismas reglas que aplica el backend (service/posts.service.js y assertCanManageNotice en libs/notices.js).
// Aquí solo sirven para mostrar u ocultar botones: quien realmente valida es el backend.

const isAdmin = (user) => user.role === ROLES.ADMINISTRADOR
const isAuthor = (user, item) => item.author.id === user.id

// Editar un post: solo su autor
export function canEditPost(user, post) {
  return isAuthor(user, post)
}

// Eliminar un post: su autor o un Administrador. En un grupo, también sus admins
// (canModerate = permissions.can_manage_members del grupo, que manda el backend).
export function canDeletePost(user, post, { canModerate = false } = {}) {
  return isAuthor(user, post) || isAdmin(user) || (Boolean(post.group) && canModerate)
}

// Reportar un post, comentario o mensaje: cualquiera, menos su autor (el backend responde 400)
export function canReport(user, item) {
  return !isAuthor(user, item)
}

// Publicar noticias: Administrador y Administrativo
export function canCreateNotice(user) {
  return NOTICE_PUBLISHER_ROLES.includes(user.role)
}

// Editar o eliminar una noticia: un Administrador, o su autor si todavía puede publicar
export function canManageNotice(user, notice) {
  return isAdmin(user) || (canCreateNotice(user) && isAuthor(user, notice))
}

// Eliminar un comentario: su autor, el autor del post o un Administrador
export function canDeleteComment(user, comment, post) {
  return isAuthor(user, comment) || isAuthor(user, post) || isAdmin(user)
}
