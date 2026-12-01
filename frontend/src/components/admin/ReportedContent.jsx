import { useEffect, useState } from 'react'
import { EyeOff, Lock, ShieldAlert, Tag, UsersRound } from 'lucide-react'
import * as adminApi from '../../api/admin.js'
import { REPORT_TARGETS } from '../../constants/reports.js'
import { formatPrice } from '../../utils/formatPrice.js'
import { formatDateTime, timeAgo } from '../../utils/timeAgo.js'
import PostCard from '../posts/PostCard.jsx'
import Avatar from '../ui/Avatar.jsx'
import ImageCarousel from '../ui/ImageCarousel.jsx'
import UserName from '../ui/UserName.jsx'
import { DeletedBadge } from './ReportBadges.jsx'

// "Contenido reportado" del detalle de un reporte: el contenido ACTUAL y completo (GET /admin/reports/:id/content),
// con los mismos componentes de la app y en solo lectura. El backend lo devuelve aunque las reglas de visibilidad no
// dejen verlo (p. ej. un post de nivel Amigos de una cuenta privada), pero solo lo reportado: un mensaje sin su
// conversación y un perfil sin sus publicaciones. Si ya se borró, muestra la copia de texto del reporte.

const noop = () => {}

const BOX = 'rounded-[var(--radius-card)] border border-line bg-surface p-4'

// Copia de texto guardada al reportar
function Snapshot({ text }) {
  return (
    <p className="max-h-60 overflow-y-auto rounded-lg border border-line bg-gray-50 p-3 text-sm break-words whitespace-pre-wrap text-gray-800">
      {text || <span className="text-gray-400 italic">Sin texto</span>}
    </p>
  )
}

// Publicación con PostCard en modo moderación (sin menú, sin like ni comentarios)
function ModerationPost({ post }) {
  return (
    <PostCard
      post={post}
      onLike={noop}
      onUpdate={noop}
      onDelete={noop}
      onCommentsCountChange={noop}
      moderationView
    />
  )
}

// Un comentario o una pregunta (autor, fecha y texto)
function CommentBox({ comment, label }) {
  return (
    <div className={`${BOX} border-red-300`}>
      <p className="mb-2 text-xs font-semibold text-red-700">{label}</p>
      <div className="flex items-start gap-3">
        <Avatar name={comment.author.full_name || comment.author.username} src={comment.author.avatar_url} size="sm" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2">
            <UserName user={comment.author} />
            <time dateTime={comment.created_at} title={formatDateTime(comment.created_at)} className="text-xs text-gray-500">
              {timeAgo(comment.created_at)}
            </time>
          </div>
          <p className="mt-1 text-sm break-words whitespace-pre-wrap text-gray-800">{comment.content}</p>
        </div>
      </div>
    </div>
  )
}

// Producto resumido: galería, precio, estado, categoría, descripción y vendedor
function ProductSummary({ product }) {
  return (
    <div className={`${BOX} space-y-3`}>
      {product.images.length > 0 && (
        <div className="overflow-hidden rounded-lg">
          <ImageCarousel images={product.images} alt={`Foto de ${product.title}`} fit="contain" ratio={4 / 3}>
            {!product.is_available && (
              <span className="absolute top-3 left-3 rounded-full bg-black/70 px-2.5 py-1 text-xs font-semibold text-white">
                Vendido
              </span>
            )}
          </ImageCarousel>
        </div>
      )}
      <div>
        <p className="text-xl font-semibold text-gray-900">{formatPrice(product.price)}</p>
        <h4 className="text-base font-semibold break-words text-gray-900">{product.title}</h4>
        <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-gray-500">
          {product.category && (
            <span className="inline-flex items-center gap-1">
              <Tag className="size-3.5" aria-hidden="true" />
              {product.category.name}
            </span>
          )}
          <span aria-hidden="true">·</span>
          <span>{product.is_available ? 'Disponible' : 'Vendido'}</span>
          <span aria-hidden="true">·</span>
          <time dateTime={product.created_at}>{timeAgo(product.created_at)}</time>
          {product.is_edited && <span className="italic">(editado)</span>}
        </p>
      </div>
      {product.description && (
        <p className="text-sm break-words whitespace-pre-wrap text-gray-800">{product.description}</p>
      )}
      <div className="flex items-center gap-2 border-t border-line pt-3">
        <Avatar name={product.seller.full_name || product.seller.username} src={product.seller.avatar_url} size="sm" />
        <div className="min-w-0">
          <UserName user={product.seller} layout="stacked" />
        </div>
        {product.seller_is_active === false && <SuspendedTag />}
      </div>
    </div>
  )
}

function SuspendedTag() {
  return <span className="ml-auto rounded-full bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-700">Suspendido</span>
}

// Perfil del usuario reportado, sin sus publicaciones
function UserSummary({ user }) {
  return (
    <div className={`${BOX} flex items-start gap-4`}>
      <Avatar name={user.full_name || user.username} src={user.avatar_url} size="lg" />
      <div className="min-w-0 flex-1 space-y-1">
        <UserName user={user} layout="stacked" />
        <p className="flex flex-wrap items-center gap-x-2 text-xs text-gray-500">
          <span>{user.role}</span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1">
            {user.is_private ? <Lock className="size-3.5" aria-hidden="true" /> : null}
            {user.is_private ? 'Cuenta privada' : 'Cuenta pública'}
          </span>
          {!user.is_active && <SuspendedTag />}
        </p>
        <p className="pt-1 text-sm break-words whitespace-pre-wrap text-gray-800">
          {user.bio || <span className="text-gray-400 italic">Sin bio</span>}
        </p>
        <p className="text-xs text-gray-500">Sus publicaciones no se muestran aquí.</p>
      </div>
    </div>
  )
}

