import { useCallback, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { BadgeCheck, Heart, MessageCircle, MoreHorizontal, Pencil, Trash2 } from 'lucide-react'
import { useAuth } from '../../context/AuthContext.jsx'
import { useClickOutside } from '../../hooks/useClickOutside.js'
import { getLevelDisplay } from '../../constants/levels.js'
import { profilePath } from '../../constants/users.js'
import { canDeletePost, canEditPost } from '../../utils/permissions.js'
import { formatDateTime, timeAgo } from '../../utils/timeAgo.js'
import Avatar from '../ui/Avatar.jsx'
import ConfirmDialog from '../ui/ConfirmDialog.jsx'
import CommentSection from './CommentSection.jsx'
import PostComposer from './PostComposer.jsx'
import PostImages from './PostImages.jsx'

const MENU_ITEM_CLASS =
  'flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-gray-700 hover:bg-gray-100'

// Menú "⋯" con las acciones permitidas (solo se pinta si hay al menos una)
function PostMenu({ onEdit, onDelete }) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef(null)
  const close = useCallback(() => setOpen(false), [])
  useClickOutside(containerRef, close, open)

  const choose = (action) => () => {
    close()
    action()
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Opciones de la publicación"
        className="rounded-full p-1.5 text-gray-500 hover:bg-gray-100 hover:text-gray-900"
      >
        <MoreHorizontal className="size-5" aria-hidden="true" />
      </button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 z-20 mt-1 w-40 overflow-hidden rounded-lg border border-gray-200 bg-white py-1 shadow-lg"
        >
          {onEdit && (
            <button type="button" role="menuitem" onClick={choose(onEdit)} className={MENU_ITEM_CLASS}>
              <Pencil className="size-4" aria-hidden="true" />
              Editar
            </button>
          )}
          {onDelete && (
            <button
              type="button"
              role="menuitem"
              onClick={choose(onDelete)}
              className={`${MENU_ITEM_CLASS} text-red-600 hover:bg-red-50`}
            >
              <Trash2 className="size-4" aria-hidden="true" />
              Eliminar
            </button>
          )}
        </div>
      )}
    </div>
  )
}

// Una publicación del feed. Las acciones vienen de useFeed (ver Feed.jsx).
// initialShowComments: empieza con los comentarios abiertos (página de una publicación, /posts/:id).
function PostCard({ post, onLike, onUpdate, onDelete, onCommentsCountChange, initialShowComments = false }) {
  const { user } = useAuth()
  const [editing, setEditing] = useState(false)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [showComments, setShowComments] = useState(initialShowComments)
  const [likeError, setLikeError] = useState('')

  const images = post.images ?? []
  const authorPath = profilePath(post.author.username)
  const canEdit = canEditPost(user, post)
  const canDelete = canDeletePost(user, post)
  // El nivel Amigos se muestra según la privacidad ACTUAL del autor (igual que la calcula el backend)
  const { icon: LevelIcon, label: levelLabel } = getLevelDisplay(post.level, post.author.is_private)

  const handleLike = async () => {
    setLikeError('')
    try {
      await onLike(post) // optimista: el corazón ya cambió; si falla, useFeed lo regresa
    } catch {
      setLikeError('No se pudo actualizar el like. Intenta de nuevo.')
    }
  }

  const handleUpdate = async (changes) => {
    await onUpdate(post.id, changes)
    setEditing(false)
  }

  const handleCommentsCount = useCallback(
    (count) => onCommentsCountChange(post.id, count),
    [onCommentsCountChange, post.id],
  )

  return (
    <article className="rounded-xl border border-gray-200 bg-white shadow-sm">
      <header className="flex items-start gap-3 px-4 pt-4">
        {/* El avatar no se anuncia aparte: el nombre de al lado ya lleva al mismo perfil */}
        <Link to={authorPath} tabIndex={-1} aria-hidden="true" className="shrink-0 rounded-full">
          <Avatar name={post.author.username} src={post.author.avatar_url} size="md" />
        </Link>
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-2">
            <Link to={authorPath} className="truncate font-semibold text-gray-900 hover:underline">
              {post.author.username}
            </Link>
            {post.is_official && (
              <span
                title="Publicación oficial de la institución"
                className="inline-flex shrink-0 items-center gap-1 rounded-full bg-primary px-2 py-0.5 text-[11px] font-semibold text-white"
              >
                <BadgeCheck className="size-3.5 text-accent" aria-hidden="true" />
                Oficial
              </span>
            )}
          </div>
          <p className="flex flex-wrap items-center gap-x-1.5 text-xs text-gray-500">
            <span>{post.author.role}</span>
            <span aria-hidden="true">·</span>
            <time dateTime={post.created_at} title={formatDateTime(post.created_at)}>
              {timeAgo(post.created_at)}
            </time>
            <span aria-hidden="true">·</span>
            <span title={levelLabel} className="inline-flex items-center">
              <LevelIcon className="size-3.5" aria-hidden="true" />
              <span className="sr-only">Visibilidad: {levelLabel}</span>
            </span>
            {post.is_edited && <span className="italic">(editado)</span>}
          </p>
        </div>
        {(canEdit || canDelete) && !editing && (
          <PostMenu
            onEdit={canEdit ? () => setEditing(true) : null}
            onDelete={canDelete ? () => setConfirmingDelete(true) : null}
          />
        )}
      </header>

      {/* space-y-3 solo separa los elementos que existen: si no hay texto, las imágenes quedan pegadas al encabezado */}
      <div className="space-y-3 px-4 pt-3 pb-3">
        {editing ? (
          <PostComposer
            initialContent={post.content ?? ''}
            initialLevel={post.level}
            hasImages={images.length > 0}
            submitLabel="Guardar"
            submittingLabel="Guardando..."
            onSubmit={handleUpdate}
            onCancel={() => setEditing(false)}
          />
        ) : (
          // whitespace-pre-wrap respeta los saltos de línea; break-words evita que un link largo rompa el diseño
          post.content && <p className="break-words whitespace-pre-wrap text-gray-800">{post.content}</p>
        )}
        <PostImages images={images} />
      </div>

      <footer className="flex items-center gap-1 border-t border-gray-100 px-2 py-1">
        <button
          type="button"
          onClick={handleLike}
          aria-pressed={post.liked_by_me}
          aria-label={post.liked_by_me ? 'Quitar me gusta' : 'Me gusta'}
          className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors hover:bg-gray-100 ${
            post.liked_by_me ? 'text-red-600' : 'text-gray-600'
          }`}
        >
          <Heart
            className={`size-5 transition-transform active:scale-125 ${post.liked_by_me ? 'fill-current' : ''}`}
            aria-hidden="true"
          />
          {post.likes_count}
        </button>
        <button
          type="button"
          onClick={() => setShowComments((prev) => !prev)}
          aria-expanded={showComments}
          aria-label="Comentarios"
          className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium hover:bg-gray-100 ${
            showComments ? 'text-primary' : 'text-gray-600'
          }`}
        >
          <MessageCircle className="size-5" aria-hidden="true" />
          {post.comments_count}
        </button>
        {likeError && <p className="ml-2 text-xs text-red-600">{likeError}</p>}
      </footer>

      {showComments && <CommentSection post={post} onCountChange={handleCommentsCount} />}

      <ConfirmDialog
        open={confirmingDelete}
        title="¿Eliminar publicación?"
        message="También se borrarán sus likes y comentarios. Esta acción no se puede deshacer."
        onConfirm={() => onDelete(post.id)}
        onClose={() => setConfirmingDelete(false)}
      />
    </article>
  )
}

export default PostCard
