import { ROLES } from '../constants/roles.js'

// Las mismas reglas que aplica el backend (service/posts.service.js).
// Aquí solo sirven para mostrar u ocultar botones: quien realmente valida es el backend.

const isAdmin = (user) => user.role === ROLES.ADMINISTRADOR
const isAuthor = (user, item) => item.author.id === user.id

// Editar un post: solo su autor
export function canEditPost(user, post) {
  return isAuthor(user, post)
}

// Eliminar un post: su autor o un Administrador
export function canDeletePost(user, post) {
  return isAuthor(user, post) || isAdmin(user)
}

// Reportar un post, comentario o mensaje: cualquiera, menos su autor (el backend responde 400)
export function canReport(user, item) {
  return !isAuthor(user, item)
}

// Eliminar un comentario: su autor, el autor del post o un Administrador
export function canDeleteComment(user, comment, post) {
  return isAuthor(user, comment) || isAuthor(user, post) || isAdmin(user)
}