// Un solo mensaje (privado o de grupo), nunca la conversación
function MessageSummary({ message }) {
  return (
    <div className={`${BOX} space-y-2`}>
      {message.group && (
        <p className="flex items-center gap-1 text-xs text-gray-500">
          <UsersRound className="size-3.5" aria-hidden="true" />
          Chat del grupo <span className="font-semibold text-gray-700">{message.group.name}</span>
        </p>
      )}
      <div className="flex items-start gap-3">
        {message.sender && (
          <Avatar name={message.sender.full_name || message.sender.username} src={message.sender.avatar_url} size="sm" />
        )}
        <div className="min-w-0">
          {message.sender && <UserName user={message.sender} />}
          <p className="mt-1 w-fit max-w-full rounded-2xl rounded-tl-sm bg-gray-100 px-3 py-2 text-sm break-words whitespace-pre-wrap text-gray-900">
            {message.content}
          </p>
          <time dateTime={message.created_at} className="mt-1 block text-xs text-gray-500">
            {formatDateTime(message.created_at)}
          </time>
        </div>
      </div>
      <p className="text-xs text-gray-500">Solo se muestra el mensaje reportado, no la conversación.</p>
    </div>
  )
}

function ContentBody({ content }) {
  switch (content.target_type) {
    case REPORT_TARGETS.POST:
      return <ModerationPost post={content.post} />
    case REPORT_TARGETS.COMMENT:
      return (
        <div className="space-y-3">
          <CommentBox comment={content.comment} label="Comentario reportado" />
          {content.post && (
            <>
              <p className="text-xs font-semibold text-gray-500">En esta publicación:</p>
              <ModerationPost post={content.post} />
            </>
          )}
        </div>
      )
    case REPORT_TARGETS.MARKETPLACE_POST:
      return <ProductSummary product={content.product} />
    case REPORT_TARGETS.MARKETPLACE_COMMENT:
      return (
        <div className="space-y-3">
          <CommentBox comment={content.comment} label="Pregunta reportada" />
          {content.product && (
            <>
              <p className="text-xs font-semibold text-gray-500">En este producto:</p>
              <ProductSummary product={content.product} />
            </>
          )}
        </div>
      )
    case REPORT_TARGETS.USER:
      return <UserSummary user={content.user} />
    case REPORT_TARGETS.MESSAGE:
    case REPORT_TARGETS.GROUP_MESSAGE:
      return <MessageSummary message={content.message} />
    default:
      return null
  }
}

// report: el reporte de la lista (para su id y su copia de texto mientras carga o si falla)
function ReportedContent({ report }) {
  // { reportId, content, error }: se guarda el id para no mostrar el contenido de otro reporte mientras carga
  const [state, setState] = useState({ reportId: null, content: null, error: '' })

  useEffect(() => {
    const controller = new AbortController()
    adminApi
      .getReportContent(report.id, { signal: controller.signal })
      .then((content) => setState({ reportId: report.id, content, error: '' }))
      .catch((error) => {
        if (controller.signal.aborted) return
        setState({
          reportId: report.id,
          content: null,
          error: error.response?.data?.message || 'No se pudo cargar el contenido.',
        })
      })
    return () => controller.abort()
  }, [report.id])

  const loaded = state.reportId === report.id
  const { content, error } = loaded ? state : { content: null, error: '' }

  return (
    <section>
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-gray-900">Contenido reportado</h3>
        {content && !content.exists && <DeletedBadge />}
      </div>

      {!loaded && <div className="h-32 animate-pulse rounded-[var(--radius-card)] bg-gray-100" aria-label="Cargando contenido" />}

      {error && (
        <>
          <p className="mb-2 text-sm text-red-600">{error} Se muestra la copia guardada al reportar.</p>
          <Snapshot text={report.target_snapshot} />
        </>
      )}

      {content && !content.exists && (
        <>
          <Snapshot text={content.target_snapshot ?? report.target_snapshot} />
          <p className="mt-1 flex items-center gap-1 text-xs text-gray-500">
            <EyeOff className="size-3.5" aria-hidden="true" />
            El contenido ya no existe: esta es la copia guardada al momento de reportar.
          </p>
        </>
      )}

      {content?.exists && (
        <>
          <p className="mb-3 flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-800">
            <ShieldAlert className="mt-px size-4 shrink-0" aria-hidden="true" />
            Estás viendo este contenido como moderador porque fue reportado.
          </p>
          <ContentBody content={content} />
          {report.target_snapshot && (
            <details className="mt-3 text-sm">
              <summary className="cursor-pointer text-xs font-semibold text-gray-500 hover:text-gray-700">
                Ver la copia guardada al reportar
              </summary>
              <div className="mt-2">
                <Snapshot text={report.target_snapshot} />
              </div>
            </details>
          )}
        </>
      )}
    </section>
  )
}

export default ReportedContent
