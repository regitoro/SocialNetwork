import { BadgeCheck, LayoutList, UsersRound } from 'lucide-react'

// Mismos límites que valida el backend (service/posts.service.js y libs/upload.js)
export const MAX_POST_CONTENT = 5000
export const MAX_COMMENT_CONTENT = 500

// Imágenes
export const MAX_POST_IMAGES = 4
// Límite al ELEGIR una imagen (20 MB). Antes de subirla se comprime en el navegador (utils/compressImage.js); el
// backend acepta hasta 15 MB por si alguna llega sin comprimir.
export const MAX_IMAGE_SIZE_MB = 20
export const MAX_IMAGE_SIZE = MAX_IMAGE_SIZE_MB * 1024 * 1024 // bytes
export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']

// Ruta de una publicación individual. Úsala siempre en lugar de escribir la URL a mano.
export function postPath(id) {
  return `/posts/${id}`
}

// --- Filtros del feed ---
// Valores que acepta el backend en GET /posts?filter= (backend/src/service/posts.service.js, FEED_FILTERS).
// Se suman a la visibilidad: nunca muestran algo que el usuario no podría ver en "Todos".
export const FEED_FILTERS = Object.freeze({
  ALL: 'all',
  FRIENDS: 'friends', // solo posts de amigos aceptados (no los propios)
  OFFICIAL: 'official', // solo nivel Institucional
})

// Parámetro de la URL del Feed (?filtro=amigos). "Todos" no lleva parámetro.
export const FEED_FILTER_PARAM = 'filtro'

// Pestañas del Feed, en orden. param: valor en la URL (en español)
export const FEED_FILTER_OPTIONS = [
  { id: FEED_FILTERS.ALL, param: null, label: 'Todos', icon: LayoutList },
  { id: FEED_FILTERS.FRIENDS, param: 'amigos', label: 'Amigos', icon: UsersRound },
  { id: FEED_FILTERS.OFFICIAL, param: 'oficial', label: 'Oficial', icon: BadgeCheck },
]

// Valor de ?filtro= → filtro del backend (uno desconocido o vacío → Todos)
export function feedFilterFromParam(param) {
  return FEED_FILTER_OPTIONS.find((option) => option.param && option.param === param)?.id ?? FEED_FILTERS.ALL
}

// ¿Un post que acabas de publicar entra en la lista de ese filtro? (misma regla que el backend)
// - Amigos: nunca, porque tus propios posts no salen ahí.  - Oficial: solo si es Institucional.
export function postMatchesFeedFilter(post, filter) {
  if (filter === FEED_FILTERS.FRIENDS) return false
  if (filter === FEED_FILTERS.OFFICIAL) return post.is_official === true
  return true
}
