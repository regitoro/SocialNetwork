import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { CheckCircle2, Compass, Heart, Plus, RotateCcw, Search, SlidersHorizontal, Store } from 'lucide-react'
import * as marketplaceApi from '../api/marketplace.js'
import { getErrorMessage } from '../api/axios.js'
import { PRODUCT_SORTS, PRODUCTS_PAGE_SIZE, MAX_PRODUCT_TITLE, productPath } from '../constants/marketplace.js'
import { useDebounce } from '../hooks/useDebounce.js'
import { useMarketplaceCategories } from '../hooks/useMarketplaceCategories.js'
import { usePageQuery } from '../hooks/usePageQuery.js'
import PageHeader from '../components/PageHeader.jsx'
import Button from '../components/ui/Button.jsx'
import FeedbackToast from '../components/ui/FeedbackToast.jsx'
import FilterChip from '../components/ui/FilterChip.jsx'
import Tabs from '../components/ui/Tabs.jsx'
import { buttonClasses } from '../components/ui/buttonStyles.js'
import { SEARCH_FIELD_CLASS, SEARCH_ICON_CLASS } from '../components/ui/fieldStyles.js'
import ProductFilters from '../components/marketplace/ProductFilters.jsx'
import ProductFormModal from '../components/marketplace/ProductFormModal.jsx'
import ProductGrid from '../components/marketplace/ProductGrid.jsx'

const TAB_IDS = Object.freeze({ EXPLORE: 'explorar', SAVED: 'guardados', MINE: 'mias' })
const TABS = [
  { id: TAB_IDS.EXPLORE, label: 'Explorar', icon: Compass },
  { id: TAB_IDS.SAVED, label: 'Guardados', icon: Heart },
  { id: TAB_IDS.MINE, label: 'Mis publicaciones', icon: Store },
]

// Cambia UN producto de la página ya cargada (ej. el corazón) sin volver a pedirla.
// updateData: la de usePageQuery → onProductChange(id, cambios) para ProductGrid.
const patchProduct = (updateData) => (id, changes) =>
  updateData((data) => ({ ...data, products: data.products.map((p) => (p.id === id ? { ...p, ...changes } : p)) }))

// Nombres de los parámetros de la URL (en español, como el resto de las rutas)
const PARAMS = Object.freeze({
  TAB: 'tab',
  Q: 'q',
  CATEGORY: 'categoria',
  MIN: 'min',
  MAX: 'max',
  SORT: 'orden',
  SOLD: 'vendidos',
  PAGE: 'pagina',
})

// Filtros guardados en la URL → valores para la interfaz (así no se pierden al volver atrás)
function readFilters(searchParams) {
  const sort = searchParams.get(PARAMS.SORT)
  const page = Number(searchParams.get(PARAMS.PAGE))
  return {
    q: searchParams.get(PARAMS.Q) ?? '',
    categoryId: Number(searchParams.get(PARAMS.CATEGORY)) || null,
    minPrice: searchParams.get(PARAMS.MIN) ?? '',
    maxPrice: searchParams.get(PARAMS.MAX) ?? '',
    sort: Object.values(PRODUCT_SORTS).includes(sort) ? sort : PRODUCT_SORTS.RECENT,
    includeSold: searchParams.get(PARAMS.SOLD) === '1',
    page: Number.isInteger(page) && page > 1 ? page : 1,
  }
}

// Cambios de la interfaz → parámetros de la URL (los vacíos o por defecto se quitan para que quede limpia)
const TO_PARAM = {
  q: [PARAMS.Q, (v) => v],
  categoryId: [PARAMS.CATEGORY, (v) => (v ? String(v) : '')],
  minPrice: [PARAMS.MIN, (v) => v],
  maxPrice: [PARAMS.MAX, (v) => v],
  sort: [PARAMS.SORT, (v) => (v === PRODUCT_SORTS.RECENT ? '' : v)],
  includeSold: [PARAMS.SOLD, (v) => (v ? '1' : '')],
  page: [PARAMS.PAGE, (v) => (v > 1 ? String(v) : '')],
}

// Hook de la página: lee los filtros de la URL y los cambia. Cambiar un filtro regresa a la página 1.
// Los filtros se cambian con replace (no llenan el historial); cambiar de página sí agrega una entrada.
function useUrlFilters() {
  const [searchParams, setSearchParams] = useSearchParams()
  const filters = readFilters(searchParams)
  const update = useCallback(
    (changes) => {
      const isPageChange = Object.keys(changes).length === 1 && 'page' in changes
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          Object.entries(changes).forEach(([key, value]) => {
            const [name, toText] = TO_PARAM[key]
            const text = toText(value)
            if (text) next.set(name, text)
            else next.delete(name)
          })
          if (!isPageChange) next.delete(PARAMS.PAGE)
          return next
        },
        { replace: !isPageChange },
      )
    },
    [setSearchParams],
  )
  return { searchParams, setSearchParams, filters, update }
}

