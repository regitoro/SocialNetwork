import {
  CalendarDays,
  House,
  MessageCircle,
  Newspaper,
  ShieldCheck,
  ShoppingBag,
  Handshake,
  UserRound,
  UsersRound,
} from 'lucide-react'
import { ROLES } from './roles.js'
import { profilePath } from './users.js'
import { GROUPS_PATH } from './groups.js'
import { CALENDAR_PATH } from './calendar.js'
import { SPORTS_NAV_ICON, SPORTS_PATH } from './sports.js'

// Contadores que puede llevar una opción del menú (va antes de NAV_ITEMS, que la usa; el Sidebar sabe de dónde sale cada uno)
export const NAV_BADGES = Object.freeze({
  FRIEND_REQUESTS: 'friendRequests', // solicitudes de amistad recibidas sin leer
  CHAT: 'chat', // conversaciones con mensajes sin leer
  ADMIN: 'admin', // reportes pendientes + cuentas por aprobar (solo Administrador)
  GROUPS: 'groups', // grupos con mensajes sin leer
  SPORTS: 'sports', // solicitudes de canchas pendientes (solo Administrador y Administrativo)
})

// Texto para lectores de pantalla de cada contador (por defecto "N sin leer")
export const NAV_BADGE_LABELS = Object.freeze({
  [NAV_BADGES.ADMIN]: 'pendientes de revisar en el panel',
  [NAV_BADGES.SPORTS]: 'solicitudes de canchas por revisar',
})

// Única fuente del menú lateral. Para agregar una opción, agrégala aquí.
// roles (opcional): quién la ve. Si no se pone, la ven todos los roles.
// path puede ser una función (user) => ruta, cuando depende del usuario (ver getNavPath).
// badge (opcional): nombre de un contador que el Sidebar pinta junto a la opción (ver NAV_BADGES).
export const NAV_ITEMS = [
  { label: 'Feed', path: '/feed', icon: House },
  { label: 'Noticias', path: '/noticias', icon: Newspaper },
  { label: 'Marketplace', path: '/marketplace', icon: ShoppingBag },
  { label: 'Calendario', path: CALENDAR_PATH, icon: CalendarDays },
  { label: 'Equipos', path: GROUPS_PATH, icon: UsersRound, badge: NAV_BADGES.GROUPS },
  // La insignia solo tiene valor para Administrador y Administrativo (para los demás siempre es 0)
  { label: 'Deportes', path: SPORTS_PATH, icon: SPORTS_NAV_ICON, badge: NAV_BADGES.SPORTS },
  { label: 'Mensajes', path: '/chat', icon: MessageCircle, badge: NAV_BADGES.CHAT },
  { label: 'Amigos', path: '/amigos', icon: Handshake, badge: NAV_BADGES.FRIEND_REQUESTS },
  // Directo a /u/<tu username> (no a /perfil) para que el menú lo marque como activo
  { label: 'Mi perfil', path: (user) => profilePath(user.username), icon: UserRound },
  {
    label: 'Panel de administración',
    path: '/admin',
    icon: ShieldCheck,
    roles: [ROLES.ADMINISTRADOR],
    badge: NAV_BADGES.ADMIN,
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
