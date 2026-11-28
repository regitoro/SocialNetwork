import { useEffect } from 'react'
import { NavLink } from 'react-router-dom'
import { LayoutGroup, motion } from 'framer-motion'
import { PanelLeftClose, PanelLeftOpen, X } from 'lucide-react'
import { useAuth } from '../../context/AuthContext.jsx'
import { NAV_BADGE_LABELS, getNavItems, getNavPath } from '../../constants/navigation.js'
import { useLockBodyScroll } from '../../hooks/useLockBodyScroll.js'
import { useNavBadges } from '../../hooks/useNavBadges.js'
import CountBadge from '../ui/CountBadge.jsx'
import Logo from './Logo.jsx'

// El indicador activo se desliza entre opciones con este spring (con "reducir movimiento", MotionConfig lo quita)
const SPRING = { type: 'spring', stiffness: 480, damping: 38, mass: 0.9 }

// Píldora de la opción activa (ver DESIGN.md → Menú lateral): fondo #1A1D24 un poco elevado, borde sutil, brillo
// interior arriba y, a la derecha, una barra de 3px del color de la sección con un resplandor que se difumina
// hacia adentro. Es lo único de la app que lleva resplandor.
function ActivePill() {
  return (
    <motion.span
      layoutId="nav-active"
      transition={SPRING}
      aria-hidden="true"
      className="absolute inset-0 overflow-hidden rounded-[11px] border border-white/[0.07] bg-[#1a1d24] shadow-[inset_0_1px_0_rgb(255_255_255/0.06),0_1px_2px_rgb(0_0_0/0.5),0_4px_12px_-4px_rgb(0_0_0/0.6)]"
    >
      <span className="absolute inset-y-0 right-0 w-2/5 bg-[linear-gradient(to_left,color-mix(in_srgb,var(--accent)_22%,transparent),transparent)]" />
      <span className="absolute top-1/2 right-0 h-[60%] w-[3px] -translate-y-1/2 rounded-l-full bg-(--accent) shadow-[0_0_10px_1px_color-mix(in_srgb,var(--accent)_65%,transparent)]" />
    </motion.span>
  )
}

// Lista de opciones del menú. collapsed: solo íconos, con el nombre como tooltip al pasar el mouse o con el foco.
function NavItems({ collapsed, onNavigate }) {
  const { user } = useAuth()
  const items = getNavItems(user.role)
  const badges = useNavBadges()

  return (
    <ul className="space-y-1">
      {items.map((item) => {
        const count = item.badge ? badges[item.badge] : 0
        const badgeLabel = `${count} ${NAV_BADGE_LABELS[item.badge] ?? 'sin leer'}`
        return (
          <li key={item.label} data-accent={item.accent}>
            <NavLink
              to={getNavPath(item, user)}
              onClick={onNavigate}
              aria-label={collapsed ? item.label : undefined}
              className={({ isActive }) =>
                `group relative flex h-11 items-center rounded-[11px] text-sm font-medium transition-colors duration-200 ${
                  collapsed ? 'justify-center' : 'gap-3 px-3'
                } ${isActive ? 'text-white' : 'text-gray-500 hover:bg-white/[0.04] hover:text-gray-800'}`
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && <ActivePill />}
                  <span className="relative">
                    <item.icon
                      className={`size-[19px] shrink-0 transition-colors duration-200 ${isActive ? 'accent-solid' : ''}`}
                      strokeWidth={isActive ? 2.1 : 1.8}
                      aria-hidden="true"
                    />
                    {/* Colapsado: el contador se vuelve un punto azul en la esquina del ícono */}
                    {collapsed && count > 0 && (
                      <span className="absolute -top-1 -right-1.5 size-2.5 rounded-full border-2 border-surface bg-primary">
                        <span className="sr-only">{badgeLabel}</span>
                      </span>
                    )}
                  </span>
                  {!collapsed && (
                    <>
                      <span className="relative flex-1 truncate">{item.label}</span>
                      {item.badge && <CountBadge count={count} label={badgeLabel} className="relative mr-1.5" />}
                    </>
                  )}
                  {collapsed && (
                    <span
                      role="tooltip"
                      className="pointer-events-none absolute left-full z-50 ml-3 rounded-lg border border-line-strong bg-elevated px-2.5 py-1.5 text-xs font-medium whitespace-nowrap text-gray-900 opacity-0 shadow-[var(--shadow-float)] transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
                    >
                      {item.label}
                    </span>
                  )}
                </>
              )}
            </NavLink>
          </li>
        )
      })}
    </ul>
  )
}

