import { useCallback, useEffect, useRef, useState } from 'react'
import * as postsApi from '../api/posts.js'
import { getErrorMessage } from '../api/axios.js'

// Todo el estado de una lista de posts: posts, cursor, carga, errores y acciones.
// Sirve para cualquier lista paginada por cursor; solo cambian las funciones que traen cada página y que publican:
// - Feed general:   useFeed(postsApi.getFeed)
// - Perfil:         useFeed(useCallback((opts) => usersApi.getUserPosts(username, opts), [username]))
// - Grupo:          useFeed(fetchGroupPosts, { create: createGroupPost })  (ver GroupPage)
// fetchPage({ cursor }) → Promise<{ posts, nextCursor }>. Debe ser estable (useCallback o una función
// importada): si cambia, se vuelve a pedir la primera página.
// create(data, options) (opcional) → Promise<post>: cómo se publica (por defecto, en el feed general).
export function useFeed(fetchPage, { create = postsApi.createPost } = {}) {
  const [posts, setPosts] = useState([])
  const [nextCursor, setNextCursor] = useState(null)
  const [hasMore, setHasMore] = useState(true)
  const [loading, setLoading] = useState(true) // la primera página se pide al montar
  const [error, setError] = useState('')

  // Evita pedir la misma página dos veces (el scroll puede disparar varias veces seguidas)
  const loadingRef = useRef(true)
  // postId → número de la última petición de like (para ignorar respuestas viejas)
  const likeRequestsRef = useRef({})

  // Cambia algunos campos de un post sin tocar los demás
  const patchPost = useCallback((id, changes) => {
    setPosts((prev) => prev.map((post) => (post.id === id ? { ...post, ...changes } : post)))
  }, [])

  // Agrega una página recibida al final (sin repetir posts) y guarda el cursor para la siguiente
  const applyPage = useCallback((data) => {
    setPosts((prev) => {
      const known = new Set(prev.map((post) => post.id))
      return [...prev, ...data.posts.filter((post) => !known.has(post.id))]
    })
    setNextCursor(data.nextCursor)
    setHasMore(data.nextCursor !== null) // null = ya no hay más
    loadingRef.current = false
    setLoading(false)
  }, [])

  const applyError = useCallback((err) => {
    setError(getErrorMessage(err))
    loadingRef.current = false
    setLoading(false)
  }, [])

  // Primera página al entrar (loading ya empieza en true). Las siguientes las pide el scroll infinito.
  // cancelled: si se sale del feed antes de que responda, se ignora la respuesta.
  useEffect(() => {
    let cancelled = false
    loadingRef.current = true
    fetchPage({}).then(
      (data) => !cancelled && applyPage(data),
      (err) => !cancelled && applyError(err),
    )
    return () => {
      cancelled = true
    }
  }, [fetchPage, applyPage, applyError])

  // Siguiente página: posts con id menor al cursor. También sirve para "Reintentar".
  const loadMore = useCallback(() => {
    if (loadingRef.current || !hasMore) return
    loadingRef.current = true
    setLoading(true)
    setError('')
    fetchPage({ cursor: nextCursor ?? undefined }).then(applyPage, applyError)
  }, [fetchPage, nextCursor, hasMore, applyPage, applyError])

  // --- Acciones (lanzan el error para que el componente lo muestre) ---

  // data: { content, level_id?, files? }; options: { onUploadProgress } (ver api/posts.js)
  const createPost = useCallback(
    async (data, options) => {
      const post = await create(data, options)
      setPosts((prev) => [post, ...prev]) // el más nuevo va arriba
      return post
    },
    [create],
  )

  const updatePost = useCallback(
    async (id, changes) => {
      const post = await postsApi.updatePost(id, changes)
      patchPost(id, post)
      return post
    },
    [patchPost],
  )

  const deletePost = useCallback(async (id) => {
    await postsApi.deletePost(id)
    setPosts((prev) => prev.filter((post) => post.id !== id))
  }, [])

  // Like optimista: se pinta el cambio al instante y luego se confirma (o revierte) con el servidor.
  // Recibe el post tal como se ve en pantalla en el momento del clic.
  const toggleLike = useCallback(
    async (post) => {
      const requestId = (likeRequestsRef.current[post.id] ?? 0) + 1
      likeRequestsRef.current[post.id] = requestId
      // Con clics rápidos solo cuenta la respuesta del último clic
      const isLatest = () => likeRequestsRef.current[post.id] === requestId

      const liked = !post.liked_by_me
      patchPost(post.id, {
        liked_by_me: liked,
        likes_count: post.likes_count + (liked ? 1 : -1),
      })

      try {
        const result = await postsApi.toggleLike(post.id)
        // El servidor manda el valor real (por si otros usuarios dieron like mientras tanto)
        if (isLatest()) patchPost(post.id, { liked_by_me: result.liked, likes_count: result.likes_count })
      } catch (err) {
        // Falló: se regresa a como estaba antes del clic
        if (isLatest()) {
          patchPost(post.id, { liked_by_me: post.liked_by_me, likes_count: post.likes_count })
        }
        throw err
      }
    },
    [patchPost],
  )

  // CommentSection avisa el total real que devolvió el servidor
  const setCommentsCount = useCallback(
    (id, count) => patchPost(id, { comments_count: count }),
    [patchPost],
  )

  return {
    posts,
    loading,
    error,
    hasMore,
    isEmpty: !loading && !error && !hasMore && posts.length === 0,
    loadMore, // también sirve para "Reintentar"
    createPost,
    updatePost,
    deletePost,
    toggleLike,
    setCommentsCount,
  }
}
