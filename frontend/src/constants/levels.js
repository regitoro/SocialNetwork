import { Building2, Lock, UsersRound } from 'lucide-react'

// Mismos nombres exactos y orden que en el backend (backend/src/libs/levels.js).
// Úsalos siempre desde aquí, nunca escritos a mano.
// No hay "Público": toda la red requiere sesión, así que Institucional ya es "todos".
export const LEVELS = Object.freeze({
  INSTITUCIONAL: 'Institucional',
  AMIGOS: 'Amigos',
  PRIVADO: 'Privado',
})

// Nivel seleccionado por defecto al crear un post (el backend usa el mismo si no se manda level_id)
export const DEFAULT_LEVEL = LEVELS.INSTITUCIONAL

// Icono y explicación corta de cada nivel (selector y tarjeta del post)
const LEVEL_INFO = {
  [LEVELS.INSTITUCIONAL]: { icon: Building2, hint: 'Toda la comunidad' },
  [LEVELS.AMIGOS]: { icon: UsersRound, hint: 'Solo tus amigos' },
  [LEVELS.PRIVADO]: { icon: Lock, hint: 'Solo tú' },
}

export function getLevelInfo(name) {
  return LEVEL_INFO[name] ?? LEVEL_INFO[DEFAULT_LEVEL]
}
