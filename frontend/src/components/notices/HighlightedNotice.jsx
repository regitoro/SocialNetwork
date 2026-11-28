import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Megaphone, X } from 'lucide-react'
import * as noticesApi from '../../api/notices.js'
import { DISMISSED_NOTICES_KEY, noticePath } from '../../constants/notices.js'

const MAX_REMEMBERED = 50 // solo se guardan los últimos ids cerrados (la lista no crece para siempre)

// localStorage puede fallar (modo privado, almacenamiento bloqueado): por eso todo va en try/catch
// y, si falla, simplemente no se recuerda qué se cerró.
function readDismissed() {
  try {
    const ids = JSON.parse(localStorage.getItem(DISMISSED_NOTICES_KEY) ?? '[]')
    return Array.isArray(ids) ? ids : []
  } catch {
    return []
  }
}

function saveDismissed(id) {
  try {
    const ids = [...readDismissed().filter((known) => known !== id), id].slice(-MAX_REMEMBERED)
    localStorage.setItem(DISMISSED_NOTICES_KEY, JSON.stringify(ids))
  } catch {
    // sin almacenamiento: el aviso se oculta solo por ahora
  }
}

// Aviso del Feed con la noticia de prioridad alta más reciente (GET /notices/highlighted). Es un comunicado de la
// universidad: va en dorado UVAQ (borde izquierdo e ícono), sin fondo de color.
// La ✕ lo oculta y recuerda ese id para que esa noticia no vuelva a aparecer.
// Si no hay noticia destacada, la petición falla o ya la cerraste, no pinta nada.
function HighlightedNotice() {
  const [notice, setNotice] = useState(null)

  useEffect(() => {
    let cancelled = false
    noticesApi.getHighlighted().then(
      (found) => {
        if (!cancelled && found && !readDismissed().includes(found.id)) setNotice(found)
      },
      () => {}, // no es crítico: sin aviso
    )
    return () => {
      cancelled = true
    }
  }, [])

  if (!notice) return null

  const dismiss = () => {
    saveDismissed(notice.id)
    setNotice(null)
  }

  // .reveal (index.css): crece y aparece suave en lugar de empujar el contenido de golpe
  return (
    <div className="reveal">
      <div>
    <aside
      aria-label="Aviso importante"
      data-accent="gold"
      className="relative flex items-start gap-3 overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface p-4 pl-5"
    >
      <span className="absolute inset-y-0 left-0 w-[3px] accent-fill" aria-hidden="true" />
      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg accent-soft accent-solid">
        <Megaphone className="size-4" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-medium accent-text">Aviso importante de la universidad</p>
        <p className="mt-0.5 font-semibold tracking-title break-words text-gray-950">{notice.title}</p>
        <Link to={noticePath(notice.id)} className="mt-1.5 inline-block text-sm font-medium text-link hover:underline">
          Leer el aviso
        </Link>
      </div>
      <button
        type="button"
        onClick={dismiss}
        aria-label="Ocultar aviso"
        className="-mt-1 -mr-1 shrink-0 rounded-full p-1.5 text-gray-500 transition-colors hover:bg-white/[0.06] hover:text-gray-900"
      >
        <X className="size-4" aria-hidden="true" />
      </button>
    </aside>
      </div>
    </div>
  )
}

export default HighlightedNotice
