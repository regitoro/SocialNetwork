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

// Única fuente del menú lateral. Para agregar una opción, agrégala aquí.
// roles (opcional): quién la ve. Si no se pone, la ven todos los roles.
export const NAV_ITEMS = [
  { label: 'Feed', path: '/feed', icon: House },
  { label: 'Noticias', path: '/noticias', icon: Newspaper },
  { label: 'Marketplace', path: '/marketplace', icon: ShoppingBag },
  { label: 'Calendario', path: '/calendario', icon: CalendarDays },
  { label: 'Equipos', path: '/equipos', icon: UsersRound },
  { label: 'Mensajes', path: '/chat', icon: MessageCircle },
  { label: 'Mi perfil', path: '/perfil', icon: UserRound },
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
