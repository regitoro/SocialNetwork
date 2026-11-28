// La misma regla que el backend (usernameFromEmail en libs/auth.js): el nombre de usuario es la parte del correo
// antes de la @, en minúsculas. Solo a-z, 0-9, punto, guion y guion bajo; sin empezar ni terminar con punto; de 3 a
// 100 caracteres y sin los nombres reservados. Aquí solo sirve para la vista previa "Tu usuario será @regi123": el
// backend es quien lo genera (y le agrega un sufijo, -2, si ya existe).
// → el username, o null si con ese correo no se puede crear una cuenta (o todavía no tiene @)
const USERNAME_REGEX = /^[a-z0-9_-](?:[a-z0-9._-]*[a-z0-9_-])?$/
const RESERVED_USERNAMES = ['me', 'search']
export const MIN_USERNAME = 3
export const MAX_USERNAME = 100
export const EMAIL_NOT_USABLE_MESSAGE = 'Este correo no se puede usar para crear una cuenta'

export function usernameFromEmail(email) {
  const normalized = String(email ?? '').trim().toLowerCase()
  const at = normalized.lastIndexOf('@')
  if (at < 1) return null
  const local = normalized.slice(0, at)
  const valid =
    USERNAME_REGEX.test(local) && local.length >= MIN_USERNAME && local.length <= MAX_USERNAME && !RESERVED_USERNAMES.includes(local)
  return valid ? local : null
}

// Nombre a mostrar de un usuario: su nombre completo (o el username si por algo no llegó)
export const displayName = (user) => user?.full_name || user?.username || ''
