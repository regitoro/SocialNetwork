import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Compass, Plus, RefreshCw, Search, UsersRound, X } from 'lucide-react'
import * as groupsApi from '../api/groups.js'
import { useAuth } from '../context/AuthContext.jsx'
import { useSocket } from '../context/SocketContext.jsx'
import { useCursorList } from '../hooks/useCursorList.js'
import { useDebounce } from '../hooks/useDebounce.js'
import { useDelayedFlag } from '../hooks/useDelayedFlag.js'
import { useInfiniteScroll } from '../hooks/useInfiniteScroll.js'
import { GROUP_EVENTS, GROUP_SCOPES, GROUP_TYPE_OPTIONS, groupPath } from '../constants/groups.js'
import PageHeader from '../components/PageHeader.jsx'
import Tabs from '../components/ui/Tabs.jsx'
import Button from '../components/ui/Button.jsx'
import EmptyState from '../components/ui/EmptyState.jsx'
import FilterChip from '../components/ui/FilterChip.jsx'
import { SEARCH_FIELD_CLASS, SEARCH_ICON_CLASS } from '../components/ui/fieldStyles.js'

// Cuadrícula: tantas columnas de ~18rem como quepan
const GRID_CLASS = 'grid gap-4 sm:grid-cols-[repeat(auto-fill,minmax(18rem,1fr))]'
import GroupCard, { GroupCardSkeleton } from '../components/groups/GroupCard.jsx'
import CreateGroupModal from '../components/groups/CreateGroupModal.jsx'

// Pestañas: la activa se guarda en la URL (?tab=descubrir) para poder enlazarla
const TABS = [
  { id: GROUP_SCOPES.MINE, label: 'Mis grupos', icon: UsersRound },
  { id: GROUP_SCOPES.DISCOVER, label: 'Descubrir', icon: Compass },
]
const TAB_PARAM = { [GROUP_SCOPES.DISCOVER]: 'descubrir' }

// Filtro de tipo: "Todos" (valor vacío) + Trabajo y Clase
const TYPE_FILTERS = [{ value: '', label: 'Todos' }, ...GROUP_TYPE_OPTIONS]

// Página /equipos: "Mis grupos" y "Descubrir" (también los privados, para pedir entrar), con buscador, filtro por
// tipo y scroll infinito. "Crear grupo" abre CreateGroupModal y, al crearlo, abre el grupo.
function Groups() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const scope = searchParams.get('tab') === TAB_PARAM[GROUP_SCOPES.DISCOVER] ? GROUP_SCOPES.DISCOVER : GROUP_SCOPES.MINE
  const [type, setType] = useState('')
  const [query, setQuery] = useState('')
  const [creating, setCreating] = useState(false)
  const q = useDebounce(query.trim(), 300)

  return (
    <>
      {/* "Crear grupo" en el violeta de Equipos */}
      <PageHeader
        title="Equipos"
        description="Grupos de trabajo y grupos de clase."
        actions={
          <Button variant="accent" icon={Plus} onClick={() => setCreating(true)}>
            Crear grupo
          </Button>
        }
        filters={
          <Tabs
            label="Secciones de equipos"
            tabs={TABS}
            active={scope}
            className=""
            onChange={(id) => setSearchParams(TAB_PARAM[id] ? { tab: TAB_PARAM[id] } : {}, { replace: true })}
          />
        }
      />

      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div role="group" aria-label="Filtrar por tipo" className="flex flex-wrap gap-1.5">
          {TYPE_FILTERS.map((filter) => (
            <FilterChip key={filter.value} active={type === filter.value} onClick={() => setType(filter.value)}>
              {filter.label}
            </FilterChip>
          ))}
        </div>

        <div className="relative sm:w-72">
          <Search className={SEARCH_ICON_CLASS} aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Buscar grupos"
            aria-label="Buscar grupos"
            maxLength={100}
            className={`${SEARCH_FIELD_CLASS} pr-9`}
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Borrar búsqueda"
              className="absolute top-1/2 right-2 -translate-y-1/2 rounded-full p-1 text-gray-400 hover:bg-white/[0.06] hover:text-gray-700"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* key: al cambiar de pestaña o de filtro la lista se monta de nuevo y empieza desde la primera página */}
      <GroupList key={`${scope}|${type}|${q}`} scope={scope} type={type} q={q} />

      <CreateGroupModal
        open={creating}
        onClose={() => setCreating(false)}
        onSaved={({ group }) => navigate(groupPath(group.id))}
      />
    </>
  )
}

