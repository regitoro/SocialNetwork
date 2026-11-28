import { GAME_STATUS, GAME_STATUS_LABELS, RESULT_PENDING_LABEL, getSport, getVenueType } from '../../constants/sports.js'
import { formatDateLabel } from '../../utils/calendarDates.js'

// Tarjeta de un partido: icono del deporte, título, "Equipo A vs Equipo B", fecha y hora (o el marcador grande si ya
// terminó), lugar (venue_label, lo arma el backend, con el icono de su tipo: cancha, auditorio, ubicación o externo) y
// estado ("Cancelado" con el título tachado; "Resultado pendiente" si ya pasó y nadie cargó el
// marcador: game.result_pending, lo calcula el backend).
// actions (opcional): botones de los responsables (Editar, Cargar resultado, Eliminar).
function GameCard({ game, actions }) {
  const sport = getSport(game.sport)
  const SportIcon = sport.icon
  const finished = game.status === GAME_STATUS.FINISHED
  const cancelled = game.status === GAME_STATUS.CANCELLED
  const VenueIcon = getVenueType(game.venue_type).icon

  return (
    <article className="flex flex-col gap-3 rounded-xl border border-gray-200 bg-surface p-4 shadow-sm">
      <header className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-link">
          <SportIcon className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium tracking-wide text-gray-500 uppercase">{sport.label}</p>
          <h3 className={`font-semibold break-words text-gray-900 ${cancelled ? 'text-gray-500 line-through' : ''}`}>{game.title}</h3>
        </div>
        {!finished && (
          <span
            className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
              cancelled
                ? 'bg-red-100 text-red-700 line-through'
                : game.result_pending
                  ? 'bg-amber-100 text-amber-800'
                  : 'bg-blue-100 text-blue-800'
            }`}
          >
            {game.result_pending ? RESULT_PENDING_LABEL : GAME_STATUS_LABELS[game.status]}
          </span>
        )}
      </header>

      {finished ? (
        // Marcador grande
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 rounded-lg bg-gray-50 px-3 py-3 text-center">
          <p className="truncate text-sm font-medium text-gray-700" title={game.home_team}>
            {game.home_team}
          </p>
          <p className="text-3xl font-bold text-gray-900 tabular-nums" aria-label={`Marcador ${game.home_score} a ${game.away_score}`}>
            {game.home_score} – {game.away_score}
          </p>
          <p className="truncate text-sm font-medium text-gray-700" title={game.away_team}>
            {game.away_team}
          </p>
        </div>
      ) : (
        <p className={`text-gray-800 ${cancelled ? 'line-through' : ''}`}>
          <span className="font-semibold">{game.home_team}</span> <span className="text-gray-400">vs</span>{' '}
          <span className="font-semibold">{game.away_team}</span>
        </p>
      )}

      <div className="space-y-1 text-sm text-gray-600">
        <p>
          {formatDateLabel(game.date)} · {game.end_time ? `${game.time}–${game.end_time}` : game.time}
          {finished && <span className="ml-2 font-medium text-green-700">Terminado</span>}
        </p>
        {game.venue_label && (
          <p className="flex items-center gap-1.5">
            <VenueIcon className="size-4 shrink-0 text-gray-400" aria-hidden="true" />
            <span className="truncate" title={game.venue_label}>
              {game.venue_label}
            </span>
          </p>
        )}
        {game.description && <p className="whitespace-pre-line text-gray-500">{game.description}</p>}
      </div>

      {actions && <footer className="-mx-1 flex flex-wrap gap-1 border-t border-gray-100 pt-2">{actions}</footer>}
    </article>
  )
}

export default GameCard
