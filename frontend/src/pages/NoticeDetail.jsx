import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, FileQuestion, Pencil, RefreshCw, Trash2 } from 'lucide-react'
import * as noticesApi from '../api/notices.js'
import { getErrorMessage } from '../api/axios.js'
import { useAuth } from '../context/AuthContext.jsx'
import { usePageTitle } from '../hooks/usePageTitle.js'
import { NOTICES_PATH, getPriorityOption } from '../constants/notices.js'
import { profilePath } from '../constants/users.js'
import { canManageNotice, isModeratorDelete } from '../utils/permissions.js'
import { formatDateTime, timeAgo } from '../utils/timeAgo.js'
import Avatar from '../components/ui/Avatar.jsx'
import DeleteContentDialog from '../components/ui/DeleteContentDialog.jsx'
import DropdownMenu from '../components/ui/DropdownMenu.jsx'
import FeedbackToast from '../components/ui/FeedbackToast.jsx'
import NoticePriorityBadge from '../components/notices/NoticePriorityBadge.jsx'
import NoticeFormModal from '../components/notices/NoticeFormModal.jsx'
import { NoticeCardSkeleton } from '../components/notices/NoticeCard.jsx'
import { displayName } from '../utils/username.js'

// Página /noticias/:id: la noticia completa (a donde llevan la lista, el aviso del Feed y las notificaciones).
// key={id}: al pasar de una noticia a otra (ej. desde la campana), todo empieza de cero.
function NoticeDetailPage() {
  const { id } = useParams()
  return <NoticeDetail key={id} id={id} />
}

function NoticeDetail({ id }) {
  const { user } = useAuth()
  const navigate = useNavigate()
  // status: loading | ready | not-found | error
  const [state, setState] = useState({ status: 'loading', notice: null, error: '' })
  const [editing, setEditing] = useState(false)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [toast, setToast] = useState(null)
  const closeToast = useCallback(() => setToast(null), [])
  const { notice } = state

  usePageTitle(notice?.title ?? 'Noticia')

  // Pide la noticia y deja el resultado en state (el estado inicial ya es "loading")
  const fetchNotice = useCallback(
    () =>
      noticesApi.getNotice(id).then(
        (found) => setState({ status: 'ready', notice: found, error: '' }),
        (err) => {
          // 404 (no existe o se borró) y 400 (id inválido) → "no existe"
          const notFound = [400, 404].includes(err.response?.status)
          setState({ status: notFound ? 'not-found' : 'error', notice: null, error: getErrorMessage(err) })
        },
      ),
    [id],
  )

  useEffect(() => {
    fetchNotice()
  }, [fetchNotice])

  // "Reintentar"
  const retry = () => {
    setState({ status: 'loading', notice: null, error: '' })
    fetchNotice()
  }

  const handleSaved = (updated) => {
    setState((prev) => ({ ...prev, notice: updated }))
    setToast({ id: Date.now(), text: 'Noticia actualizada' })
  }

  const handleDelete = async (moderation) => {
    await noticesApi.deleteNotice(notice.id, moderation)
    navigate(NOTICES_PATH, { replace: true })
  }

  const backLink = (
    <Link to={NOTICES_PATH} className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-gray-600 hover:text-gray-900">
      <ArrowLeft className="size-4" aria-hidden="true" />
      Noticias
    </Link>
  )

  if (state.status === 'loading') {
    return (
      <>
        {backLink}
        <NoticeCardSkeleton />
      </>
    )
  }

  if (state.status === 'not-found') {
    return (
      <>
        {backLink}
        <div className="flex flex-col items-center rounded-xl border border-dashed border-gray-300 bg-surface px-6 py-12 text-center">
          <FileQuestion className="size-10 text-gray-400" aria-hidden="true" />
          <p className="mt-3 font-semibold text-gray-900">Esta noticia no existe o fue eliminada</p>
          <Link to={NOTICES_PATH} className="mt-6 rounded-lg bg-primary px-4 py-2 font-semibold text-white hover:bg-primary-dark">
            Ver todas las noticias
          </Link>
        </div>
      </>
    )
  }

  if (state.status === 'error') {
    return (
      <>
        {backLink}
        <div role="alert" className="flex flex-col items-center gap-3 rounded-xl border border-red-200 bg-red-50 p-6 text-center">
          <p className="text-sm text-red-700">No se pudo cargar la noticia. {state.error}</p>
          <button
            type="button"
            onClick={retry}
            className="flex items-center gap-2 rounded-lg bg-surface px-4 py-2 text-sm font-semibold text-red-700 shadow-sm hover:bg-red-100"
          >
            <RefreshCw className="size-4" aria-hidden="true" />
            Reintentar
          </button>
        </div>
      </>
    )
  }

  const canManage = canManageNotice(user, notice)
  const { card } = getPriorityOption(notice.priority)
  const authorPath = profilePath(notice.author.username)

  return (
    <>
      {backLink}

      <article className={`rounded-xl border p-5 shadow-sm sm:p-6 ${card}`}>
        <div className="flex items-start justify-between gap-3">
          <NoticePriorityBadge priority={notice.priority} />
          <DropdownMenu
            label="Opciones de la noticia"
            buttonClassName="-mt-1.5 -mr-1.5"
            items={[
              canManage && { label: 'Editar', icon: Pencil, onClick: () => setEditing(true) },
              canManage && { label: 'Eliminar', icon: Trash2, onClick: () => setConfirmingDelete(true), danger: true },
            ]}
          />
        </div>

        <h1 className="mt-3 text-2xl font-bold break-words text-gray-900">{notice.title}</h1>

        <div className="mt-3 flex items-center gap-3">
          <Link to={authorPath} tabIndex={-1} aria-hidden="true" className="shrink-0 rounded-full">
            <Avatar name={notice.author.full_name || notice.author.username} src={notice.author.avatar_url} size="md" />
          </Link>
          <div className="min-w-0 text-sm">
            <Link to={authorPath} className="block truncate font-semibold text-gray-900 hover:underline">
              {displayName(notice.author)}
            </Link>
            <p className="flex flex-wrap items-center gap-x-1.5 text-xs text-gray-500">
              <span>{notice.author.role}</span>
              <span aria-hidden="true">·</span>
              <time dateTime={notice.created_at} title={formatDateTime(notice.created_at)}>
                {timeAgo(notice.created_at)}
              </time>
              {notice.is_edited && (
                <span className="italic" title={`Editado: ${formatDateTime(notice.updated_at)}`}>
                  (editado)
                </span>
              )}
            </p>
          </div>
        </div>

        {/* whitespace-pre-wrap respeta los saltos de línea */}
        <p className="mt-5 break-words whitespace-pre-wrap text-gray-800">{notice.content}</p>
      </article>

      <NoticeFormModal open={editing} notice={notice} onClose={() => setEditing(false)} onSaved={handleSaved} />
      <DeleteContentDialog
        open={confirmingDelete}
        moderating={isModeratorDelete(user, notice.author.id)}
        title="¿Eliminar esta noticia?"
        message="Se borrará para todos los usuarios, junto con sus notificaciones. Esta acción no se puede deshacer."
        onConfirm={handleDelete}
        onClose={() => setConfirmingDelete(false)}
      />
      {toast && <FeedbackToast key={toast.id} text={toast.text} onClose={closeToast} />}
    </>
  )
}

export default NoticeDetailPage
