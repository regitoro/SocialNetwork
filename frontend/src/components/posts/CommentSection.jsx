import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Flag, SendHorizontal, Trash2 } from 'lucide-react'
import * as postsApi from '../../api/posts.js'
import { getErrorMessage } from '../../api/axios.js'
import { useAuth } from '../../context/AuthContext.jsx'
import { useAutoResize } from '../../hooks/useAutoResize.js'
import { MAX_COMMENT_CONTENT } from '../../constants/posts.js'
import { REPORT_TARGETS } from '../../constants/reports.js'
import { profilePath } from '../../constants/users.js'
import { canDeleteComment, canReport } from '../../utils/permissions.js'
import { formatDateTime, timeAgo } from '../../utils/timeAgo.js'
import Avatar from '../ui/Avatar.jsx'
import ConfirmDialog from '../ui/ConfirmDialog.jsx'
import ReportDialog from '../ui/ReportDialog.jsx'

// Junta comentarios sin repetir y en orden (del más antiguo al más nuevo).
// Hace falta porque un comentario recién creado puede llegar otra vez al cargar la siguiente página.
function mergeComments(current, incoming) {
  const byId = new Map([...current, ...incoming].map((comment) => [comment.id, comment]))
  return [...byId.values()].sort((a, b) => a.id - b.id)
}