function GroupList({ scope, type, q }) {
  const { user } = useAuth()
  const socket = useSocket()
  const mine = scope === GROUP_SCOPES.MINE
  const fetchPage = useCallback(({ cursor }) => groupsApi.getGroups({ scope, type, q, cursor }), [scope, type, q])
  const { items: groups, loading, error, hasMore, isEmpty, loadMore, setItems } = useCursorList(fetchPage, 'groups')
  const sentinelRef = useInfiniteScroll(loadMore, { enabled: hasMore && !loading && !error })
  const showSkeleton = useDelayedFlag(loading, 250)
  const filtered = Boolean(type || q)

  // "Mis grupos" en tiempo real: un mensaje nuevo de otro sube el contador de ese grupo; si dejas de ser
  // miembro (te expulsaron o se borró), el grupo sale de la lista
  useEffect(() => {
    if (!socket || !mine) return
    const handleMessage = ({ message, group_id: groupId }) => {
      if (message.sender_id === user.id) return
      setItems((prev) => prev.map((g) => (g.id === groupId ? { ...g, unread_count: (g.unread_count ?? 0) + 1 } : g)))
    }
    const handleRemoved = ({ group_id: groupId }) => setItems((prev) => prev.filter((g) => g.id !== groupId))
    socket.on(GROUP_EVENTS.MESSAGE_NEW, handleMessage)
    socket.on(GROUP_EVENTS.REMOVED, handleRemoved)
    return () => {
      socket.off(GROUP_EVENTS.MESSAGE_NEW, handleMessage)
      socket.off(GROUP_EVENTS.REMOVED, handleRemoved)
    }
  }, [socket, mine, user.id, setItems])

  // Después de unirse o cancelar una solicitud (Descubrir) se actualiza solo esa tarjeta
  const updateGroup = ({ group }) => setItems((prev) => prev.map((g) => (g.id === group.id ? group : g)))

  if (isEmpty) {
    const texts = filtered
      ? { title: 'No hay grupos que coincidan', text: 'Prueba con otra búsqueda u otro tipo.' }
      : mine
        ? { title: 'Aún no estás en ningún grupo', text: 'Crea uno o busca uno en la pestaña "Descubrir".' }
        : { title: 'No hay otros grupos', text: 'Cuando alguien cree un grupo aparecerá aquí.' }
    return <EmptyState icon={UsersRound} title={texts.title} text={texts.text} />
  }

  return (
    <div className="space-y-4">
      <div className={GRID_CLASS}>
        {groups.map((group) => (
          <div key={group.id} className="motion-safe:animate-fade-in">
            <GroupCard group={group} showUnread={mine} showJoin={!mine} onChange={updateGroup} />
          </div>
        ))}
        {showSkeleton && Array.from({ length: groups.length === 0 ? 6 : 3 }, (_, index) => <GroupCardSkeleton key={index} />)}
      </div>

      {error && (
        <div role="alert" className="flex flex-col items-center gap-3 rounded-[var(--radius-card)] border border-red-500/25 bg-surface p-6 text-center">
          <p className="text-sm text-red-700">No se pudieron cargar los grupos. {error}</p>
          <button
            type="button"
            onClick={loadMore}
            className="flex h-8 items-center gap-1.5 rounded-[var(--radius-control)] bg-white/[0.06] px-3 text-[13px] font-semibold text-gray-900 transition-colors hover:bg-white/[0.1]"
          >
            <RefreshCw className="size-4" aria-hidden="true" />
            Reintentar
          </button>
        </div>
      )}

      {!hasMore && groups.length > 0 && <p className="py-4 text-center text-sm text-gray-500">No hay más grupos</p>}

      {/* Centinela: cuando entra en pantalla se pide la siguiente página */}
      <div ref={sentinelRef} aria-hidden="true" />
    </div>
  )
}

export default Groups
