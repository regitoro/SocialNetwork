import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { CornerDownRight, Flag, Loader2, SendHorizontal, Trash2, X } from 'lucide-react'
import { getErrorMessage } from '../../api/axios.js'
import { useAuth } from '../../context/AuthContext.jsx'
import { useAutoResize } from '../../hooks/useAutoResize.js'
import { useMentionAutocomplete } from '../../hooks/useMentionAutocomplete.js'
import { MAX_COMMENT_CONTENT } from '../../constants/posts.js'
import { mentionPrefix } from '../../constants/mentions.js'
import { profilePath } from '../../constants/users.js'
import { canReport, isModeratorDelete } from '../../utils/permissions.js'
import { formatDateTime, timeAgo } from '../../utils/timeAgo.js'
import Avatar from '../ui/Avatar.jsx'
import DeleteContentDialog from '../ui/DeleteContentDialog.jsx'
import ReportDialog from '../ui/ReportDialog.jsx'
import RichText from '../ui/RichText.jsx'
import MentionSuggestions from './MentionSuggestions.jsx'
import { displayName } from '../../utils/username.js'
import UserName from '../ui/UserName.jsx'

// Junta comentarios sin repetir y en orden (del más antiguo al más nuevo).
// Hace falta porque un comentario recién creado puede llegar otra vez al cargar la siguiente página.
function mergeComments(current, incoming) {
  const byId = new Map([...current, ...incoming].map((comment) => [comment.id, comment]))
  return [...byId.values()].sort((a, b) => a.id - b.id)
}

// Un comentario raíz como lo guarda esta sección: lo del servidor + repliesCursor (id de la última respuesta que
// llegó DEL SERVIDOR: con él se piden las siguientes; las que escribes tú se agregan sin moverlo) y el estado de
// "Ver N respuestas más".
const toThread = (comment) => ({
  ...comment,
  replies: comment.replies ?? [],
  replies_count: comment.replies_count ?? 0,
  repliesCursor: comment.replies?.at(-1)?.id ?? null,
  loadingReplies: false,
  repliesError: '',
})

// Un comentario o una respuesta (las respuestas van con avatar más pequeño)
function CommentItem({ comment, isReply, authorBadge, actions }) {
  return (
    <div className="group flex gap-2">
      <Link to={profilePath(comment.author.username)} tabIndex={-1} aria-hidden="true" className="shrink-0 self-start rounded-full">
        <Avatar name={comment.author.full_name || comment.author.username} src={comment.author.avatar_url} size={isReply ? 'xs' : 'sm'} />
      </Link>
      <div className="min-w-0 flex-1">
        <div className="rounded-2xl bg-surface px-3 py-2 shadow-sm">
          <span className="flex flex-wrap items-center gap-1.5">
            <UserName user={comment.author} />
            {authorBadge?.(comment)}
          </span>
          <RichText text={comment.content} mentions={comment.mentions} className="text-sm text-gray-800" />
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 px-3 text-xs text-gray-500">
          <time dateTime={comment.created_at} title={formatDateTime(comment.created_at)}>
            {timeAgo(comment.created_at)}
          </time>
          {actions}
        </div>
      </div>
    </div>
  )
}

