import { Link } from 'react-router-dom'
import { TIME_ZONE } from '../../utils/calendarDates.js'
import { getPriorityOption, noticePath } from '../../constants/notices.js'
import { formatDateTime, timeAgo } from '../../utils/timeAgo.js'
import Avatar from '../ui/Avatar.jsx'
import NoticePriorityBadge from './NoticePriorityBadge.jsx'
import { displayName } from '../../utils/username.js'

// created_at (un instante, no una fecha DATEONLY) → { day: '28', month: 'Nov' } en la zona de la institución
function dateParts(timestamp) {
  const date = new Date(timestamp)
  const day = new Intl.DateTimeFormat('es-MX', { timeZone: TIME_ZONE, day: 'numeric' }).format(date)
  const month = new Intl.DateTimeFormat('es-MX', { timeZone: TIME_ZONE, month: 'short' }).format(date).replace('.', '')
  return { day, month: `${month.charAt(0).toUpperCase()}${month.slice(1)}` }
}

// Tarjeta de una noticia en la lista /noticias (ver DESIGN.md → Noticias): tarjeta de fecha en cian, prioridad,
// título, vista previa del contenido, autor y hace cuánto. Las de prioridad alta llevan una barra roja a la izquierda
// (sin fondo de color). Toda la tarjeta lleva a la noticia completa.
// featured: la más reciente, en grande (ocupa dos columnas de la cuadrícula: lo decide la lista).
function NoticeCard({ notice, featured = false }) {
  const { bar } = getPriorityOption(notice.priority)
  const { day, month } = dateParts(notice.created_at)

  return (
    <article
      data-accent="news"
      className="group relative flex h-full flex-col overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface p-5 transition-colors duration-200 hover:border-line-strong hover:bg-[#13161c]"
    >
      {bar && <span className={`absolute inset-y-0 left-0 w-[3px] ${bar}`} aria-hidden="true" />}

      <div className="flex items-start justify-between gap-3">
        <time
          dateTime={notice.created_at}
          title={formatDateTime(notice.created_at)}
          className="flex w-11 shrink-0 flex-col items-center overflow-hidden rounded-[10px] border accent-line accent-soft text-center"
        >
          <span className="w-full border-b accent-line py-px text-[10px] font-semibold accent-text">{month}</span>
          <span className="py-0.5 text-base leading-5 font-semibold tabular-nums text-gray-950">{day}</span>
        </time>
        <NoticePriorityBadge priority={notice.priority} />
      </div>

      <h2
        className={`mt-4 font-semibold tracking-title break-words text-gray-950 ${
          featured ? 'text-xl leading-snug sm:text-2xl' : 'text-[17px] leading-snug'
        }`}
      >
        {/* El enlace cubre toda la tarjeta (absolute inset-0) */}
        <Link
          to={noticePath(notice.id)}
          className="after:absolute after:inset-0 after:rounded-[var(--radius-card)] focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-primary"
        >
          {notice.title}
        </Link>
      </h2>

      <p
        className={`mt-2 text-sm leading-relaxed break-words whitespace-pre-line text-gray-500 ${
          featured ? 'line-clamp-5 max-w-[65ch] text-[15px]' : 'line-clamp-3'
        }`}
      >
        {notice.content}
      </p>

      <p className="mt-auto flex items-center gap-2 pt-4 text-xs text-gray-500">
        <Avatar name={notice.author.full_name || notice.author.username} src={notice.author.avatar_url} size="xs" />
        <span className="truncate font-medium text-gray-700">{displayName(notice.author)}</span>
        <span aria-hidden="true">·</span>
        <span className="shrink-0">{timeAgo(notice.created_at)}</span>
      </p>
    </article>
  )
}

// Tarjeta "fantasma" mientras cargan las noticias (misma forma que NoticeCard)
export function NoticeCardSkeleton() {
  return (
    <div aria-hidden="true" className="animate-pulse rounded-[var(--radius-card)] border border-line bg-surface p-5">
      <div className="flex justify-between gap-3">
        <div className="h-11 w-11 rounded-[10px] bg-gray-200" />
        <div className="h-4 w-12 rounded-full bg-gray-200" />
      </div>
      <div className="mt-4 h-4 w-2/3 rounded bg-gray-200" />
      <div className="mt-3 space-y-2">
        <div className="h-3 rounded bg-gray-200" />
        <div className="h-3 w-5/6 rounded bg-gray-200" />
      </div>
      <div className="mt-5 h-3 w-32 rounded bg-gray-200" />
    </div>
  )
}

export default NoticeCard
