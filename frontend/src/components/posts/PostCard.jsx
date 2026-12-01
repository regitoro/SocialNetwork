import { useCallback, useState } from 'react'
import { Link } from 'react-router-dom'
import { BadgeCheck, Flag, Heart, MessageCircle, Pencil, Trash2, UsersRound } from 'lucide-react'
import { postCommentsApi } from '../../api/posts.js'
import { useAuth } from '../../context/AuthContext.jsx'
import { groupPath } from '../../constants/groups.js'
import { getLevelDisplay } from '../../constants/levels.js'
import { REPORT_TARGETS } from '../../constants/reports.js'
import { profilePath } from '../../constants/users.js'
import { canDeleteComment, canDeletePost, canEditPost, canReport, isModeratorDelete } from '../../utils/permissions.js'
import { formatDateTime, timeAgo } from '../../utils/timeAgo.js'
import Avatar from '../ui/Avatar.jsx'
import Badge from '../ui/Badge.jsx'
import DeleteContentDialog from '../ui/DeleteContentDialog.jsx'
import DropdownMenu from '../ui/DropdownMenu.jsx'
import ReportDialog from '../ui/ReportDialog.jsx'
import CommentSection from './CommentSection.jsx'
import PostComposer from './PostComposer.jsx'
import PostImages from './PostImages.jsx'
import UserName from '../ui/UserName.jsx'

