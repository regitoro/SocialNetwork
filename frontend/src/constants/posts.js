// Mismos límites que valida el backend (service/posts.service.js y libs/upload.js)
export const MAX_POST_CONTENT = 5000
export const MAX_COMMENT_CONTENT = 500

// Imágenes
export const MAX_POST_IMAGES = 4
export const MAX_IMAGE_SIZE_MB = 5
export const MAX_IMAGE_SIZE = MAX_IMAGE_SIZE_MB * 1024 * 1024 // bytes
export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']

// Ruta de una publicación individual. Úsala siempre en lugar de escribir la URL a mano.
export function postPath(id) {
  return `/posts/${id}`
}
