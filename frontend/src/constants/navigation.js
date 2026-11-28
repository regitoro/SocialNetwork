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
// accent: color de la sección (SECTION_ACCENTS; en index.css, [data-accent=...] → --accent). Lo usan el indicador
//   activo del menú y los detalles de la página (iconos, chips, estados vacíos).
// mobile: va en la barra inferior del celular (las demás quedan en "Más").
export const NAV_ITEMS = [
  { label: 'Feed', path: '/feed', icon: House, accent: 'feed', mobile: true },
  { label: 'Noticias', path: '/noticias', icon: Newspaper, accent: 'news' },
  { label: 'Marketplace', path: '/marketplace', icon: ShoppingBag, accent: 'market' },
  { label: 'Calendario', path: CALENDAR_PATH, icon: CalendarDays, accent: 'calendar', mobile: true },
  { label: 'Equipos', path: GROUPS_PATH, icon: UsersRound, badge: NAV_BADGES.GROUPS, accent: 'groups', mobile: true },
  // La insignia solo tiene valor para Administrador y Administrativo (para los demás siempre es 0)
  { label: 'Deportes', path: SPORTS_PATH, icon: SPORTS_NAV_ICON, badge: NAV_BADGES.SPORTS, accent: 'sports' },
  { label: 'Mensajes', path: '/chat', icon: MessageCircle, badge: NAV_BADGES.CHAT, accent: 'chat', mobile: true },
  { label: 'Amigos', path: '/amigos', icon: Handshake, badge: NAV_BADGES.FRIEND_REQUESTS, accent: 'friends' },
  // Directo a /u/<tu username> (no a /perfil) para que el menú lo marque como activo
  { label: 'Mi perfil', path: (user) => profilePath(user.username), icon: UserRound, accent: 'feed' },
  {
    label: 'Panel de administración',
    path: '/admin',
    icon: ShieldCheck,
    roles: [ROLES.ADMINISTRADOR],
    badge: NAV_BADGES.ADMIN,
    accent: 'admin',
  },
]

// Acento de cada sección según el inicio de la ruta (el de la página actual lo pone MainLayout en <main>).
// Las rutas que no están aquí (perfil, notificaciones, avisos de moderación...) usan el azul del Feed.
const ACCENT_BY_PREFIX = [
  ['/noticias', 'news'],
  ['/marketplace', 'market'],
  [CALENDAR_PATH, 'calendar'],
  [GROUPS_PATH, 'groups'],
  [SPORTS_PATH, 'sports'],
  ['/chat', 'chat'],
  ['/amigos', 'friends'],
  ['/admin', 'admin'],
]

export function getSectionAccent(pathname) {
  const match = ACCENT_BY_PREFIX.find(([prefix]) => pathname === prefix || pathname.startsWith(`${prefix}/`))
  return match ? match[1] : 'feed'
}

// Sidebar colapsado (solo íconos) en escritorio: se recuerda en localStorage
export const SIDEBAR_COLLAPSED_KEY = 'sidebarCollapsed'

// Opciones que puede ver un rol
export function getNavItems(role) {
  return NAV_ITEMS.filter((item) => !item.roles || item.roles.includes(role))
}

// Ruta final de una opción para este usuario
export function getNavPath(item, user) {
  return typeof item.path === 'function' ? item.path(user) : item.path
}
