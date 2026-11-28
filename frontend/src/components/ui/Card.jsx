// Card base (ver DESIGN.md → Superficies): superficie #111318, borde de 1px blanco al 7 % y radio de 16px.
// Sin sombra: las cards se separan por el color de la capa, no por sombras (las sombras son para lo que flota).
// as: etiqueta (section, article, aside...). padding: false para controlarlo desde adentro.
// <Card as="section" className="p-5">...</Card>
function Card({ as: Component = 'div', padding = true, className = '', children, ...props }) {
  return (
    <Component
      {...props}
      className={`rounded-[var(--radius-card)] border border-line bg-surface ${padding ? 'p-4 sm:p-5' : ''} ${className}`}
    >
      {children}
    </Component>
  )
}

// Encabezado de una card de widget: ícono en el color de la sección, título y una acción a la derecha.
// accent: sección del ícono (ver SECTION_ACCENTS en constants/navigation.js).
// <CardHeader icon={CalendarDays} accent="calendar" title="Próximos eventos" action={<Link ...>Ver todo</Link>} />
export function CardHeader({ icon: Icon, accent, title, action, titleId }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h2 id={titleId} className="flex min-w-0 items-center gap-2.5 text-[15px] font-semibold tracking-title text-gray-900">
        {Icon && (
          <span data-accent={accent} className="flex size-7 shrink-0 items-center justify-center rounded-lg accent-soft accent-solid">
            <Icon className="size-4" aria-hidden="true" />
          </span>
        )}
        <span className="truncate">{title}</span>
      </h2>
      {action}
    </div>
  )
}

export default Card
