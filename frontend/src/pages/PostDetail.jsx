import { useCallback } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { FileQuestion, RefreshCw } from 'lucide-react'
import * as postsApi from '../api/posts.js'
import { useFeed } from '../hooks/useFeed.js'
import PageHeader from '../components/PageHeader.jsx'
import PostCard from '../components/posts/PostCard.jsx'
import PostSkeleton from '../components/posts/PostSkeleton.jsx'

// Página /posts/:id: una publicación con sus comentarios abiertos (a donde llevan las notificaciones).
// key={id}: al pasar de una publicación a otra (ej. desde la campana), todo empieza de cero.
function PostDetailPage() {
  const { id } = useParams()
  return <PostDetail key={id} id={id} />
}

function PostDetail({ id }) {
  const navigate = useNavigate()

  // Se reutiliza useFeed (likes optimistas, editar, borrar...) con una "lista" de un solo post.
  // 404 (no existe o no puedes verlo) y 400 (id inválido) → lista vacía → mensaje de "no existe".
  const fetchPost = useCallback(async () => {
    try {
      return { posts: [await postsApi.getPost(id)], nextCursor: null }
    } catch (err) {
      if ([400, 404].includes(err.response?.status)) return { posts: [], nextCursor: null }
      throw err
    }
  }, [id])
  const feed = useFeed(fetchPost)
  const post = feed.posts[0]

  // Después de borrarla ya no hay nada que ver aquí
  const handleDelete = async (postId, moderation) => {
    await feed.deletePost(postId, moderation)
    navigate('/feed', { replace: true })
  }

  return (
    <>
      <PageHeader title="Publicación" />

      {feed.loading && <PostSkeleton />}

      {post && (
        <PostCard
          post={post}
          initialShowComments
          onLike={feed.toggleLike}
          onUpdate={feed.updatePost}
          onDelete={handleDelete}
          onCommentsCountChange={feed.setCommentsCount}
        />
      )}

      {feed.error && (
        <div role="alert" className="flex flex-col items-center gap-3 rounded-[var(--radius-card)] border border-red-500/25 bg-surface p-6 text-center">
          <p className="text-sm text-red-700">No se pudo cargar la publicación. {feed.error}</p>
          <button
            type="button"
            onClick={feed.loadMore}
            className="flex h-8 items-center gap-1.5 rounded-[var(--radius-control)] bg-white/[0.06] px-3 text-[13px] font-semibold text-gray-900 transition-colors hover:bg-white/[0.1]"
          >
            <RefreshCw className="size-4" aria-hidden="true" />
            Reintentar
          </button>
        </div>
      )}

      {feed.isEmpty && (
        <div className="flex flex-col items-center rounded-[var(--radius-card)] border border-dashed border-line-strong bg-surface/60 px-6 py-14 text-center">
          <FileQuestion className="size-10 accent-solid" aria-hidden="true" />
          <p className="mt-3 font-semibold text-gray-900">
            Esta publicación no existe o no tienes permiso para verla
          </p>
          <Link to="/feed" className="mt-6 rounded-lg bg-primary px-4 py-2 font-semibold text-white hover:brightness-110">
            Volver al inicio
          </Link>
        </div>
      )}
    </>
  )
}

export default PostDetailPage