// Página /marketplace (?tab=guardados o ?tab=mias; los filtros y la página también van en la URL).
// - Explorar: cuadrícula con búsqueda, categorías, rango de precio, orden y "Mostrar vendidos". Corazón "Me interesa"
//   en las tarjetas que no son tuyas.
// - Guardados: los productos a los que les diste "Me interesa" (liked=me), incluidos los vendidos.
// - Mis publicaciones: tus productos, incluidos los vendidos, con "Marcar como vendido" / "Disponible de nuevo".
// "Vender algo" abre ProductFormModal; al publicar te lleva al detalle del producto.
function Marketplace() {
  const navigate = useNavigate()
  const url = useUrlFilters()
  const [creating, setCreating] = useState(false)
  const requestedTab = url.searchParams.get(PARAMS.TAB)
  const tab = Object.values(TAB_IDS).includes(requestedTab) ? requestedTab : TAB_IDS.EXPLORE

  return (
    <>
      {/* "Vender algo" en el ámbar del Marketplace (la acción propia de esta sección) */}
      <PageHeader
        title="Marketplace"
        description="Compra, vende o regala artículos con otros miembros de la institución."
        actions={
          <Button variant="accent" icon={Plus} onClick={() => setCreating(true)}>
            Vender algo
          </Button>
        }
        filters={
          <Tabs
            label="Secciones del Marketplace"
            tabs={TABS}
            active={tab}
            className=""
            onChange={(id) => url.setSearchParams(id === TAB_IDS.EXPLORE ? {} : { [PARAMS.TAB]: id })}
          />
        }
      />

      {tab === TAB_IDS.EXPLORE && <ExploreTab filters={url.filters} update={url.update} onCreate={() => setCreating(true)} />}
      {tab === TAB_IDS.SAVED && <SavedTab page={url.filters.page} update={url.update} />}
      {tab === TAB_IDS.MINE && <MyProductsTab page={url.filters.page} update={url.update} onCreate={() => setCreating(true)} />}

      <ProductFormModal open={creating} onClose={() => setCreating(false)} onSaved={(product) => navigate(productPath(product.id))} />
    </>
  )
}

function ExploreTab({ filters, update, onCreate }) {
  const { categories } = useMarketplaceCategories()
  const [showFilters, setShowFilters] = useState(false) // panel de filtros en celular
  const [resetKey, setResetKey] = useState(0) // sube al quitar los filtros: el panel vuelve a leer la URL
  const searchId = useId()

  // Búsqueda: se aplica 300 ms después de dejar de escribir
  const [search, setSearch] = useState(filters.q)
  const debouncedSearch = useDebounce(search.trim())
  const currentQ = filters.q
  useEffect(() => {
    if (debouncedSearch !== currentQ) update({ q: debouncedSearch })
  }, [debouncedSearch, currentQ, update])

  const { q, categoryId, minPrice, maxPrice, sort, includeSold, page } = filters
  const query = usePageQuery(marketplaceApi.getProducts, {
    q,
    categoryId,
    minPrice,
    maxPrice,
    sort,
    includeSold,
    page,
    limit: PRODUCTS_PAGE_SIZE,
  })

  // Cuántos filtros del panel están puestos (para el botón de celular)
  const activeCount = [minPrice !== '' || maxPrice !== '', sort !== PRODUCT_SORTS.RECENT, includeSold].filter(Boolean).length
  const hasFilters = Boolean(q || categoryId) || activeCount > 0

  const clearFilters = () => {
    setSearch('')
    setResetKey((key) => key + 1)
    update({ q: '', categoryId: null, minPrice: '', maxPrice: '', sort: PRODUCT_SORTS.RECENT, includeSold: false })
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[16rem_minmax(0,1fr)] lg:gap-6">
      <aside className={`${showFilters ? 'block' : 'hidden'} lg:sticky lg:top-24 lg:block lg:self-start`} aria-label="Filtros">
        {/* key: al quitar los filtros, el panel empieza de cero con los valores de la URL */}
        <ProductFilters key={resetKey} values={filters} onChange={update} />
      </aside>

      <div className="min-w-0 space-y-4">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <label htmlFor={searchId} className="sr-only">
              Buscar productos
            </label>
            <Search className={SEARCH_ICON_CLASS} aria-hidden="true" />
            <input
              id={searchId}
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              maxLength={MAX_PRODUCT_TITLE}
              placeholder="Buscar en el Marketplace"
              className={SEARCH_FIELD_CLASS}
            />
          </div>
          <button
            type="button"
            onClick={() => setShowFilters((open) => !open)}
            aria-expanded={showFilters}
            className={buttonClasses({ variant: 'secondary', className: 'lg:hidden' })}
          >
            <SlidersHorizontal className="size-4" aria-hidden="true" />
            Filtros
            {activeCount > 0 && (
              <span className="rounded-full bg-primary px-1.5 text-xs font-semibold text-white tabular-nums">{activeCount}</span>
            )}
          </button>
        </div>

        <div
          role="group"
          aria-label="Filtrar por categoría"
          className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 [scrollbar-width:thin] sm:flex-wrap sm:overflow-visible"
        >
          {[{ id: null, name: 'Todas' }, ...categories].map((category) => (
            <FilterChip
              key={category.id ?? 'all'}
              active={categoryId === category.id}
              onClick={() => update({ categoryId: category.id })}
            >
              {category.name}
            </FilterChip>
          ))}
        </div>

        <ProductGrid
          data={query.data}
          loading={query.loading}
          error={query.error}
          onRetry={query.retry}
          onPageChange={(next) => update({ page: next })}
          onProductChange={patchProduct(query.updateData)}
          emptyText={hasFilters ? 'No hay productos con estos filtros' : 'Todavía no hay productos a la venta'}
          emptyAction={
            hasFilters ? (
              <Button variant="secondary" size="sm" onClick={clearFilters}>
                Quitar los filtros
              </Button>
            ) : (
              <Button variant="accent" icon={Plus} onClick={onCreate}>
                Vender algo
              </Button>
            )
          }
        />
      </div>
    </div>
  )
}

