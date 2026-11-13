import { usePageTitle } from '../hooks/usePageTitle.js'

// Encabezado de cada página. También cambia el título de la pestaña del navegador.
function PageHeader({ title, description }) {
  usePageTitle(title)

  return (
    <header className="mb-6">
      <h1 className="text-2xl font-bold text-gray-900">{title}</h1>
      {description && <p className="mt-1 text-gray-600">{description}</p>}
    </header>
  )
}

export default PageHeader
