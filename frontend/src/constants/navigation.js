import {
  CalendarDays,
  House,
  MessageCircle,
  Newspaper,
  ShieldCheck,
  ShoppingBag,
  UserRound,
  UsersRound,
} from 'lucide-react'
import { ROLES } from './roles.js'
import { profilePath } from './users.js'

// Única fuente del menú lateral. Para agregar una opción, agrégala aquí.
// roles (opcional): quién la ve. Si no se pone, la ven todos los roles.
// path puede ser una función (user) => ruta, cuando depende del usuario (ver getNavPath).
export const NAV_ITEMS = [
  { label: 'Feed', path: '/feed', icon: House },
  { label: 'Noticias', path: '/noticias', icon: Newspaper },
  { label: 'Marketplace', path: '/marketplace', icon: ShoppingBag },
  { label: 'Calendario', path: '/calendario', icon: CalendarDays },
  { label: 'Equipos', path: '/equipos', icon: UsersRound },
  { label: 'Mensajes', path: '/chat', icon: MessageCircle },
  // Directo a /u/<tu username> (no a /perfil) para que el menú lo marque como activo
  { label: 'Mi perfil', path: (user) => profilePath(user.username), icon: UserRound },
  {
    label: 'Panel de administración',
    path: '/admin',
    icon: ShieldCheck,
    roles: [ROLES.ADMINISTRADOR],
  },
]

// Opciones que puede ver un rol
export function getNavItems(role) {
  return NAV_ITEMS.filter((item) => !item.roles || item.roles.includes(role))
}

// Ruta final de una opción para este usuario
export function getNavPath(item, user) {
  return typeof item.path === 'function' ? item.path(user) : item.path
}
