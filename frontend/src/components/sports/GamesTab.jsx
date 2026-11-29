import { useCallback, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { CalendarClock, Loader2, Pencil, Plus, RefreshCw, Trash2, Trophy } from 'lucide-react'
import * as sportsApi from '../../api/sports.js'
import { useAuth } from '../../context/AuthContext.jsx'
import { GAME_PARAM, GAME_STATUS, GAME_WHEN, GAMES_PAGE_SIZE, SPORT_OPTIONS } from '../../constants/sports.js'
import { useCourts } from '../../hooks/useCourts.js'
import { usePageQuery } from '../../hooks/usePageQuery.js'
import { canManageSports } from '../../utils/permissions.js'
import { today } from '../../utils/calendarDates.js'
import ConfirmDialog from '../ui/ConfirmDialog.jsx'
import FeedbackToast from '../ui/FeedbackToast.jsx'
import Pagination from '../ui/Pagination.jsx'
import GameCard from './GameCard.jsx'
import GameDetailModal from './GameDetailModal.jsx'
import GameFormModal from './GameFormModal.jsx'
import GameResultModal from './GameResultModal.jsx'
import { ACCENT_BUTTON, SMALL_BUTTON, chipClass } from './styles.js'
import DelayedSkeleton from '../ui/DelayedSkeleton.jsx'

// "version" solo sirve para volver a pedir las listas después de un cambio (no se manda al backend).
// Es una función de este módulo (estable), como pide usePageQuery.
function fetchGames(params, options) {
  const { version, ...filters } = params
  void version
  return sportsApi.getGames(filters, options)
}

// El marcador solo se carga si el partido ya se jugó o es hoy (el backend responde 400 si no) y no está cancelado.
// Las fechas son texto 'YYYY-MM-DD': se comparan como texto.
const canLoadResult = (game) => game.status !== GAME_STATUS.CANCELLED && game.date <= today()

// Pestaña "Partidos": chips por deporte y dos secciones, "Próximos" y "Resultados", cada una con su paginación.
// Administrador y Administrativo: "Nuevo partido" y, en cada tarjeta, Editar, Cargar resultado y Eliminar.
// ?partido=:id (gamePath) abre el detalle de ese partido (GameDetailModal); al cerrarlo se quita de la URL.
function GamesTab() {
  const { user } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const detailId = Number(searchParams.get(GAME_PARAM)) || null
  const closeDetail = () =>
    setSearchParams(
      (params) => {
        params.delete(GAME_PARAM)
        return params
      },
      { replace: true },
    )
  const isManager = canManageSports(user)
  const [sport, setSport] = useState('')
  const [version, setVersion] = useState(0) // sube después de crear, editar o borrar: las dos listas se recargan
  const [editing, setEditing] = useState(null) // null = cerrado; { game } = editar; { game: null } = crear
  const [scoring, setScoring] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const [toast, setToast] = useState(null)
  const closeToast = useCallback(() => setToast(null), [])
  // Solo los responsables necesitan las canchas (selector del formulario), también las inactivas
  const { courts } = useCourts({ includeInactive: isManager })

  const changed = (text) => {
    setVersion((v) => v + 1)
    setToast({ id: Date.now(), text })
  }

  const actionsFor = (game) =>
    isManager && (
      <>
        <button type="button" onClick={() => setEditing({ game })} className={SMALL_BUTTON}>
          <Pencil className="size-4" aria-hidden="true" />
          Editar
        </button>
        {canLoadResult(game) && (
          <button
            type="button"
            onClick={() => setScoring(game)}
            className={`${SMALL_BUTTON} ${game.result_pending ? 'font-semibold text-amber-700 hover:bg-amber-50' : ''}`}
          >
            <Trophy className="size-4" aria-hidden="true" />
            {game.status === GAME_STATUS.FINISHED ? 'Corregir resultado' : 'Cargar resultado'}
          </button>
        )}
        <button type="button" onClick={() => setDeleting(game)} className={`${SMALL_BUTTON} text-red-600 hover:bg-red-500/10`}>
          <Trash2 className="size-4" aria-hidden="true" />
          Eliminar
        </button>
      </>
    )

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        {/* Chips por deporte (en celular se desplazan de lado) */}
        <div role="group" aria-label="Filtrar por deporte" className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
          <button type="button" aria-pressed={!sport} onClick={() => setSport('')} className={chipClass(!sport)}>
            Todos
          </button>
          {SPORT_OPTIONS.map(({ value, label, icon: Icon }) => (
            <button key={value} type="button" aria-pressed={sport === value} onClick={() => setSport(value)} className={chipClass(sport === value)}>
              <Icon className="size-4" aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>
        {isManager && (
          <button type="button" onClick={() => setEditing({ game: null })} className={`${ACCENT_BUTTON} shrink-0`}>
            <Plus className="size-4" aria-hidden="true" />
            Nuevo partido
          </button>
        )}
      </div>

      {/* Sin key: al cambiar de deporte las secciones NO se vuelven a montar, así se quedan los resultados anteriores
          (atenuados) mientras llegan los nuevos, en lugar de vaciarse y saltar de alto */}
      <GamesSection title="Próximos" when={GAME_WHEN.UPCOMING} sport={sport} version={version} actionsFor={actionsFor} emptyText="No hay partidos próximos." />
      <GamesSection title="Resultados" when={GAME_WHEN.RESULTS} sport={sport} version={version} actionsFor={actionsFor} emptyText="Todavía no hay resultados." />

      <GameFormModal
        open={Boolean(editing)}
        game={editing?.game}
        courts={courts}
        onClose={() => setEditing(null)}
        onSaved={() => changed(editing?.game ? 'Partido actualizado' : 'Partido creado')}
      />
      <GameDetailModal gameId={detailId} onClose={closeDetail} />
      <GameResultModal open={Boolean(scoring)} game={scoring} onClose={() => setScoring(null)} onSaved={() => changed('Resultado guardado')} />
      <ConfirmDialog
        open={Boolean(deleting)}
        title="¿Eliminar este partido?"
        message={deleting ? `"${deleting.title}" se eliminará para todos. Esta acción no se puede deshacer.` : ''}
        onConfirm={async () => {
          await sportsApi.deleteGame(deleting.id)
          changed('Partido eliminado')
        }}
        onClose={() => setDeleting(null)}
      />
      {toast && <FeedbackToast key={toast.id} text={toast.text} onClose={closeToast} />}
    </div>
  )
}

// Cuadrícula de partidos: tantas columnas de ~22rem como quepan
const GAMES_GRID = 'grid gap-4 sm:grid-cols-[repeat(auto-fill,minmax(22rem,1fr))]'

// Una sección paginada ("Próximos" o "Resultados").
// - La página vuelve a 1 al cambiar de deporte (se guarda junto con el deporte para el que se eligió).
// - usePageQuery cancela la petición anterior (AbortController) y, mientras llega la nueva, sigue dando los datos
//   anteriores: se muestran atenuados en lugar de vaciar la lista.
// - Los skeletons solo salen en la primera carga, y el estado vacío solo cuando la carga terminó y de verdad no hay
//   partidos. min-h reserva el alto para que el contenido no salte.
function GamesSection({ title, when, sport, version, actionsFor, emptyText }) {
  const [pageState, setPageState] = useState({ sport, page: 1 })
  const page = pageState.sport === sport ? pageState.page : 1
  const setPage = (next) => setPageState({ sport, page: next })
  const { data, loading, error, retry } = usePageQuery(fetchGames, { when, sport, page, limit: GAMES_PAGE_SIZE, version })
  const games = data?.games ?? []

  return (
    <section aria-labelledby={`games-${when}`}>
      <h2 id={`games-${when}`} className="mb-3 flex items-center gap-2 text-lg font-semibold tracking-title text-gray-950">
        <CalendarClock className="size-5 accent-solid" aria-hidden="true" />
        {title}
        {data && <span className={`text-sm font-normal text-gray-500 ${loading ? 'opacity-50' : ''}`}>({data.total})</span>}
        <Loader2 className={`size-4 animate-spin text-gray-400 ${loading && data ? '' : 'invisible'}`} aria-hidden="true" />
      </h2>

      <div className="min-h-40" aria-busy={loading}>
        {error ? (
          <div role="alert" className="flex items-center justify-between gap-3 rounded-[var(--radius-card)] border border-red-500/25 bg-surface p-4 text-sm text-red-700">
            <span>No se pudieron cargar los partidos. {error}</span>
            <button type="button" onClick={retry} className="flex shrink-0 items-center gap-1.5 font-semibold hover:underline">
              <RefreshCw className="size-4" aria-hidden="true" />
              Reintentar
            </button>
          </div>
        ) : !data || (loading && games.length === 0) ? (
          // Primera carga, o la anterior estaba vacía: skeletons del alto de una tarjeta
          // DelayedSkeleton: si los partidos llegan rápido, no parpadean
          <DelayedSkeleton className={GAMES_GRID}>
            {[0, 1].map((i) => (
              <div key={i} className="h-40 animate-pulse rounded-[var(--radius-card)] bg-gray-200" />
            ))}
          </DelayedSkeleton>
        ) : games.length === 0 ? (
          <p className="flex min-h-40 motion-safe:animate-fade-in items-center justify-center rounded-[var(--radius-card)] border border-dashed border-line-strong bg-surface/60 px-4 text-center text-sm text-gray-500">
            {emptyText}
          </p>
        ) : (
          <div className={`${GAMES_GRID} transition-opacity motion-safe:animate-fade-in ${loading ? 'pointer-events-none opacity-50 delay-150' : ''}`}>
            {games.map((game) => (
              <GameCard key={game.id} game={game} actions={actionsFor(game)} />
            ))}
          </div>
        )}
      </div>

      {data && (
        <div className="mt-3">
          <Pagination page={page} totalPages={data.total_pages} onChange={setPage} disabled={loading} />
        </div>
      )}
    </section>
  )
}

export default GamesTab
