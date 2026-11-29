import { ChevronLeft, ChevronRight } from 'lucide-react'

const GAP = 'gap' // marca de "..." entre números

// Números a mostrar: siempre la primera, la última y las vecinas de la actual; el resto se resume con "...".
// Ej. página 6 de 12 → [1, '...', 5, 6, 7, '...', 12]
function getPageItems(page, totalPages) {
  const pages = new Set([1, totalPages, page - 1, page, page + 1])
  const sorted = [...pages].filter((p) => p >= 1 && p <= totalPages).sort((a, b) => a - b)
  const items = []
  sorted.forEach((p, index) => {
    const previous = sorted[index - 1]
    if (previous && p - previous === 2) items.push(previous + 1) // un solo hueco: mejor el número que "..."
    else if (previous && p - previous > 2) items.push(GAP)
    items.push(p)
  })
  return items
}

// Paginación reutilizable con números de página y "Anterior / Siguiente".
// Las páginas empiezan en 1. Si solo hay una página no se muestra.
// disabled: mientras carga una página, para no pedir varias a la vez.
// <Pagination page={page} totalPages={totalPages} onChange={setPage} />
function Pagination({ page, totalPages, onChange, disabled = false }) {
  if (totalPages <= 1) return null

  const buttonClass =
    'flex h-9 min-w-9 items-center justify-center rounded-lg px-2 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50'

  return (
    <nav aria-label="Paginación" className="flex flex-wrap items-center justify-center gap-1">
      <button
        type="button"
        onClick={() => onChange(page - 1)}
        disabled={disabled || page <= 1}
        className={`${buttonClass} gap-1 text-gray-700 hover:bg-white/[0.06]`}
      >
        <ChevronLeft className="size-4" aria-hidden="true" />
        Anterior
      </button>

      {getPageItems(page, totalPages).map((item, index) =>
        item === GAP ? (
          <span key={`gap-${index}`} className="px-1 text-sm text-gray-400" aria-hidden="true">
            …
          </span>
        ) : (
          <button
            key={item}
            type="button"
            onClick={() => onChange(item)}
            disabled={disabled}
            aria-current={item === page ? 'page' : undefined}
            aria-label={`Página ${item}`}
            className={`${buttonClass} ${
              item === page ? 'bg-primary text-white' : 'text-gray-700 hover:bg-white/[0.06]'
            }`}
          >
            {item}
          </button>
        ),
      )}

      <button
        type="button"
        onClick={() => onChange(page + 1)}
        disabled={disabled || page >= totalPages}
        className={`${buttonClass} gap-1 text-gray-700 hover:bg-white/[0.06]`}
      >
        Siguiente
        <ChevronRight className="size-4" aria-hidden="true" />
      </button>
    </nav>
  )
}

export default Pagination
