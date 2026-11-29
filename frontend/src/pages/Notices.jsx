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
import Button from '../components/ui/Button.jsx'
import EmptyState from '../components/ui/EmptyState.jsx'
import SegmentedControl from '../components/ui/SegmentedControl.jsx'
import { SEARCH_FIELD_CLASS, SEARCH_ICON_CLASS } from '../components/ui/fieldStyles.js'

// Filtro de prioridad (control segmentado): "Todas" (id vacío) + las tres prioridades
const FILTERS = [{ id: '', label: 'Todas' }, ...PRIORITY_OPTIONS.map((option) => ({ id: option.value, label: option.label }))]

// Cuadrícula: 1 columna en celular, 2 en tablet, 3 en escritorio y 4 en pantallas muy anchas.
// Sin filtros, la noticia más reciente va en grande (ocupa dos columnas).
const GRID_CLASS = 'grid gap-4 md:grid-cols-2 xl:grid-cols-3 3xl:grid-cols-4'

// Página /noticias: avisos oficiales en una cuadrícula, con filtro por prioridad, buscador y scroll infinito.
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
      <PageHeader
        title="Noticias"
        description="Avisos y noticias oficiales de la institución."
        actions={
          canCreateNotice(user) && (
            <Button icon={Plus} onClick={() => setCreating(true)}>
              Nueva noticia
            </Button>
          )
        }
        filters={
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <SegmentedControl options={FILTERS} value={priority} onChange={setPriority} label="Filtrar por prioridad" />
            <div className="relative sm:w-72">
              <Search className={SEARCH_ICON_CLASS} aria-hidden="true" />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Buscar noticias"
                aria-label="Buscar noticias"
                maxLength={100}
                className={`${SEARCH_FIELD_CLASS} pr-9`}
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Borrar búsqueda"
                  className="absolute top-1/2 right-2 -translate-y-1/2 rounded-full p-1 text-gray-500 hover:bg-white/[0.06] hover:text-gray-900"
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        }
      />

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
      <EmptyState
        icon={Newspaper}
        title={filtered ? 'No hay noticias que coincidan' : 'Todavía no hay noticias'}
        text={filtered ? 'Prueba con otra búsqueda u otra prioridad.' : 'Aquí aparecerán los avisos oficiales de la institución.'}
      />
    )
  }

  return (
    <div className="space-y-4">
      <div className={GRID_CLASS}>
        {notices.map((notice, index) => {
          const featured = index === 0 && !filtered
          return (
            <div key={notice.id} className={`motion-safe:animate-fade-in ${featured ? 'md:col-span-2' : ''}`}>
              <NoticeCard notice={notice} featured={featured} />
            </div>
          )
        })}
        {showSkeleton && Array.from({ length: notices.length === 0 ? 6 : 3 }, (_, index) => <NoticeCardSkeleton key={index} />)}
      </div>

      {error && (
        <div role="alert" className="flex flex-col items-center gap-3 rounded-[var(--radius-card)] border border-red-500/25 bg-surface p-6 text-center">
          <p className="text-sm text-red-700">No se pudieron cargar las noticias. {error}</p>
          <Button variant="secondary" size="sm" icon={RefreshCw} onClick={loadMore}>
            Reintentar
          </Button>
        </div>
      )}

      {!hasMore && notices.length > 0 && <p className="py-4 text-center text-sm text-gray-500">No hay más noticias</p>}

      {/* Centinela: cuando entra en pantalla se pide la siguiente página */}
      <div ref={sentinelRef} aria-hidden="true" />
    </div>
  )
}

export default Notices
