import { GAME_STATUS, GAME_STATUS_LABELS, RESULT_PENDING_LABEL, getSport, getVenueType, teamColor } from '../../constants/sports.js'
import { formatDateLabel } from '../../utils/calendarDates.js'

// Un equipo con su color (teamColor): inicial en un cuadro tenue de su color y el nombre.
// align: 'start' (izquierda) | 'end' (derecha, para el visitante en el marcador).
function Team({ name, align = 'start', muted = false }) {
  return (
    <span
      style={{ '--accent': teamColor(name) }}
      className={`flex min-w-0 items-center gap-2 ${align === 'end' ? 'flex-row-reverse text-right' : ''}`}
    >
      <span
        aria-hidden="true"
        className="flex size-7 shrink-0 items-center justify-center rounded-lg border text-xs font-semibold accent-soft accent-line accent-text"
      >
        {name.trim().charAt(0).toUpperCase()}
      </span>
      <span className={`truncate font-semibold ${muted ? 'text-gray-500' : 'text-gray-900'}`} title={name}>
        {name}
      </span>
    </span>
  )
}

// Estado del partido como insignia tenue (los terminados no la llevan: muestran el marcador)
function StatusBadge({ game }) {
  const cancelled = game.status === GAME_STATUS.CANCELLED
  const className = cancelled
    ? 'border-red-500/30 bg-red-500/10 text-red-700'
    : game.result_pending
      ? 'border-amber-500/30 bg-amber-500/10 text-amber-700'
      : 'border-sky-500/30 bg-sky-500/10 text-sky-700'
  return (
    <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] leading-4 font-semibold ${className}`}>
      {game.result_pending ? RESULT_PENDING_LABEL : GAME_STATUS_LABELS[game.status]}
    </span>
  )
}

// Tarjeta de un partido (ver DESIGN.md → Deportes): icono del deporte en el naranja de la sección, título, los dos
// equipos con su color (o el marcador grande si ya terminó), fecha y hora, lugar (venue_label, lo arma el backend,
// con el icono de su tipo) y estado ("Cancelado" con el título tachado; "Resultado pendiente" si ya pasó y nadie cargó
// el marcador: game.result_pending, lo calcula el backend).
// actions (opcional): botones de los responsables (Editar, Cargar resultado, Eliminar).
function GameCard({ game, actions }) {
  const sport = getSport(game.sport)
  const SportIcon = sport.icon
  const finished = game.status === GAME_STATUS.FINISHED
  const cancelled = game.status === GAME_STATUS.CANCELLED
  const VenueIcon = getVenueType(game.venue_type).icon

  return (
    <article className="flex h-full flex-col gap-4 rounded-[var(--radius-card)] border border-line bg-surface p-5">
      <header className="flex items-start gap-3">
        <span data-accent="sports" className="flex size-10 shrink-0 items-center justify-center rounded-[11px] border accent-soft accent-line accent-solid">
          <SportIcon className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-gray-500">{sport.label}</p>
          <h3 className={`font-semibold tracking-title break-words text-gray-950 ${cancelled ? 'text-gray-500 line-through' : ''}`}>{game.title}</h3>
        </div>
        {!finished && <StatusBadge game={game} />}
      </header>

      {finished ? (
        // Marcador grande, con cada equipo de su color
        <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 rounded-[12px] border border-line bg-white/[0.02] px-3 py-3">
          <Team name={game.home_team} />
          <p className="text-[28px] leading-none font-semibold tracking-title text-gray-950 tabular-nums" aria-label={`Marcador ${game.home_score} a ${game.away_score}`}>
            {game.home_score}
            <span className="mx-1.5 text-gray-500">–</span>
            {game.away_score}
          </p>
          <Team name={game.away_team} align="end" />
        </div>
      ) : (
        <div className={`grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 ${cancelled ? 'opacity-60' : ''}`}>
          <Team name={game.home_team} muted={cancelled} />
          <span className="text-xs font-medium text-gray-500">vs</span>
          <Team name={game.away_team} align="end" muted={cancelled} />
        </div>
      )}

      <div className="space-y-1 text-sm text-gray-600">
        <p>
          <span className="first-letter:uppercase inline-block">{formatDateLabel(game.date)}</span> ·{' '}
          <span className="tabular-nums">{game.end_time ? `${game.time}–${game.end_time}` : game.time}</span>
          {finished && <span className="ml-2 font-medium text-green-700">Terminado</span>}
        </p>
        {game.venue_label && (
          <p className="flex items-center gap-1.5">
            <VenueIcon className="size-4 shrink-0 text-gray-500" aria-hidden="true" />
            <span className="truncate" title={game.venue_label}>
              {game.venue_label}
            </span>
          </p>
        )}
        {game.description && <p className="line-clamp-2 whitespace-pre-line text-gray-500">{game.description}</p>}
      </div>

      {actions && <footer className="-mx-1 mt-auto flex flex-wrap gap-1 border-t border-line pt-2">{actions}</footer>}
    </article>
  )
}

export default GameCard
