// Mismos límites que valida el backend (service/users.service.js)
export const MAX_BIO = 300
export const MIN_SEARCH_LENGTH = 2

// Ruta del perfil público de un usuario. Úsala siempre en lugar de escribir la URL a mano.
export function profilePath(username) {
  return `/u/${encodeURIComponent(username)}`
}
