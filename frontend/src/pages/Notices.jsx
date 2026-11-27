import { useCallback, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Newspaper, Plus, RefreshCw, Search, X } from 'lucide-react'
import * as noticesApi from '../api/notices.js'
import { useAuth } from '../context/AuthContext.jsx'
import { useCursorList } from '../hooks/useCursorList.js'
import { useDebounce } from '../hooks/useDebounce.js'
import { useDelayedFlag } from '../hooks/useDelayedFlag.js'
import { useInfiniteScroll } from '../hooks/useInfiniteScroll.js'
import { PRIORITY_OPTIONS, noticePath } from '../constants/notices.js'
import { canCreateNotice } from '../utils/permissions.js'
import PageHeader from '../components/PageHeader.jsx'
import NoticeCard, { NoticeCardSkeleton } from '../components/notices/NoticeCard.jsx'
import NoticeFormModal from '../components/notices/NoticeFormModal.jsx'

// Filtro de prioridad: "Todas" (valor vacío) + las tres prioridades
const FILTERS = [{ value: '', label: 'Todas' }, ...PRIORITY_OPTIONS]

// Página /noticias: lista de avisos oficiales con filtro por prioridad, buscador y scroll infinito.
// "Nueva noticia" solo para Administrador y Administrativo (el backend también lo valida).
function Notices() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [priority, setPriority] = useState('')
  const [query, setQuery] = useState('')
  const [creating, setCreating] = useState(false)
  const q = useDebounce(query.trim(), 300)

  return (
    <>
      {/* PageHeader ya trae su margen inferior; el botón lleva el mismo para cuando baja de línea en celular */}
      <div className="flex flex-wrap items-start justify-between gap-x-3">
        <PageHeader title="Noticias" description="Avisos y noticias oficiales de la institución." />
        {canCreateNotice(user) && (
          <button
            type="button"
            onClick={() => setCreating(true)}
            className="mb-6 flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-dark"
          >
            <Plus className="size-4" aria-hidden="true" />
            Nueva noticia
          </button>
        )}
      </div>

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div role="group" aria-label="Filtrar por prioridad" className="flex flex-wrap gap-1.5">
          {FILTERS.map((filter) => (
            <button
              key={filter.value}
              type="button"
              onClick={() => setPriority(filter.value)}
              aria-pressed={priority === filter.value}
              className={`rounded-full px-3 py-1.5 text-sm font-medium ${
                priority === filter.value ? 'bg-primary text-white' : 'bg-surface text-gray-700 ring-1 ring-gray-300 hover:bg-gray-50'
              }`}
            >
              {filter.label}
            </button>
          ))}
        </div>

        <div className="relative sm:w-64">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-gray-400" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Buscar noticias"
            aria-label="Buscar noticias"
            maxLength={100}
            className="w-full rounded-lg border border-gray-300 bg-surface py-2 pr-9 pl-9 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 [&::-webkit-search-cancel-button]:hidden"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Borrar búsqueda"
              className="absolute top-1/2 right-2 -translate-y-1/2 rounded-full p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* key: al cambiar un filtro la lista se monta de nuevo y empieza desde la primera página */}
      <NoticeList key={`${priority}|${q}`} priority={priority} q={q} />

      {/* Al publicar se abre la noticia nueva */}
      <NoticeFormModal
        open={creating}
        onClose={() => setCreating(false)}
        onSaved={(notice) => navigate(noticePath(notice.id))}
      />
    </>
  )
}

function NoticeList({ priority, q }) {
  const fetchPage = useCallback(({ cursor }) => noticesApi.getNotices({ cursor, priority, q }), [priority, q])
  const { items: notices, loading, error, hasMore, isEmpty, loadMore } = useCursorList(fetchPage, 'notices')
  const sentinelRef = useInfiniteScroll(loadMore, { enabled: hasMore && !loading && !error })
  const showSkeleton = useDelayedFlag(loading, 250)
  const filtered = Boolean(priority || q)

  if (isEmpty) {
    return (
      <div className="flex flex-col items-center rounded-xl border border-dashed border-gray-300 bg-surface px-6 py-12 text-center">
        <Newspaper className="size-10 text-gray-400" aria-hidden="true" />
        <p className="mt-3 font-semibold text-gray-900">
          {filtered ? 'No hay noticias que coincidan' : 'Todavía no hay noticias'}
        </p>
        <p className="mt-1 text-sm text-gray-500">
          {filtered ? 'Prueba con otra búsqueda u otra prioridad.' : 'Aquí aparecerán los avisos oficiales de la institución.'}
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {notices.map((notice) => (
        <NoticeCard key={notice.id} notice={notice} />
      ))}
      {showSkeleton && Array.from({ length: notices.length === 0 ? 3 : 1 }, (_, index) => <NoticeCardSkeleton key={index} />)}

      {error && (
        <div role="alert" className="flex flex-col items-center gap-3 rounded-xl border border-red-200 bg-red-50 p-6 text-center">
          <p className="text-sm text-red-700">No se pudieron cargar las noticias. {error}</p>
          <button
            type="button"
            onClick={loadMore}
            className="flex items-center gap-2 rounded-lg bg-surface px-4 py-2 text-sm font-semibold text-red-700 shadow-sm hover:bg-red-100"
          >
            <RefreshCw className="size-4" aria-hidden="true" />
            Reintentar
          </button>
        </div>
      )}

      {!hasMore && notices.length > 0 && <p className="py-4 text-center text-sm text-gray-400">No hay más noticias</p>}

      {/* Centinela: cuando entra en pantalla se pide la siguiente página */}
      <div ref={sentinelRef} aria-hidden="true" />
    </div>
  )
}

export default Notices
