import { PackageOpen, RefreshCw } from 'lucide-react'
import { useDelayedFlag } from '../../hooks/useDelayedFlag.js'
import Pagination from '../ui/Pagination.jsx'
import ProductCard, { ProductCardSkeleton } from './ProductCard.jsx'

const GRID_CLASS = 'grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-4'
const SKELETONS = 8

// Cuadrícula de productos con sus estados (la usan las pestañas de /marketplace).
// Recibe lo que da usePageQuery: data ({ products, total, page, total_pages } | null), loading, error, retry.
// - Primera carga: skeletons. Cambio de página o de filtros: se sigue viendo la anterior, más tenue.
//   Los dos solo aparecen si la carga tarda más de 250 ms (useDelayedFlag, como en el resto de la app): al cambiar
//   de pestaña el servidor suele responder antes y así la página no parpadea ni salta.
// - Vacío: emptyText (y emptyAction, opcional). Error: mensaje con "Reintentar".
// renderActions(product) (opcional): botones debajo de cada tarjeta. onPageChange(page): cambiar de página.
// onProductChange(id, cambios) (opcional): muestra el corazón "Me interesa" y actualiza solo esa tarjeta.
function ProductGrid({ data, loading, error, onRetry, onPageChange, renderActions, onProductChange, emptyText, emptyAction }) {
  const slow = useDelayedFlag(loading, 250)

  if (error) {
    return (
      <div role="alert" className="flex flex-col items-center gap-3 rounded-xl border border-red-200 bg-red-50 p-6 text-center">
        <p className="text-sm text-red-700">No se pudieron cargar los productos. {error}</p>
        <button
          type="button"
          onClick={onRetry}
          className="flex items-center gap-2 rounded-lg bg-surface px-4 py-2 text-sm font-semibold text-red-700 shadow-sm hover:bg-red-100"
        >
          <RefreshCw className="size-4" aria-hidden="true" />
          Reintentar
        </button>
      </div>
    )
  }

  if (!data) {
    // Mientras no pase el tiempo de espera, solo se reserva el espacio (sin skeletons que aparecen y desaparecen)
    if (!slow) return <div className="min-h-64" aria-busy="true" />
    return (
      <div className={GRID_CLASS} aria-busy="true" aria-label="Cargando productos">
        {Array.from({ length: SKELETONS }, (_, i) => (
          <ProductCardSkeleton key={i} />
        ))}
      </div>
    )
  }

  if (data.products.length === 0) {
    return (
      <div className="flex flex-col items-center rounded-xl border border-dashed border-gray-300 bg-surface px-6 py-12 text-center">
        <PackageOpen className="size-10 text-gray-400" aria-hidden="true" />
        <p className="mt-3 font-semibold text-gray-900">{emptyText}</p>
        {emptyAction && <div className="mt-4">{emptyAction}</div>}
      </div>
    )
  }

  return (
    <div className="space-y-5">
      <p className="text-sm text-gray-500" aria-live="polite">
        {data.total} {data.total === 1 ? 'producto' : 'productos'}
      </p>
      <div className={`${GRID_CLASS} transition-opacity ${slow ? 'opacity-60' : ''}`} aria-busy={loading}>
        {data.products.map((product) => (
          <ProductCard
            key={product.id}
            product={product}
            actions={renderActions?.(product)}
            onChange={onProductChange && ((changes) => onProductChange(product.id, changes))}
          />
        ))}
      </div>
      <Pagination page={data.page} totalPages={data.total_pages} onChange={onPageChange} disabled={loading} />
    </div>
  )
}

export default ProductGrid
