import { Menu, Search } from 'lucide-react'
import Logo from './Logo.jsx'
import NotificationBell from './NotificationBell.jsx'
import UserMenu from './UserMenu.jsx'

// Barra superior. onMenuClick abre el Sidebar en móvil/tablet.
function Navbar({ onMenuClick }) {
  return (
    <header className="sticky top-0 z-30 h-16 border-b border-gray-200 bg-white">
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

        {/* Búsqueda: solo visual por ahora */}
        <form
          role="search"
          onSubmit={(event) => event.preventDefault()}
          className="mx-auto hidden w-full max-w-md md:block"
        >
          <label className="relative block">
            <span className="sr-only">Buscar</span>
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-gray-400"
              aria-hidden="true"
            />
            <input
              type="search"
              placeholder="Buscar personas, publicaciones..."
              className="w-full rounded-full border border-gray-200 bg-gray-50 py-2 pr-4 pl-9 text-sm outline-none focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/20"
            />
          </label>
        </form>

        <div className="ml-auto flex items-center gap-1 sm:gap-2 md:ml-0">
          {/* En celular la búsqueda se reduce a un icono (también visual) */}
          <button
            type="button"
            aria-label="Buscar"
            className="rounded-full p-2 text-gray-600 hover:bg-gray-100 md:hidden"
          >
            <Search className="size-5" aria-hidden="true" />
          </button>
          <NotificationBell />
          <UserMenu />
        </div>
      </div>
    </header>
  )
}

export default Navbar
