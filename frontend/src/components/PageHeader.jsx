import { usePageTitle } from '../hooks/usePageTitle.js'

// Encabezado de cada página (ver DESIGN.md → Encabezado de página). También cambia el título de la pestaña.
// - title: título grande. description (opcional): subtítulo en gris.
// - actions (opcional): la acción principal a la derecha (p. ej. <Button icon={Plus}>Nuevo grupo</Button>).
// - filters (opcional): fila de filtros debajo (p. ej. un SegmentedControl).
// <PageHeader title="Equipos" description="..." actions={...} filters={...} />
function PageHeader({ title, description, actions, filters, className = '' }) {
  usePageTitle(title)

  return (
    <header className={`mb-6 ${className}`}>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h1 className="text-[28px] leading-tight font-semibold tracking-title text-gray-950 sm:text-[32px]">{title}</h1>
          {description && <p className="mt-1 text-[15px] text-gray-500">{description}</p>}
        </div>
        {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
      </div>
      {filters && <div className="mt-5">{filters}</div>}
    </header>
  )
}

export default PageHeader
