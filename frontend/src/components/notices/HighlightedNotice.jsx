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

// Aviso arriba del composer del Feed con la noticia de prioridad alta más reciente (GET /notices/highlighted).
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

  // .reveal (index.css): crece y aparece suave en lugar de empujar el Feed de golpe
  return (
    <div className="reveal">
      <div>
        <div className="pb-4">
    <aside
      aria-label="Aviso importante"
      className="flex items-start gap-3 rounded-xl border border-red-200 border-l-4 border-l-red-500 bg-red-50 p-4"
    >
      <Megaphone className="mt-0.5 size-5 shrink-0 text-red-600" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold tracking-wide text-red-700 uppercase">Aviso importante</p>
        <p className="mt-0.5 font-semibold break-words text-gray-900">{notice.title}</p>
        <Link to={noticePath(notice.id)} className="mt-1 inline-block text-sm font-semibold text-link hover:underline">
          Leer más
        </Link>
      </div>
      <button
        type="button"
        onClick={dismiss}
        aria-label="Ocultar aviso"
        className="shrink-0 rounded-full p-1.5 text-gray-500 hover:bg-red-100 hover:text-gray-900"
      >
        <X className="size-4" aria-hidden="true" />
      </button>
    </aside>
        </div>
      </div>
    </div>
  )
}

export default HighlightedNotice
