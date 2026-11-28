import { useCallback, useEffect, useState } from 'react'
import { Search } from 'lucide-react'
import Logo from './Logo.jsx'
import NotificationBell from './NotificationBell.jsx'
import UserMenu from './UserMenu.jsx'
import UserSearch from './UserSearch.jsx'
import { onUserSearchFocusRequest, requestUserSearchFocus } from '../../utils/userSearchFocus.js'
import { MEDIA } from '../../hooks/useMediaQuery.js'

// Texto del atajo según el sistema: ⌘K en Mac, Ctrl K en los demás
const IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)
const SHORTCUT_LABEL = IS_MAC ? '⌘K' : 'Ctrl K'

// Barra superior (vidrio, sticky): al hacer scroll el contenido se ve desenfocado detrás.
// - Celular: logo, lupa (abre la búsqueda debajo), campana y avatar.
// - Tablet y escritorio: buscador en píldora con el atajo ⌘K / Ctrl K, campana y menú de usuario.
function Navbar() {
  // En celular la búsqueda no cabe en la barra: el icono abre un panel debajo
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false)
  const closeMobileSearch = useCallback(() => setMobileSearchOpen(false), [])
  // Cada vez que otra página pide enfocar la búsqueda (requestUserSearchFocus) este número sube y UserSearch se
  // enfoca. En celular, además, se abre el panel de búsqueda.
  const [focusRequest, setFocusRequest] = useState(0)

  useEffect(
    () =>
      onUserSearchFocusRequest(() => {
        if (!window.matchMedia(MEDIA.MD).matches) setMobileSearchOpen(true)
        setFocusRequest((count) => count + 1)
      }),
    [],
  )

  // ⌘K / Ctrl K desde cualquier página enfoca la búsqueda (la misma petición que usa el Feed)
  useEffect(() => {
    const handleKey = (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        requestUserSearchFocus()
      }
    }
    document.addEventListener('keydown', handleKey)
    return () => document.removeEventListener('keydown', handleKey)
  }, [])

  return (
    <header className="glass sticky top-0 z-20 h-16 border-b">
      <div className="flex h-full items-center gap-3 px-4 sm:px-6 lg:px-8">
        <div className="md:hidden">
          <Logo />
        </div>

        {/* Búsqueda de usuarios (tablet y escritorio) */}
        <UserSearch
          focusRequest={focusRequest}
          shortcut={SHORTCUT_LABEL}
          className="hidden w-full max-w-md md:block"
        />

        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          <button
            type="button"
            onClick={() => setMobileSearchOpen(true)}
            aria-label="Buscar usuarios"
            aria-expanded={mobileSearchOpen}
            className="rounded-full p-2 text-gray-600 transition-colors hover:bg-white/[0.06] hover:text-gray-900 md:hidden"
          >
            <Search className="size-5" aria-hidden="true" />
          </button>
          <NotificationBell />
          <span className="mx-1 hidden h-6 w-px bg-white/[0.08] md:block" aria-hidden="true" />
          <UserMenu />
        </div>
      </div>

      {/* Panel de búsqueda en celular: se cierra al elegir un resultado, con Esc o tocando fuera */}
      {mobileSearchOpen && (
        <div className="absolute inset-x-0 top-full border-b border-line-strong bg-elevated p-3 shadow-[var(--shadow-float)] md:hidden">
          <UserSearch autoFocus focusRequest={focusRequest} onDone={closeMobileSearch} />
        </div>
      )}
    </header>
  )
}

export default Navbar