// Comentarios reutilizables: los de un post (PostCard) y las preguntas de un producto (ProductDetail).
// Se monta al abrir la sección, así que carga bajo demanda. No conoce ninguna API: la recibe.
// Respuestas de un solo nivel, como Instagram: "Responder" escribe @usuario en la caja y la respuesta queda debajo
// de su comentario raíz (aunque respondas a otra respuesta). Cada raíz llega con sus 2 primeras respuestas; el
// resto se pide con "Ver N respuestas más". Los @usuario se muestran como enlaces (RichText) y al escribir @ se
// sugieren usuarios (useMentionAutocomplete).
// - targetId: id del post o del producto.
// - api: { list(targetId, { cursor }), add(targetId, content, parentId?), replies(commentId, { cursor }),
//   remove(commentId) } (postCommentsApi en api/posts.js, productCommentsApi en api/marketplace.js).
// - canDelete(comment): si se muestra "Eliminar" (el backend es quien valida). reportType: REPORT_TARGETS del comentario.
// - ownerId: id del autor del post o del vendedor. Si borras un comentario que no es tuyo en algo que no es tuyo
//   (moderar, como Administrador), se pide el motivo y el autor recibe un aviso (DeleteContentDialog).
// - onCountChange(total): el número real de comentarios (con respuestas) que devolvió el servidor.
// - readOnly: solo se leen (sin caja ni "Responder"), p. ej. el Administrador viendo un grupo como moderador.
// - closedMessage (opcional): en lugar de la caja se muestra este texto (ej. "Este producto ya no acepta preguntas").
// - authorBadge(comment) (opcional): insignia junto al nombre (ej. "Vendedor").
// - placeholder, emptyText, maxLength: textos y límite de cada uso.
function CommentSection({
  targetId,
  api,
  canDelete,
  ownerId = null,
  reportType,
  onCountChange,
  readOnly = false,
  closedMessage = null,
  authorBadge,
  placeholder = 'Escribe un comentario...',
  emptyText = 'Sé el primero en comentar.',
  maxLength = MAX_COMMENT_CONTENT,
}) {
  const { user } = useAuth()
  const canWrite = !readOnly && !closedMessage

  const [comments, setComments] = useState([]) // raíces (toThread), cada una con sus respuestas cargadas
  const [nextCursor, setNextCursor] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  const [content, setContent] = useState('')
  const [replyTo, setReplyTo] = useState(null) // { commentId, rootId, username }: a quién respondes
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState('')
  const [toDelete, setToDelete] = useState(null) // comentario que se va a borrar (abre el modal)
  const [toReport, setToReport] = useState(null) // id del comentario que se va a reportar

  const textareaRef = useRef(null)
  const textareaId = useId()
  const suggestionsId = useId()
  useAutoResize(textareaRef, content, 160)
  const mention = useMentionAutocomplete({ textareaRef, value: content, onChange: setContent })

  // Guarda una página recibida. cursor vacío = primera página (reemplaza); con cursor = se agrega.
  const applyPage = useCallback((cursor, data) => {
    setComments((prev) => mergeComments(cursor ? prev : [], data.comments.map(toThread)))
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
    api.list(targetId).then(
      (data) => !cancelled && applyPage(undefined, data),
      (err) => !cancelled && applyError(err),
    )
    return () => {
      cancelled = true
    }
  }, [api, targetId, applyPage, applyError])

  // "Ver más comentarios" (cursor = último id) y "Reintentar"
  const load = (cursor) => {
    setLoading(true)
    setLoadError('')
    api.list(targetId, { cursor }).then((data) => applyPage(cursor, data), applyError)
  }

  // Cambia solo un hilo (raíz con sus respuestas)
  const updateThread = (rootId, change) =>
    setComments((prev) => prev.map((root) => (root.id === rootId ? { ...root, ...change(root) } : root)))

  // "Ver N respuestas más": las siguientes desde la última que llegó del servidor
  const loadReplies = (root) => {
    updateThread(root.id, () => ({ loadingReplies: true, repliesError: '' }))
    api.replies(root.id, { cursor: root.repliesCursor ?? undefined }).then(
      (data) =>
        updateThread(root.id, (current) => {
          const replies = mergeComments(current.replies, data.replies)
          return {
            replies,
            repliesCursor: data.replies.at(-1)?.id ?? current.repliesCursor,
            // Si ya no hay más (alguien borró respuestas mientras tanto), el contador se ajusta a lo que hay
            replies_count: data.nextCursor ? current.replies_count : replies.length,
            loadingReplies: false,
          }
        }),
      (err) => updateThread(root.id, () => ({ loadingReplies: false, repliesError: getErrorMessage(err) })),
    )
  }

  // "Responder": la caja queda con @usuario (si no es un comentario tuyo) y el cursor al final
  const startReply = (comment) => {
    const isMine = comment.author.id === user.id
    const prefix = isMine ? '' : mentionPrefix(comment.author.username)
    // Si la caja estaba vacía o solo tenía el @ de otra respuesta, se reemplaza; si tenía texto, se conserva
    const previousPrefix = replyTo ? mentionPrefix(replyTo.username).trim() : null
    const current = content.trim() === previousPrefix ? '' : content
    const next = prefix && !current.startsWith(prefix) ? prefix + current : current
    setReplyTo({ commentId: comment.id, rootId: comment.parent_id ?? comment.id, username: comment.author.username, full_name: comment.author.full_name })
    setContent(next)
    setSendError('')
    requestAnimationFrame(() => {
      const textarea = textareaRef.current
      if (!textarea) return
      textarea.focus()
      textarea.setSelectionRange(next.length, next.length)
    })
  }

  const cancelReply = () => {
    if (replyTo && content.trim() === mentionPrefix(replyTo.username).trim()) setContent('')
    setReplyTo(null)
    textareaRef.current?.focus()
  }

  const trimmed = content.trim()

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (!trimmed || sending) return

    setSending(true)
    setSendError('')
    try {
      const { comment, comments_count } = await api.add(targetId, trimmed, replyTo?.commentId)
      if (comment.parent_id) {
        // Respuesta: al final de su hilo (sin mover repliesCursor, que sigue apuntando a lo que llegó del servidor)
        updateThread(comment.parent_id, (root) => ({
          replies: mergeComments(root.replies, [comment]),
          replies_count: root.replies_count + 1,
        }))
      } else {
        setComments((prev) => mergeComments(prev, [toThread(comment)]))
      }
      onCountChange(comments_count)
      setContent('')
      setReplyTo(null)
    } catch (err) {
      setSendError(getErrorMessage(err))
    } finally {
      setSending(false)
    }
  }

  // Primero el autocompletado (↑ ↓ Enter Tab Esc con la lista abierta); si no, Enter envía y Shift + Enter es salto
  // de línea. Esc sin lista cancela la respuesta.
  const handleKeyDown = (event) => {
    if (mention.handleKeyDown(event)) return
    if (event.key === 'Enter' && !event.shiftKey) handleSubmit(event)
    else if (event.key === 'Escape' && replyTo) cancelReply()
  }

  // Lo llama DeleteContentDialog (moderation: el motivo si lo borra un moderador); si lanza error, el modal lo muestra. Borrar un raíz borra sus respuestas (backend).
  const confirmDelete = async (moderation) => {
    const { comments_count } = await api.remove(toDelete.id, moderation)
    if (toDelete.parent_id) {
      updateThread(toDelete.parent_id, (root) => ({
        replies: root.replies.filter((reply) => reply.id !== toDelete.id),
        replies_count: Math.max(root.replies_count - 1, 0),
      }))
      if (replyTo?.commentId === toDelete.id) setReplyTo(null)
    } else {
      setComments((prev) => prev.filter((comment) => comment.id !== toDelete.id))
      if (replyTo?.rootId === toDelete.id) setReplyTo(null)
    }
    onCountChange(comments_count)
  }

  // Responder · Eliminar · Reportar de un comentario
  const actionsFor = (comment) => (
    <>
      {canWrite && (
        <button type="button" onClick={() => startReply(comment)} className="font-semibold hover:text-gray-800">
          Responder
        </button>
      )}
      {canDelete(comment) && (
        <button type="button" onClick={() => setToDelete(comment)} className="flex items-center gap-1 hover:text-red-600">
          <Trash2 className="size-3.5" aria-hidden="true" />
          Eliminar
        </button>
      )}
      {canReport(user, comment) && (
        <button type="button" onClick={() => setToReport(comment.id)} className="flex items-center gap-1 hover:text-red-600">
          <Flag className="size-3.5" aria-hidden="true" />
          Reportar
        </button>
      )}
    </>
  )

  return (
    <div className="border-t border-gray-100 bg-gray-50/60 px-4 py-3">
      {comments.length > 0 && (
        <ul className="space-y-3">
          {comments.map((root) => {
            const hidden = root.replies_count - root.replies.length
            return (
              <li key={root.id}>
                <CommentItem comment={root} authorBadge={authorBadge} actions={actionsFor(root)} />

                {(root.replies.length > 0 || hidden > 0) && (
                  // Sangría: las respuestas empiezan a la altura del texto del comentario raíz
                  <div className="mt-2 ml-10 space-y-2">
                    {root.replies.length > 0 && (
                      <ul className="space-y-2" aria-label={`Respuestas a ${displayName(root.author)}`}>
                        {root.replies.map((reply) => (
                          <li key={reply.id}>
                            <CommentItem comment={reply} isReply authorBadge={authorBadge} actions={actionsFor(reply)} />
                          </li>
                        ))}
                      </ul>
                    )}
                    {hidden > 0 && !root.loadingReplies && (
                      <button
                        type="button"
                        onClick={() => loadReplies(root)}
                        className="flex items-center gap-1.5 text-xs font-semibold text-gray-600 hover:text-gray-900"
                      >
                        <CornerDownRight className="size-3.5" aria-hidden="true" />
                        {hidden === 1 ? 'Ver 1 respuesta más' : `Ver ${hidden} respuestas más`}
                      </button>
                    )}
                    {root.loadingReplies && (
                      <p className="flex items-center gap-1.5 text-xs text-gray-500">
                        <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                        Cargando respuestas...
                      </p>
                    )}
                    {root.repliesError && <p className="text-xs text-red-600">{root.repliesError}</p>}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}

      {loading && <p className="py-2 text-sm text-gray-500">Cargando comentarios...</p>}

      {loadError && (
        <p className="py-2 text-sm text-red-600">
          {loadError}{' '}
          <button type="button" onClick={() => load(comments.at(-1)?.id)} className="font-semibold underline">
            Reintentar
          </button>
        </p>
      )}

      {!loading && !loadError && nextCursor && (
        <button
          type="button"
          onClick={() => load(nextCursor)}
          className="mt-2 text-sm font-semibold text-link hover:underline"
        >
          Ver más comentarios
        </button>
      )}

      {!loading && !loadError && comments.length === 0 && (
        <p className="py-1 text-sm text-gray-500">{canWrite ? emptyText : 'Aún no hay comentarios.'}</p>
      )}

      {!readOnly && closedMessage && (
        <p className="mt-3 rounded-lg bg-gray-100 px-3 py-2 text-center text-sm text-gray-600">{closedMessage}</p>
      )}

      {canWrite && (
        <form onSubmit={handleSubmit} className="mt-3 flex items-start gap-2">
          <Avatar name={user.full_name || user.username} src={user.avatar_url} />
          <div className="relative min-w-0 flex-1">
            {replyTo && (
              <div className="mb-1 flex items-center justify-between gap-2 rounded-lg bg-primary-light px-3 py-1 text-xs text-link">
                <span className="truncate">
                  Respondiendo a <span className="font-semibold">@{replyTo.username}</span>
                </span>
                <button
                  type="button"
                  onClick={cancelReply}
                  aria-label="Cancelar respuesta"
                  className="shrink-0 rounded-full p-0.5 hover:bg-primary/10"
                >
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              </div>
            )}
            <MentionSuggestions mention={mention} listId={suggestionsId} />
            <label htmlFor={textareaId} className="sr-only">
              {replyTo ? `Responder a ${displayName(replyTo)}` : 'Escribe un comentario'}
            </label>
            <div className="flex items-end gap-1 rounded-2xl border border-gray-200 bg-surface pr-1 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20">
              <textarea
                id={textareaId}
                ref={textareaRef}
                rows={1}
                value={content}
                onChange={(event) => {
                  setContent(event.target.value)
                  mention.trackCaret(event)
                }}
                onSelect={mention.trackCaret}
                onKeyDown={handleKeyDown}
                maxLength={maxLength}
                placeholder={replyTo ? `Responde a ${displayName(replyTo)}...` : placeholder}
                role="combobox"
                aria-autocomplete="list"
                aria-expanded={mention.open}
                aria-controls={mention.open ? suggestionsId : undefined}
                aria-activedescendant={mention.open ? `${suggestionsId}-${mention.activeIndex}` : undefined}
                className="min-w-0 flex-1 resize-none bg-transparent px-3 py-2 text-sm outline-none placeholder:text-gray-400"
              />
              <button
                type="submit"
                disabled={!trimmed || sending}
                aria-label={replyTo ? 'Enviar respuesta' : 'Enviar comentario'}
                className="mb-1 rounded-full p-1.5 text-link hover:bg-primary-light disabled:cursor-not-allowed disabled:opacity-40"
              >
                <SendHorizontal className="size-4" aria-hidden="true" />
              </button>
            </div>
            {content.length > 0 && (
              <p className="mt-1 px-3 text-right text-xs text-gray-400">
                {content.length}/{maxLength}
              </p>
            )}
            {sendError && <p className="mt-1 px-3 text-sm text-red-600">{sendError}</p>}
          </div>
        </form>
      )}

      <DeleteContentDialog
        open={toDelete !== null}
        moderating={toDelete !== null && isModeratorDelete(user, toDelete.author.id, ownerId)}
        title="¿Eliminar comentario?"
        message={
          toDelete && !toDelete.parent_id && toDelete.replies_count > 0
            ? 'También se eliminarán sus respuestas. Esta acción no se puede deshacer.'
            : 'Esta acción no se puede deshacer.'
        }
        onConfirm={confirmDelete}
        onClose={() => setToDelete(null)}
      />
      {/* targetId se conserva al cerrar (solo cambia open) para que el aviso de "Gracias" no pierda su contexto */}
      <ReportDialog open={toReport !== null} targetType={reportType} targetId={toReport} onClose={() => setToReport(null)} />
    </div>
  )
}

export default CommentSection
