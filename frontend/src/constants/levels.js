import { Building2, Globe, Lock, UsersRound } from 'lucide-react'

// Mismos nombres exactos y orden que en el backend (backend/src/libs/levels.js).
// Úsalos siempre desde aquí, nunca escritos a mano.
// Qué niveles puede usar cada rol (y cuál es su nivel por defecto) lo decide el backend:
// llega en GET /posts/levels (ver hooks/useLevels.js).
export const LEVELS = Object.freeze({
  INSTITUCIONAL: 'Institucional',
  AMIGOS: 'Amigos',
  PRIVADO: 'Privado',
})

// Cómo se muestra cada nivel. El nivel Amigos depende de la privacidad de la cuenta del autor:
// cuenta pública → lo ven todos; cuenta privada → solo sus amigos.
const LEVEL_DISPLAY = {
  [LEVELS.INSTITUCIONAL]: () => ({
    label: LEVELS.INSTITUCIONAL,
    icon: Building2,
    hint: 'Publicación oficial: la ve toda la comunidad',
  }),
  [LEVELS.AMIGOS]: (isPrivate) =>
    isPrivate === false
      ? { label: 'Todos (cuenta pública)', icon: Globe, hint: 'Tu cuenta es pública: lo ven todos' }
      : { label: LEVELS.AMIGOS, icon: UsersRound, hint: 'Solo tus amigos' },
  [LEVELS.PRIVADO]: () => ({ label: LEVELS.PRIVADO, icon: Lock, hint: 'Solo tú' }),
}

// → { label, icon, hint }. isPrivate: privacidad de la cuenta del autor (solo importa en Amigos).
export function getLevelDisplay(name, isPrivate) {
  const display = LEVEL_DISPLAY[name] ?? LEVEL_DISPLAY[LEVELS.PRIVADO]
  return display(isPrivate)
}