// Una publicación del feed. Las acciones vienen de useFeed (ver Feed.jsx).
// initialShowComments: empieza con los comentarios abiertos (página de una publicación, /posts/:id).
// Publicaciones de grupo (post.group):
// - showGroup: muestra "en {grupo}" junto al autor (en la página del grupo no hace falta).
// - canModerate: los admins del grupo también pueden borrarla (permissions.can_manage_members).
// post.can_interact (lo calcula el backend): false → sin like ni comentar, en cualquier página (ej. el
// Administrador de la plataforma viendo un post de un grupo del que no es miembro).
// moderationView: vista de moderación de un reporte (admin/ReportedContent): solo lectura, sin el menú "⋯" y sin
// abrir los comentarios (sus rutas aplican la visibilidad normal; las acciones van en el detalle del reporte).
function PostCard({
  post,
  onLike,
  onUpdate,
  onDelete,
  onCommentsCountChange,
  initialShowComments = false,
  showGroup = true,
  canModerate = false,
  moderationView = false,
}) {
  const { user } = useAuth()
  const [editing, setEditing] = useState(false)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [reporting, setReporting] = useState(false)
  const [showComments, setShowComments] = useState(initialShowComments)
  const [likeError, setLikeError] = useState('')

  const images = post.images ?? []
  const authorPath = profilePath(post.author.username)
  const canEdit = canEditPost(user, post)
  const canDelete = canDeletePost(user, post, { canModerate })
  const readOnly = post.can_interact === false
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
    <article className="rounded-[var(--radius-card)] border border-line bg-surface">
      <header className="flex items-start gap-3 px-4 pt-4 sm:px-5">
        {/* El avatar no se anuncia aparte: el nombre de al lado ya lleva al mismo perfil */}
        <Link to={authorPath} tabIndex={-1} aria-hidden="true" className="shrink-0 rounded-full">
          <Avatar name={post.author.full_name || post.author.username} src={post.author.avatar_url} size="md" />
        </Link>
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2">
            <UserName user={post.author} />
            {post.group && showGroup && (
              <span className="flex min-w-0 items-center gap-1 text-sm text-gray-500">
                en
                <Link to={groupPath(post.group.id)} className="flex min-w-0 items-center gap-1 font-semibold text-gray-700 hover:underline">
                  <UsersRound className="size-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{post.group.name}</span>
                </Link>
              </span>
            )}
            {/* Dorado UVAQ: reservado para lo institucional */}
            {post.is_official && (
              <Badge accent="gold" icon={BadgeCheck} title="Publicación oficial de la institución">
                Oficial
              </Badge>
            )}
          </div>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-gray-500">
            <span>{post.author.role}</span>
            <span aria-hidden="true">·</span>
            <time dateTime={post.created_at} title={formatDateTime(post.created_at)}>
              {timeAgo(post.created_at)}
            </time>
            {/* En un grupo el nivel no se usa: lo ven los miembros del grupo */}
            {!post.group && (
              <>
                <span aria-hidden="true">·</span>
                <span title={levelLabel} className="inline-flex items-center">
                  <LevelIcon className="size-3.5" aria-hidden="true" />
                  <span className="sr-only">Visibilidad: {levelLabel}</span>
                </span>
              </>
            )}
            {post.is_edited && <span className="italic">(editado)</span>}
          </p>
        </div>
        {/* Menú "⋯" con las acciones permitidas (DropdownMenu no se pinta si no hay ninguna) */}
        {!editing && !moderationView && (
          <DropdownMenu
            label="Opciones de la publicación"
            items={[
              canEdit && { label: 'Editar', icon: Pencil, onClick: () => setEditing(true) },
              canDelete && { label: 'Eliminar', icon: Trash2, onClick: () => setConfirmingDelete(true), danger: true },
              canReport(user, post) && { label: 'Reportar', icon: Flag, onClick: () => setReporting(true) },
            ]}
          />
        )}
      </header>

      {/* space-y-3 solo separa los elementos que existen: si no hay texto, las imágenes quedan pegadas al encabezado */}
      <div className="space-y-3 px-4 pt-3 pb-3 sm:px-5">
        {editing ? (
          <PostComposer
            initialContent={post.content ?? ''}
            initialLevel={post.level}
            showLevel={!post.group}
            hasImages={images.length > 0}
            submitLabel="Guardar"
            submittingLabel="Guardando..."
            onSubmit={handleUpdate}
            onCancel={() => setEditing(false)}
          />
        ) : (
          // whitespace-pre-wrap respeta los saltos de línea; break-words evita que un link largo rompa el diseño
          post.content && <p className="text-[15px] leading-relaxed break-words whitespace-pre-wrap text-gray-800">{post.content}</p>
        )}
        <PostImages images={images} />
      </div>

      <footer className="flex items-center gap-1 border-t border-line px-2 py-1.5 sm:px-3">
        <button
          type="button"
          onClick={handleLike}
          disabled={readOnly}
          title={
            moderationView
              ? 'Vista de moderación: solo lectura'
              : readOnly
                ? 'Solo los miembros del grupo pueden reaccionar'
                : undefined
          }
          aria-pressed={post.liked_by_me}
          aria-label={post.liked_by_me ? 'Quitar me gusta' : 'Me gusta'}
          className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium tabular-nums transition-colors duration-150 disabled:cursor-not-allowed disabled:hover:bg-transparent ${
            post.liked_by_me ? 'bg-red-500/10 text-red-400 hover:bg-red-500/15' : 'text-gray-500 hover:bg-white/[0.05] hover:text-gray-800'
          }`}
        >
          <Heart
            className={`size-[18px] transition-transform active:scale-125 ${post.liked_by_me ? 'fill-current' : ''}`}
            aria-hidden="true"
          />
          {post.likes_count}
        </button>
        <button
          type="button"
          onClick={() => setShowComments((prev) => !prev)}
          disabled={moderationView}
          aria-expanded={showComments}
          aria-label="Comentarios"
          className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium tabular-nums transition-colors duration-150 disabled:cursor-not-allowed disabled:hover:bg-transparent ${
            showComments ? 'bg-primary/10 text-link' : 'text-gray-500 hover:bg-white/[0.05] hover:text-gray-800'
          }`}
        >
          <MessageCircle className="size-[18px]" aria-hidden="true" />
          {post.comments_count}
        </button>
        {likeError && <p className="ml-2 text-xs text-red-600">{likeError}</p>}
      </footer>

      {showComments && (
        <CommentSection
          targetId={post.id}
          api={postCommentsApi}
          canDelete={(comment) => canDeleteComment(user, comment, post)}
          ownerId={post.author.id}
          reportType={REPORT_TARGETS.COMMENT}
          onCountChange={handleCommentsCount}
          readOnly={readOnly}
        />
      )}

      {/* Si la borra un Administrador o un admin del grupo (no el autor), pide el motivo y el autor recibe un aviso */}
      <DeleteContentDialog
        open={confirmingDelete}
        moderating={isModeratorDelete(user, post.author.id)}
        title="¿Eliminar publicación?"
        message="También se borrarán sus likes y comentarios. Esta acción no se puede deshacer."
        onConfirm={(moderation) => onDelete(post.id, moderation)}
        onClose={() => setConfirmingDelete(false)}
      />
      <ReportDialog
        open={reporting}
        targetType={REPORT_TARGETS.POST}
        targetId={post.id}
        onClose={() => setReporting(false)}
      />
    </article>
  )
}

export default PostCard
