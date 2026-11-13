import { Link } from 'react-router-dom'
import { SearchX } from 'lucide-react'
import { usePageTitle } from '../hooks/usePageTitle.js'

// Se muestra dentro del layout cuando la ruta no existe (ver App.jsx, path="*").
function NotFound() {
  usePageTitle('Página no encontrada')

  return (
    <div className="flex flex-col items-center py-16 text-center">
      <SearchX className="size-12 text-gray-400" aria-hidden="true" />
      <h1 className="mt-4 text-2xl font-bold text-gray-900">Página no encontrada</h1>
      <p className="mt-2 text-gray-600">La dirección que buscas no existe o fue movida.</p>
      <Link
        to="/feed"
        className="mt-6 rounded-lg bg-primary px-4 py-2 font-semibold text-white hover:bg-primary-dark"
      >
        Volver al inicio
      </Link>
    </div>
  )
}

export default NotFound
