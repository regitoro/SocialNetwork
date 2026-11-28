import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Newspaper } from 'lucide-react'
import * as noticesApi from '../../api/notices.js'
import { NOTICES_PATH, NOTICE_PRIORITIES, noticePath } from '../../constants/notices.js'
import { timeAgo } from '../../utils/timeAgo.js'
import Card, { CardHeader } from '../ui/Card.jsx'

const SHOWN = 3

// Widget del Feed: las 3 noticias más recientes (GET /notices, sin filtros). Si falla o no hay, no se muestra
// (es un extra del Feed; las noticias completas están en /noticias).
function RecentNoticesWidget() {
  const [notices, setNotices] = useState([])

  useEffect(() => {
    let cancelled = false
    noticesApi.getNotices({ limit: SHOWN }).then(
      (data) => !cancelled && setNotices(data.notices),
      () => {},
    )
    return () => {
      cancelled = true
    }
  }, [])

  if (notices.length === 0) return null

  return (
    <Card as="section" aria-labelledby="recent-notices-title" className="motion-safe:animate-fade-in">
      <CardHeader
        icon={Newspaper}
        accent="news"
        title="Noticias"
        titleId="recent-notices-title"
        action={
          <Link to={NOTICES_PATH} className="shrink-0 text-[13px] font-medium text-link hover:underline">
            Ver todas
          </Link>
        }
      />
      <ul className="-mx-2 space-y-0.5">
        {notices.map((notice) => (
          <li key={notice.id}>
            <Link
              to={noticePath(notice.id)}
              className="flex items-start gap-3 rounded-[var(--radius-control)] px-2 py-2 transition-colors hover:bg-white/[0.04]"
            >
              {/* Punto: cian en las normales; rojo suave si es de prioridad alta */}
              <span
                data-accent={notice.priority === NOTICE_PRIORITIES.HIGH ? 'admin' : 'news'}
                className="mt-[7px] size-1.5 shrink-0 rounded-full accent-fill"
                aria-hidden="true"
              />
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 text-sm font-medium text-gray-900">{notice.title}</span>
                <span className="mt-0.5 block text-xs text-gray-500">
                  {notice.priority === NOTICE_PRIORITIES.HIGH && <span className="text-red-400">Prioridad alta, </span>}
                  <time dateTime={notice.created_at}>{timeAgo(notice.created_at)}</time>
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  )
}

export default RecentNoticesWidget
