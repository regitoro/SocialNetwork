import { PackageOpen, RefreshCw } from 'lucide-react'
import { useDelayedFlag } from '../../hooks/useDelayedFlag.js'
import Button from '../ui/Button.jsx'
import EmptyState from '../ui/EmptyState.jsx'
import Pagination from '../ui/Pagination.jsx'
import ProductCard, { ProductCardSkeleton } from './ProductCard.jsx'

// 2 columnas en celular; desde sm, tantas columnas de ~13rem como quepan (llena el ancho en pantallas grandes)
const GRID_CLASS = 'grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] sm:gap-4'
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
      <div role="alert" className="flex flex-col items-center gap-3 rounded-[var(--radius-card)] border border-red-500/25 bg-surface p-6 text-center">
        <p className="text-sm text-red-700">No se pudieron cargar los productos. {error}</p>
        <Button variant="secondary" size="sm" icon={RefreshCw} onClick={onRetry}>
          Reintentar
        </Button>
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
      <EmptyState icon={PackageOpen} title={emptyText} action={emptyAction} />
    )
  }

  return (
    <div className="space-y-5">
      <p className="text-[13px] text-gray-500" aria-live="polite">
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
