import { MessagesSquare, RefreshCw } from 'lucide-react'
import { useInfiniteScroll } from '../../hooks/useInfiniteScroll.js'
import PostCard from './PostCard.jsx'
import PostSkeleton from './PostSkeleton.jsx'

// Lista de posts con scroll infinito, tarjetas de carga, error con "Reintentar" y estado vacío.
// La usan el feed y el perfil. feed: lo que devuelve useFeed(...).
// empty (opcional): { icon, title, text?, action? } para el mensaje cuando no hay publicaciones.
//   action: { label, icon?, onClick } → botón debajo del mensaje (ej. "Buscar personas" en el Feed).
// onDeleted (opcional): se llama después de borrar un post (ej. el perfil baja su contador).
// cardProps (opcional): props extra para cada PostCard (ej. en un grupo: showGroup y canModerate).
const DEFAULT_EMPTY = {
  icon: MessagesSquare,
  title: 'Aún no hay publicaciones',
  text: 'Sé el primero en compartir algo con tu comunidad.',
}

function PostList({ feed, empty = DEFAULT_EMPTY, onDeleted, cardProps }) {
  // El scroll solo pide más si hay más páginas, no está cargando y no hubo error
  const sentinelRef = useInfiniteScroll(feed.loadMore, {
    enabled: feed.hasMore && !feed.loading && !feed.error,
  })

  const isFirstLoad = feed.loading && feed.posts.length === 0
  const EmptyIcon = empty.icon ?? DEFAULT_EMPTY.icon
  const ActionIcon = empty.action?.icon

  const handleDelete = async (id) => {
    await feed.deletePost(id)
    onDeleted?.(id)
  }

  return (
    <div className="space-y-4">
      {feed.posts.map((post) => (
        <PostCard
          key={post.id}
          post={post}
          onLike={feed.toggleLike}
          onUpdate={feed.updatePost}
          onDelete={handleDelete}
          onCommentsCountChange={feed.setCommentsCount}
          {...cardProps}
        />
      ))}

      {/* Al entrar se ven 3 tarjetas de carga; al pedir más páginas, solo 1 */}
      {feed.loading && Array.from({ length: isFirstLoad ? 3 : 1 }, (_, index) => <PostSkeleton key={index} />)}

      {feed.error && (
        <div
          role="alert"
          className="flex flex-col items-center gap-3 rounded-xl border border-red-200 bg-red-50 p-6 text-center"
        >
          <p className="text-sm text-red-700">
            {feed.posts.length === 0
              ? `No se pudieron cargar las publicaciones. ${feed.error}`
              : `No se pudieron cargar más publicaciones. ${feed.error}`}
          </p>
          <button
            type="button"
            onClick={feed.loadMore}
            className="flex items-center gap-2 rounded-lg bg-surface px-4 py-2 text-sm font-semibold text-red-700 shadow-sm hover:bg-red-100"
          >
            <RefreshCw className="size-4" aria-hidden="true" />
            Reintentar
          </button>
        </div>
      )}

      {feed.isEmpty && (
        <div className="flex flex-col items-center rounded-xl border border-dashed border-gray-300 bg-surface px-6 py-12 text-center">
          <EmptyIcon className="size-10 text-gray-400" aria-hidden="true" />
          <p className="mt-3 font-semibold text-gray-900">{empty.title}</p>
          {empty.text && <p className="mt-1 text-sm text-gray-500">{empty.text}</p>}
          {empty.action && (
            <button
              type="button"
              onClick={empty.action.onClick}
              className="mt-4 flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-dark"
            >
              {ActionIcon && <ActionIcon className="size-4" aria-hidden="true" />}
              {empty.action.label}
            </button>
          )}
        </div>
      )}

      {!feed.hasMore && feed.posts.length > 0 && (
        <p className="py-4 text-center text-sm text-gray-400">Ya viste todas las publicaciones</p>
      )}

      {/* Centinela: cuando entra en pantalla se pide la siguiente página */}
      <div ref={sentinelRef} aria-hidden="true" />
    </div>
  )
}

export default PostList