// Comentarios de un post. Se monta al abrir la sección, así que carga bajo demanda.
// onCountChange(total) avisa el número real de comentarios que devolvió el servidor.
// readOnly: solo se leen (sin caja para comentar), p. ej. el Administrador viendo un grupo como moderador.
function CommentSection({ post, onCountChange, readOnly = false }) {
  const { user } = useAuth()

  const [comments, setComments] = useState([])
  const [nextCursor, setNextCursor] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  const [content, setContent] = useState('')
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState('')
  const [toDelete, setToDelete] = useState(null) // comentario que se va a borrar (abre el modal)
  const [toReport, setToReport] = useState(null) // id del comentario que se va a reportar

  const textareaRef = useRef(null)
  const textareaId = useId()
  useAutoResize(textareaRef, content, 160)

  // Guarda una página recibida. cursor vacío = primera página (reemplaza); con cursor = se agrega.
  const applyPage = useCallback((cursor, data) => {
    setComments((prev) => mergeComments(cursor ? prev : [], data.comments))
    setNextCursor(data.nextCursor)
    setLoading(false)
  }, [])

  const applyError = useCallback((err) => {
    setLoadError(getErrorMessage(err))
    setLoading(false)
  }, [])

  // Primera página al abrir la sección (loading ya empieza en true).
  // cancelled: si se cierra la sección antes de que responda, se ignora la respuesta.
  useEffect(() => {
    let cancelled = false
    postsApi.getComments(post.id).then(
      (data) => !cancelled && applyPage(undefined, data),
      (err) => !cancelled && applyError(err),
    )
    return () => {
      cancelled = true
    }
  }, [post.id, applyPage, applyError])

  // "Ver más comentarios" (cursor = último id) y "Reintentar"
  const load = (cursor) => {
    setLoading(true)
    setLoadError('')
    postsApi.getComments(post.id, { cursor }).then((data) => applyPage(cursor, data), applyError)
  }

  const trimmed = content.trim()

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (!trimmed || sending) return

    setSending(true)
    setSendError('')
    try {
      const { comment, comments_count } = await postsApi.addComment(post.id, trimmed)
      setComments((prev) => mergeComments(prev, [comment]))
      onCountChange(comments_count)
      setContent('')
    } catch (err) {
      setSendError(getErrorMessage(err))
    } finally {
      setSending(false)
    }
  }

  // Enter envía; Shift + Enter hace salto de línea
  const handleKeyDown = (event) => {
    if (event.key === 'Enter' && !event.shiftKey) handleSubmit(event)
  }

  // Lo llama ConfirmDialog; si lanza error, el modal lo muestra
  const confirmDelete = async () => {
    const { comments_count } = await postsApi.deleteComment(toDelete.id)
    setComments((prev) => prev.filter((comment) => comment.id !== toDelete.id))
    onCountChange(comments_count)
  }

  return (
    <div className="border-t border-gray-100 bg-gray-50/60 px-4 py-3">
      {comments.length > 0 && (
        <ul className="space-y-3">
          {comments.map((comment) => (
            <li key={comment.id} className="group flex gap-2">
              <Link
                to={profilePath(comment.author.username)}
                tabIndex={-1}
                aria-hidden="true"
                className="shrink-0 self-start rounded-full"
              >
                <Avatar name={comment.author.username} src={comment.author.avatar_url} />
              </Link>
              <div className="min-w-0 flex-1">
                <div className="rounded-2xl bg-white px-3 py-2 shadow-sm">
                  <Link
                    to={profilePath(comment.author.username)}
                    className="text-sm font-semibold text-gray-900 hover:underline"
                  >
                    {comment.author.username}
                  </Link>
                  <p className="text-sm break-words whitespace-pre-wrap text-gray-800">
                    {comment.content}
                  </p>
                </div>
                <div className="mt-0.5 flex items-center gap-3 px-3 text-xs text-gray-500">
                  <time dateTime={comment.created_at} title={formatDateTime(comment.created_at)}>
                    {timeAgo(comment.created_at)}
                  </time>
                  {canDeleteComment(user, comment, post) && (
                    <button
                      type="button"
                      onClick={() => setToDelete(comment)}
                      className="flex items-center gap-1 hover:text-red-600"
                    >
                      <Trash2 className="size-3.5" aria-hidden="true" />
                      Eliminar
                    </button>
                  )}
                  {canReport(user, comment) && (
                    <button
                      type="button"
                      onClick={() => setToReport(comment.id)}
                      className="flex items-center gap-1 hover:text-red-600"
                    >
                      <Flag className="size-3.5" aria-hidden="true" />
                      Reportar
                    </button>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {loading && <p className="py-2 text-sm text-gray-500">Cargando comentarios...</p>}

      {loadError && (
        <p className="py-2 text-sm text-red-600">
          {loadError}{' '}
          <button
            type="button"
            onClick={() => load(comments.at(-1)?.id)}
            className="font-semibold underline"
          >
            Reintentar
          </button>
        </p>
      )}

      {!loading && !loadError && nextCursor && (
        <button
          type="button"
          onClick={() => load(nextCursor)}
          className="mt-2 text-sm font-semibold text-primary hover:underline"
        >
          Ver más comentarios
        </button>
      )}

      {!loading && !loadError && comments.length === 0 && (
        <p className="py-1 text-sm text-gray-500">{readOnly ? 'Aún no hay comentarios.' : 'Sé el primero en comentar.'}</p>
      )}

      {!readOnly && (
        <form onSubmit={handleSubmit} className="mt-3 flex items-start gap-2">
          <Avatar name={user.username} src={user.avatar_url} />
          <div className="min-w-0 flex-1">
            <label htmlFor={textareaId} className="sr-only">
              Escribe un comentario
            </label>
            <div className="flex items-end gap-1 rounded-2xl border border-gray-200 bg-white pr-1 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20">
              <textarea
                id={textareaId}
                ref={textareaRef}
                rows={1}
                value={content}
                onChange={(event) => setContent(event.target.value)}
                onKeyDown={handleKeyDown}
                maxLength={MAX_COMMENT_CONTENT}
                placeholder="Escribe un comentario..."
                className="min-w-0 flex-1 resize-none bg-transparent px-3 py-2 text-sm outline-none placeholder:text-gray-400"
              />
              <button
                type="submit"
                disabled={!trimmed || sending}
                aria-label="Enviar comentario"
                className="mb-1 rounded-full p-1.5 text-primary hover:bg-primary-light disabled:cursor-not-allowed disabled:opacity-40"
              >
                <SendHorizontal className="size-4" aria-hidden="true" />
              </button>
            </div>
            {content.length > 0 && (
              <p className="mt-1 px-3 text-right text-xs text-gray-400">
                {content.length}/{MAX_COMMENT_CONTENT}
              </p>
            )}
            {sendError && <p className="mt-1 px-3 text-sm text-red-600">{sendError}</p>}
          </div>
        </form>
      )}

      <ConfirmDialog
        open={toDelete !== null}
        title="¿Eliminar comentario?"
        message="Esta acción no se puede deshacer."
        onConfirm={confirmDelete}
        onClose={() => setToDelete(null)}
      />
      {/* targetId se conserva al cerrar (solo cambia open) para que el aviso de "Gracias" no pierda su contexto */}
      <ReportDialog
        open={toReport !== null}
        targetType={REPORT_TARGETS.COMMENT}
        targetId={toReport}
        onClose={() => setToReport(null)}
      />
    </div>
  )
}

export default CommentSection