// Los productos que guardaste con "Me interesa" (liked=me, incluidos los vendidos). Si le quitas el corazón a uno,
// se queda en la página hasta que la vuelvas a cargar (así puedes deshacerlo).
function SavedTab({ page, update }) {
  const query = usePageQuery(marketplaceApi.getProducts, { likedMe: true, page, limit: PRODUCTS_PAGE_SIZE })
  return (
    <ProductGrid
      data={query.data}
      loading={query.loading}
      error={query.error}
      onRetry={query.retry}
      onPageChange={(next) => update({ page: next })}
      onProductChange={patchProduct(query.updateData)}
      emptyText="Aún no guardas ningún producto. Toca el corazón de uno que te interese."
    />
  )
}

// Tus productos (seller=me, incluidos los vendidos) con la acción rápida de disponibilidad
function MyProductsTab({ page, update, onCreate }) {
  const query = usePageQuery(marketplaceApi.getProducts, { sellerMe: true, page, limit: PRODUCTS_PAGE_SIZE })
  const [busyId, setBusyId] = useState(null)
  const [toast, setToast] = useState(null)
  const closeToast = useCallback(() => setToast(null), [])
  const toastIdRef = useRef(0) // key de cada aviso (uno nuevo reinicia su temporizador)
  const notify = (tone, text) => setToast({ id: ++toastIdRef.current, tone, text })
  const { updateData } = query

  const toggleAvailable = async (product) => {
    setBusyId(product.id)
    try {
      const updated = await marketplaceApi.updateProduct(product.id, { is_available: !product.is_available })
      // Solo se cambia esa tarjeta (sin volver a pedir la página)
      updateData((data) => ({ ...data, products: data.products.map((p) => (p.id === updated.id ? updated : p)) }))
      notify('success', updated.is_available ? 'Disponible de nuevo' : 'Marcado como vendido')
    } catch (err) {
      notify('error', getErrorMessage(err))
    } finally {
      setBusyId(null)
    }
  }

  return (
    <>
      <ProductGrid
        data={query.data}
        loading={query.loading}
        error={query.error}
        onRetry={query.retry}
        onPageChange={(next) => update({ page: next })}
        emptyText="Aún no has publicado nada"
        emptyAction={
          <Button variant="accent" icon={Plus} onClick={onCreate}>
            Vender algo
          </Button>
        }
        renderActions={(product) => (
          <button
            type="button"
            onClick={() => toggleAvailable(product)}
            disabled={busyId === product.id}
            className={buttonClasses({ variant: 'ghost', size: 'sm', className: 'w-full' })}
          >
            {product.is_available ? (
              <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
            ) : (
              <RotateCcw className="size-4 shrink-0" aria-hidden="true" />
            )}
            {product.is_available ? 'Marcar como vendido' : 'Disponible de nuevo'}
          </button>
        )}
      />
      {toast && <FeedbackToast key={toast.id} tone={toast.tone} text={toast.text} onClose={closeToast} />}
    </>
  )
}

export default Marketplace
