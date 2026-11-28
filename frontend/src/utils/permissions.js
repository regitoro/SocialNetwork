import { ROLES } from '../constants/roles.js'
import { NOTICE_PUBLISHER_ROLES } from '../constants/notices.js'
import { CATEGORY_MANAGER_ROLES, SCHOOL_EVENT_CREATOR_ROLES } from '../constants/calendar.js'
import { SPORTS_MANAGER_ROLES } from '../constants/sports.js'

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

// Marketplace (assertCanManageProduct en marketplace.service): editar → solo el vendedor; borrar → el vendedor o
// un Administrador
const isSeller = (user, product) => product.seller.id === user.id

export function canEditProduct(user, product) {
  return isSeller(user, product)
}

export function canDeleteProduct(user, product) {
  return isSeller(user, product) || isAdmin(user)
}

// Borrar una pregunta del Marketplace: su autor, el vendedor o un Administrador (como en los posts)
export function canDeleteProductComment(user, comment, product) {
  return isAuthor(user, comment) || isSeller(user, product) || isAdmin(user)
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

// Crear eventos escolares (globales): Administrativo y Administrador. Los de grupo dependen de
// permissions.can_create_events del grupo; editar o borrar cada evento lo dice su can_edit (lo calcula el backend).
export function canCreateSchoolEvent(user) {
  return SCHOOL_EVENT_CREATOR_ROLES.includes(user.role)
}

// Crear, editar y borrar categorías del calendario: Administrativo y Administrador
export function canManageCategories(user) {
  return CATEGORY_MANAGER_ROLES.includes(user.role)
}

// Deportes (canManageSports en sports.service): partidos, canchas y revisar solicitudes → Administrador y Administrativo
export function canManageSports(user) {
  return SPORTS_MANAGER_ROLES.includes(user.role)
}

// ¿Borrar este contenido es moderar? La misma regla que recordContentRemoval (backend/moderation.service): quien borra
// no es el autor, ni el dueño del post o producto donde está el comentario (ownerId). En ese caso se pide el motivo
// (ModerationDialog en lugar de ConfirmDialog) y el autor recibe un aviso de moderación.
export function isModeratorDelete(user, authorId, ownerId = null) {
  return authorId !== user.id && ownerId !== user.id
}
