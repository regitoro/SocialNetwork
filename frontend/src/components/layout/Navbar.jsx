import { useCallback, useEffect, useState } from 'react'
import { Menu, Search } from 'lucide-react'
import Logo from './Logo.jsx'
import NotificationBell from './NotificationBell.jsx'
import UserMenu from './UserMenu.jsx'
import UserSearch from './UserSearch.jsx'
import { onUserSearchFocusRequest } from '../../utils/userSearchFocus.js'

// Mismo punto de quiebre que md: de Tailwind (la búsqueda de la barra solo se ve desde ahí)
const DESKTOP_SEARCH_QUERY = '(min-width: 48rem)'

// Barra superior. onMenuClick abre el Sidebar en móvil/tablet.
function Navbar({ onMenuClick }) {
  // En celular la búsqueda no cabe en la barra: el icono abre un panel debajo
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false)
  const closeMobileSearch = useCallback(() => setMobileSearchOpen(false), [])
  // Cada vez que otra página pide enfocar la búsqueda (requestUserSearchFocus) este número sube y UserSearch se
  // enfoca. En celular, además, se abre el panel de búsqueda.
  const [focusRequest, setFocusRequest] = useState(0)

  useEffect(
    () =>
      onUserSearchFocusRequest(() => {
        if (!window.matchMedia(DESKTOP_SEARCH_QUERY).matches) setMobileSearchOpen(true)
        setFocusRequest((count) => count + 1)
      }),
    [],
  )

  return (
    <header className="sticky top-0 z-30 h-16 border-b border-gray-200 bg-surface">
      <div className="flex h-full items-center gap-2 px-3 sm:gap-4 sm:px-4">
        {/* Hamburguesa: solo en pantallas sin Sidebar fijo */}
        <button
          type="button"
          onClick={onMenuClick}
          aria-label="Abrir menú"
          className="rounded-lg p-2 text-gray-600 hover:bg-gray-100 lg:hidden"
        >
          <Menu className="size-6" aria-hidden="true" />
        </button>

        <div className="lg:w-60">
          <Logo hideNameOnMobile />
        </div>

        {/* Búsqueda de usuarios (tablet y escritorio) */}
        <UserSearch focusRequest={focusRequest} className="mx-auto hidden w-full max-w-md md:block" />

        <div className="ml-auto flex items-center gap-1 sm:gap-2 md:ml-0">
          <button
            type="button"
            onClick={() => setMobileSearchOpen(true)}
            aria-label="Buscar usuarios"
            aria-expanded={mobileSearchOpen}
            className="rounded-full p-2 text-gray-600 hover:bg-gray-100 md:hidden"
          >
            <Search className="size-5" aria-hidden="true" />
          </button>
          <NotificationBell />
          <UserMenu />
        </div>
      </div>

      {/* Panel de búsqueda en celular: se cierra al elegir un resultado, con Esc o tocando fuera */}
      {mobileSearchOpen && (
        <div className="absolute inset-x-0 top-full border-b border-gray-200 bg-surface p-3 shadow-md md:hidden">
          <UserSearch autoFocus focusRequest={focusRequest} onDone={closeMobileSearch} />
        </div>
      )}
    </header>
  )
}

export default Navbar