// Menú lateral (vidrio: el contenido se ve desenfocado detrás).
// - md+: fijo a la izquierda, de alto completo. De md a lg siempre colapsado (solo íconos); desde lg, el usuario lo
//   colapsa o expande con el botón junto al logo (collapsed / onToggleCollapsed; MainLayout lo recuerda).
// - Celular: no hay sidebar (la barra inferior lo reemplaza). "Más" abre este mismo menú como panel desde la
//   izquierda (mobileOpen / onMobileClose).
function Sidebar({ collapsed, canToggle, onToggleCollapsed, mobileOpen, onMobileClose }) {
  // Con el panel abierto la página de atrás no hace scroll; Escape lo cierra
  useLockBodyScroll(mobileOpen)
  useEffect(() => {
    if (!mobileOpen) return
    const handleKey = (event) => {
      if (event.key === 'Escape') onMobileClose()
    }
    document.addEventListener('keydown', handleKey)
    return () => document.removeEventListener('keydown', handleKey)
  }, [mobileOpen, onMobileClose])

  const ToggleIcon = collapsed ? PanelLeftOpen : PanelLeftClose

  return (
    <>
      {/* Escritorio y tablet */}
      <aside
        aria-label="Menú principal"
        className={`glass fixed inset-y-0 left-0 z-30 hidden flex-col border-r transition-[width] duration-250 ease-out md:flex ${
          collapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        <div className={`flex h-16 shrink-0 items-center ${collapsed ? 'justify-center' : 'justify-between pr-3 pl-4'}`}>
          <Logo showName={!collapsed} />
          {canToggle && !collapsed && (
            <button
              type="button"
              onClick={onToggleCollapsed}
              aria-label="Colapsar menú"
              title="Colapsar menú"
              className="rounded-lg p-1.5 text-gray-500 transition-colors hover:bg-white/[0.06] hover:text-gray-900"
            >
              <ToggleIcon className="size-[18px]" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Colapsado: sin overflow para que los tooltips puedan salir del menú */}
        <nav className={`flex-1 px-3 pt-3 ${collapsed ? '' : 'overflow-y-auto'}`}>
          <LayoutGroup id="sidebar">
            <NavItems collapsed={collapsed} />
          </LayoutGroup>
        </nav>

        {canToggle && collapsed && (
          <div className="flex justify-center p-3">
            <button
              type="button"
              onClick={onToggleCollapsed}
              aria-label="Expandir menú"
              title="Expandir menú"
              className="rounded-lg p-2 text-gray-500 transition-colors hover:bg-white/[0.06] hover:text-gray-900"
            >
              <ToggleIcon className="size-[18px]" aria-hidden="true" />
            </button>
          </div>
        )}
      </aside>

      {/* Celular: panel "Más" */}
      <div
        aria-hidden="true"
        onClick={onMobileClose}
        className={`fixed inset-0 z-40 bg-black/50 backdrop-blur-sm transition-opacity duration-200 md:hidden ${
          mobileOpen ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      />
      <aside
        aria-label="Menú principal"
        className={`fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col border-r border-line-strong bg-elevated transition-[translate,visibility] duration-250 ease-out md:hidden ${
          mobileOpen ? 'visible translate-x-0' : 'invisible -translate-x-full'
        }`}
      >
        <div className="flex h-16 shrink-0 items-center justify-between gap-2 px-4">
          <Logo onClick={onMobileClose} />
          <button
            type="button"
            onClick={onMobileClose}
            aria-label="Cerrar menú"
            className="rounded-lg p-2 text-gray-500 hover:bg-white/[0.06] hover:text-gray-900"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        </div>
        <nav className="flex-1 overflow-y-auto px-3 pt-2 pb-6">
          <LayoutGroup id="sidebar-mobile">
            <NavItems collapsed={false} onNavigate={onMobileClose} />
          </LayoutGroup>
        </nav>
      </aside>
    </>
  )
}

export default Sidebar
