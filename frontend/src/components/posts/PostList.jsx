import { MessagesSquare, RefreshCw } from 'lucide-react'
import { useInfiniteScroll } from '../../hooks/useInfiniteScroll.js'
import PostCard from './PostCard.jsx'
import PostSkeleton from './PostSkeleton.jsx'
import DelayedSkeleton from '../ui/DelayedSkeleton.jsx'
import Button from '../ui/Button.jsx'
import { buttonClasses } from '../ui/buttonStyles.js'
import EmptyState from '../ui/EmptyState.jsx'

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
  // Al cambiar de filtro se siguen viendo los posts anteriores, atenuados y sin poder tocarse, hasta que llegan los
  // nuevos (ver useFeed); así no hay un instante con la lista vacía o con skeletons.
  const EmptyIcon = empty.icon ?? DEFAULT_EMPTY.icon
  const ActionIcon = empty.action?.icon

  const handleDelete = async (id, moderation) => {
    await feed.deletePost(id, moderation)
    onDeleted?.(id)
  }

  return (
    <div className="space-y-4">
      <div
        className={`space-y-4 transition-opacity duration-200 ${feed.refreshing ? 'pointer-events-none opacity-50 delay-150' : ''}`}
        aria-busy={feed.refreshing}
      >
        {feed.posts.map((post) => (
          // Cada tarjeta entra con un fade corto (también las de las páginas siguientes)
          <div key={post.id} className="motion-safe:animate-fade-in">
            <PostCard
              post={post}
              onLike={feed.toggleLike}
              onUpdate={feed.updatePost}
              onDelete={handleDelete}
              onCommentsCountChange={feed.setCommentsCount}
              {...cardProps}
            />
          </div>
        ))}
      </div>

      {/* Al entrar, 3 tarjetas de carga; al pedir más páginas, solo 1. DelayedSkeleton: solo se ven si la carga tarda
          (si los datos llegan rápido no parpadean). Mientras se cambia de filtro no hay skeletons (ver arriba). */}
      {feed.loading && !feed.refreshing && (
        <DelayedSkeleton className="space-y-4">
          {Array.from({ length: isFirstLoad ? 3 : 1 }, (_, index) => <PostSkeleton key={index} />)}
        </DelayedSkeleton>
      )}

      {feed.error && (
        <div
          role="alert"
          className="flex flex-col items-center gap-3 rounded-[var(--radius-card)] border border-red-500/25 bg-surface p-6 text-center"
        >
          <p className="text-sm text-red-700">
            {feed.posts.length === 0
              ? `No se pudieron cargar las publicaciones. ${feed.error}`
              : `No se pudieron cargar más publicaciones. ${feed.error}`}
          </p>
          <button
            type="button"
            onClick={feed.loadMore}
            className={buttonClasses({ variant: 'secondary', size: 'sm' })}
          >
            <RefreshCw className="size-4" aria-hidden="true" />
            Reintentar
          </button>
        </div>
      )}

      {feed.isEmpty && (
        <EmptyState
          icon={EmptyIcon}
          title={empty.title}
          text={empty.text}
          action={
            empty.action && (
              <Button icon={ActionIcon} onClick={empty.action.onClick}>
                {empty.action.label}
              </Button>
            )
          }
        />
      )}

      {!feed.hasMore && feed.posts.length > 0 && (
        <p className="py-6 text-center text-sm text-gray-500">Ya viste todas las publicaciones</p>
      )}

      {/* Centinela: cuando entra en pantalla se pide la siguiente página */}
      <div ref={sentinelRef} aria-hidden="true" />
    </div>
  )
}

export default PostList
