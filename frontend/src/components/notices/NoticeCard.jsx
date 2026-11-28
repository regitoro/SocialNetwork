import { Link } from 'react-router-dom'
import { getPriorityOption, noticePath } from '../../constants/notices.js'
import { formatDateTime, timeAgo } from '../../utils/timeAgo.js'
import Avatar from '../ui/Avatar.jsx'
import NoticePriorityBadge from './NoticePriorityBadge.jsx'
import { displayName } from '../../utils/username.js'

// Tarjeta de una noticia en la lista /noticias: título, unas 3 líneas del contenido, prioridad, autor y fecha.
// Toda la tarjeta lleva a la noticia completa. Las de prioridad alta llevan borde y fondo rojizos.
function NoticeCard({ notice }) {
  const { card } = getPriorityOption(notice.priority)

  return (
    <article className={`relative rounded-xl border shadow-sm transition-shadow hover:shadow-md ${card}`}>
      <div className="p-4">
        <div className="flex items-start justify-between gap-3">
          <h2 className="min-w-0 font-semibold break-words text-gray-900">
            {/* El enlace cubre toda la tarjeta (absolute inset-0) */}
            <Link
              to={noticePath(notice.id)}
              className="after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-primary"
            >
              {notice.title}
            </Link>
          </h2>
          <NoticePriorityBadge priority={notice.priority} />
        </div>

        {/* line-clamp-3: vista previa de unas 3 líneas */}
        <p className="mt-1.5 line-clamp-3 text-sm break-words whitespace-pre-line text-gray-600">{notice.content}</p>

        <p className="mt-3 flex items-center gap-2 text-xs text-gray-500">
          <Avatar name={notice.author.full_name || notice.author.username} src={notice.author.avatar_url} size="xs" />
          <span className="truncate font-medium text-gray-700">{displayName(notice.author)}</span>
          <span aria-hidden="true">·</span>
          <time dateTime={notice.created_at} title={formatDateTime(notice.created_at)} className="shrink-0">
            {timeAgo(notice.created_at)}
          </time>
        </p>
      </div>
    </article>
  )
}

// Tarjeta "fantasma" mientras cargan las noticias (misma forma que NoticeCard)
export function NoticeCardSkeleton() {
  return (
    <div aria-hidden="true" className="animate-pulse rounded-xl border border-gray-200 bg-surface p-4 shadow-sm">
      <div className="flex justify-between gap-3">
        <div className="h-4 w-1/2 rounded bg-gray-200" />
        <div className="h-4 w-12 rounded-full bg-gray-200" />
      </div>
      <div className="mt-3 space-y-2">
        <div className="h-3 rounded bg-gray-200" />
        <div className="h-3 w-5/6 rounded bg-gray-200" />
      </div>
      <div className="mt-4 h-3 w-32 rounded bg-gray-200" />
    </div>
  )
}

export default NoticeCard
