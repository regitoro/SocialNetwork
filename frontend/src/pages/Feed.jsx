import { MessagesSquare, RefreshCw } from 'lucide-react'
import { useFeed } from '../hooks/useFeed.js'
import { useInfiniteScroll } from '../hooks/useInfiniteScroll.js'
import PageHeader from '../components/PageHeader.jsx'
import PostComposer from '../components/posts/PostComposer.jsx'
import PostCard from '../components/posts/PostCard.jsx'
import PostSkeleton from '../components/posts/PostSkeleton.jsx'

// Feed general: composer arriba y publicaciones debajo con scroll infinito.
// Toda la lógica vive en useFeed; aquí solo se decide qué pintar.
function Feed() {
  const feed = useFeed()

  // El scroll solo pide más si hay más páginas, no está cargando y no hubo error
  const sentinelRef = useInfiniteScroll(feed.loadMore, {
    enabled: feed.hasMore && !feed.loading && !feed.error,
  })

  const isFirstLoad = feed.loading && feed.posts.length === 0

  return (
    <>
      <PageHeader title="Feed" />
      <PostComposer onSubmit={feed.createPost} />

      <div className="mt-6 space-y-4">
        {feed.posts.map((post) => (
          <PostCard
            key={post.id}
            post={post}
            onLike={feed.toggleLike}
            onUpdate={feed.updatePost}
            onDelete={feed.deletePost}
            onCommentsCountChange={feed.setCommentsCount}
          />
        ))}

        {/* Al entrar se ven 3 tarjetas de carga; al pedir más páginas, solo 1 */}
        {feed.loading &&
          Array.from({ length: isFirstLoad ? 3 : 1 }, (_, index) => <PostSkeleton key={index} />)}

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
              className="flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-red-700 shadow-sm hover:bg-red-100"
            >
              <RefreshCw className="size-4" aria-hidden="true" />
              Reintentar
            </button>
          </div>
        )}

        {feed.isEmpty && (
          <div className="flex flex-col items-center rounded-xl border border-dashed border-gray-300 bg-white px-6 py-12 text-center">
            <MessagesSquare className="size-10 text-gray-400" aria-hidden="true" />
            <p className="mt-3 font-semibold text-gray-900">Aún no hay publicaciones</p>
            <p className="mt-1 text-sm text-gray-500">Sé el primero en compartir algo con tu comunidad.</p>
          </div>
        )}

        {!feed.hasMore && feed.posts.length > 0 && (
          <p className="py-4 text-center text-sm text-gray-400">Ya viste todas las publicaciones</p>
        )}

        {/* Centinela: cuando entra en pantalla se pide la siguiente página */}
        <div ref={sentinelRef} aria-hidden="true" />
      </div>
    </>
  )
}

export default Feed
