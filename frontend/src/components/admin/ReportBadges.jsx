import { CATEGORY_OPTIONS, REPORT_STATUS, STATUS_OPTIONS, TARGET_OPTIONS, findOption } from '../../constants/reports.js'

// Etiquetas pequeñas de un reporte, compartidas por la tarjeta de la lista y el panel de detalle.

const CHIP = 'inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium'

// Categoría con su color (Spam, Acoso...)
export function CategoryBadge({ category }) {
  const option = findOption(CATEGORY_OPTIONS, category)
  return <span className={`${CHIP} ${option.color}`}>{option.label}</span>
}

// Tipo de contenido con su icono (Publicación, Comentario...)
export function TargetTypeLabel({ type }) {
  const option = findOption(TARGET_OPTIONS, type)
  const Icon = option.icon
  return (
    <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-gray-600">
      {Icon && <Icon className="size-3.5" aria-hidden="true" />}
      {option.label}
    </span>
  )
}

const STATUS_COLORS = {
  [REPORT_STATUS.PENDING]: 'bg-amber-100 text-amber-800',
  [REPORT_STATUS.REVIEWED]: 'bg-green-100 text-green-700',
  [REPORT_STATUS.DISMISSED]: 'bg-gray-100 text-gray-600',
}

// Estado en singular ("Revisado"), a partir de la opción del filtro ("Revisados")
export function ReportStatusBadge({ status }) {
  const label = findOption(STATUS_OPTIONS, status).label.replace(/s$/, '')
  return <span className={`${CHIP} ${STATUS_COLORS[status] ?? STATUS_COLORS[REPORT_STATUS.DISMISSED]}`}>{label}</span>
}

// "3 reportes": el mismo contenido fue reportado varias veces
export function SameTargetBadge({ count }) {
  if (count <= 1) return null
  return <span className={`${CHIP} bg-red-600 text-white`}>{count} reportes</span>
}

export function DeletedBadge() {
  return <span className={`${CHIP} bg-gray-300 text-gray-900`}>Contenido eliminado</span>
}
