import { NavLink } from 'react-router-dom'
import { LayoutGroup, motion } from 'framer-motion'
import { Menu } from 'lucide-react'
import { useAuth } from '../../context/AuthContext.jsx'
import { NAV_BADGE_LABELS, getNavItems, getNavPath } from '../../constants/navigation.js'
import { useNavBadges } from '../../hooks/useNavBadges.js'

const SPRING = { type: 'spring', stiffness: 480, damping: 38, mass: 0.9 }
const ITEM_CLASS = 'relative flex flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium'

// Barra de navegación inferior del celular (vidrio). Las opciones con mobile: true (constants/navigation.js) y
// "Más", que abre el menú completo (onMore). La opción activa toma el color de su sección.
function MobileNav({ onMore }) {
  const { user } = useAuth()
  const badges = useNavBadges()
  const items = getNavItems(user.role).filter((item) => item.mobile)

  return (
    <nav
      aria-label="Navegación principal"
      className="glass fixed inset-x-0 bottom-0 z-30 border-t pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <LayoutGroup id="mobile-nav">
        <ul className="flex h-16 items-stretch px-2">
          {items.map((item) => {
            const count = item.badge ? badges[item.badge] : 0
            return (
              <li key={item.label} data-accent={item.accent} className="flex flex-1">
                <NavLink
                  to={getNavPath(item, user)}
                  className={({ isActive }) => `${ITEM_CLASS} ${isActive ? 'text-white' : 'text-gray-500'}`}
                >
                  {({ isActive }) => (
                    <>
                      {isActive && (
                        <motion.span
                          layoutId="mobile-active"
                          transition={SPRING}
                          aria-hidden="true"
                          className="absolute top-0 h-[3px] w-8 rounded-b-full bg-(--accent)"
                        />
                      )}
                      <span className="relative">
                        <item.icon
                          className={`size-[22px] ${isActive ? 'accent-solid' : ''}`}
                          strokeWidth={isActive ? 2.1 : 1.8}
                          aria-hidden="true"
                        />
                        {count > 0 && (
                          <span className="absolute -top-1 -right-2 min-w-4 rounded-full border-2 border-page bg-primary px-1 text-center text-[9px] leading-3 font-bold text-white">
                            {count > 9 ? '9+' : count}
                            <span className="sr-only"> {NAV_BADGE_LABELS[item.badge] ?? 'sin leer'}</span>
                          </span>
                        )}
                      </span>
                      {item.label}
                    </>
                  )}
                </NavLink>
              </li>
            )
          })}
          <li className="flex flex-1">
            <button type="button" onClick={onMore} className={`${ITEM_CLASS} text-gray-500`}>
              <Menu className="size-[22px]" strokeWidth={1.8} aria-hidden="true" />
              Más
            </button>
          </li>
        </ul>
      </LayoutGroup>
    </nav>
  )
}

export default MobileNav
