import { useEffect, useId, useState } from 'react'
import { Info, Loader2, Mail, RefreshCw, Search, X } from 'lucide-react'
import * as adminApi from '../../api/admin.js'
import { getErrorMessage } from '../../api/axios.js'
import { useDebounce } from '../../hooks/useDebounce.js'
import { usePageQuery } from '../../hooks/usePageQuery.js'
import { EMAILS_PAGE_SIZE } from '../../constants/admin.js'
import Modal from '../ui/Modal.jsx'
import Pagination from '../ui/Pagination.jsx'

const dateTimeFormat = new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'short' })
const formatDateTime = (date) => dateTimeFormat.format(new Date(date))

// Pestaña "Correos simulados" del panel. La plataforma NO envía correos reales: aquí se ven los que se habrían
// enviado (recuperar contraseña, cuenta aprobada, contraseña temporal). Lista con buscador (destinatario o asunto)
// y paginación; al abrir uno se ve completo con sus enlaces.
function EmailsTab() {
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [openId, setOpenId] = useState(null)
  const q = useDebounce(query.trim(), 300)

  // Si cambia la búsqueda se vuelve a la página 1 (ajuste durante el render, patrón de React)
  const [lastQ, setLastQ] = useState(q)
  if (lastQ !== q) {
    setLastQ(q)
    setPage(1)
  }

  const { data, loading, error, retry } = usePageQuery(adminApi.getEmails, { q, page, limit: EMAILS_PAGE_SIZE })
  const emails = data?.emails ?? []

  return (
    <div className="space-y-4">
      <p className="flex items-start gap-2 rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900">
        <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        Esta plataforma no envía correos reales. Aquí se muestran los correos que se habrían enviado.
      </p>

      <div className="flex gap-2">
        <label className="relative flex-1">
          <span className="sr-only">Buscar por destinatario o asunto</span>
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-gray-400" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Buscar por destinatario o asunto"
            maxLength={100}
            className="w-full rounded-lg border border-line-strong bg-surface py-2 pr-3 pl-9 text-sm text-gray-800 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
          />
        </label>
        <button
          type="button"
          onClick={retry}
          aria-label="Actualizar"
          title="Actualizar"
          className="rounded-lg border border-line-strong bg-surface px-3 text-gray-600 hover:bg-white/[0.04]"
        >
          <RefreshCw className={`size-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
        </button>
      </div>

      {data && (
        <p className="text-sm text-gray-600" aria-live="polite">
          {data.total === 1 ? '1 correo' : `${data.total} correos`}
        </p>
      )}

      {error && (
        <p role="alert" className="rounded-lg border border-red-500/25 bg-red-500/10 p-4 text-sm text-red-700">
          No se pudieron cargar los correos. {error}{' '}
          <button type="button" onClick={retry} className="font-semibold underline">
            Reintentar
          </button>
        </p>
      )}

      {!data && !error && (
        <p className="flex items-center gap-2 py-6 text-sm text-gray-500">
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          Cargando correos...
        </p>
      )}

      {data && !error && emails.length === 0 && (
        <div className="flex flex-col items-center rounded-[var(--radius-card)] border border-dashed border-line-strong bg-surface/60 px-6 py-14 text-center">
          <Mail className="size-10 accent-solid" aria-hidden="true" />
          <p className="mt-3 font-semibold text-gray-900">{q ? 'No hay correos con esa búsqueda' : 'Aún no hay correos'}</p>
        </div>
      )}

      {emails.length > 0 && (
        <ul
          className={`divide-y divide-gray-100 overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface  transition-opacity ${loading ? 'opacity-60' : ''}`}
        >
          {emails.map((email) => (
            <li key={email.id}>
              <button
                type="button"
                onClick={() => setOpenId(email.id)}
                className="flex w-full flex-col gap-0.5 px-4 py-3 text-left hover:bg-white/[0.04] sm:flex-row sm:items-center sm:gap-4"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-gray-900">{email.subject}</span>
                  <span className="block truncate text-sm text-gray-600">Para: {email.to_email}</span>
                </span>
                <time dateTime={email.created_at} className="shrink-0 text-xs text-gray-500">
                  {formatDateTime(email.created_at)}
                </time>
              </button>
            </li>
          ))}
        </ul>
      )}

      {data && !error && <Pagination page={data.page} totalPages={data.total_pages} onChange={setPage} disabled={loading} />}

      <EmailModal emailId={openId} onClose={() => setOpenId(null)} />
    </div>
  )
}

// Un correo completo. El HTML va en un <iframe sandbox> (sin scripts): así su estilo no se mezcla con la página;
// <base target="_blank"> hace que sus enlaces se abran en otra pestaña.
function EmailModal({ emailId, onClose }) {
  const titleId = useId()
  // { id, email, error }: de qué correo es lo cargado (así no se muestra el anterior mientras llega el nuevo)
  const [loaded, setLoaded] = useState({ id: null, email: null, error: '' })

  useEffect(() => {
    if (!emailId) return
    let cancelled = false
    adminApi.getEmail(emailId).then(
      (email) => !cancelled && setLoaded({ id: emailId, email, error: '' }),
      (err) => !cancelled && setLoaded({ id: emailId, email: null, error: getErrorMessage(err) }),
    )
    return () => {
      cancelled = true
    }
  }, [emailId])

  const current = loaded.id === emailId ? loaded : null
  const email = current?.email

  return (
    <Modal open={emailId !== null} onClose={onClose} labelledBy={titleId}>
      <header className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
        <div className="min-w-0">
          <h2 id={titleId} className="text-lg font-semibold text-gray-900">
            {email?.subject ?? 'Correo simulado'}
          </h2>
          {email && (
            <p className="mt-0.5 text-sm text-gray-600">
              Para: <span className="font-medium">{email.to_email}</span> · {formatDateTime(email.created_at)}
            </p>
          )}
        </div>
        <button type="button" onClick={onClose} aria-label="Cerrar" className="rounded-full p-1.5 text-gray-500 hover:bg-white/[0.06]">
          <X className="size-5" aria-hidden="true" />
        </button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto p-5">
        {!current && (
          <p className="flex items-center gap-2 text-sm text-gray-500">
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            Cargando...
          </p>
        )}
        {current?.error && <p className="text-sm text-red-600">{current.error}</p>}
        {email && (
          <iframe
            title={`Contenido del correo: ${email.subject}`}
            sandbox="allow-popups allow-popups-to-escape-sandbox"
            srcDoc={`<base target="_blank">${email.body_html}`}
            className="h-96 w-full rounded-lg border border-line bg-white"
          />
        )}
      </div>
    </Modal>
  )
}

export default EmailsTab
