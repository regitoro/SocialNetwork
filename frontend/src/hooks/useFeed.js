import { useCallback, useEffect, useRef, useState } from 'react'
import * as postsApi from '../api/posts.js'
import { getErrorMessage } from '../api/axios.js'

// Todo el estado de una lista de posts: posts, cursor, carga, errores y acciones.
// Sirve para cualquier lista paginada por cursor; solo cambian las funciones que traen cada página y que publican:
// - Feed general:   useFeed(postsApi.getFeed, { filter, accepts })  (ver Feed: filtros Todos, Amigos y Oficial)
// - Perfil:         useFeed(useCallback((opts) => usersApi.getUserPosts(username, opts), [username]))
// - Grupo:          useFeed(fetchGroupPosts, { create: createGroupPost })  (ver GroupPage)
// fetchPage({ cursor, filter, signal }) → Promise<{ posts, nextCursor }>. Debe ser estable (useCallback o una
// función importada): si cambia, se vuelve a pedir la primera página. signal: AbortSignal de la petición.
// Opciones:
// - create(data, options) → Promise<post>: cómo se publica (por defecto, en el feed general).
// - filter: se manda a fetchPage. Al cambiarlo se reinicia el cursor y se cancela la petición anterior (con
//   AbortController), para que no se mezclen páginas de dos filtros si se cambia rápido. Los posts anteriores se
//   quedan en pantalla (refreshing = true; PostList los atenúa) hasta que llega la primera página del filtro nuevo,
//   que los reemplaza: así la lista no parpadea vacía ni con skeletons.
// - accepts(post) → boolean: si un post recién publicado entra en la lista (por defecto, siempre). Si no, no se
//   agrega (la página decide si avisa).
const acceptAll = () => true

export function useFeed(fetchPage, { create = postsApi.createPost, filter, accepts = acceptAll } = {}) {
  const [posts, setPosts] = useState([])
  const [nextCursor, setNextCursor] = useState(null)
  const [hasMore, setHasMore] = useState(true)
  const [loading, setLoading] = useState(true) // la primera página se pide al montar
  const [error, setError] = useState('')
  // true mientras se pide la primera página de otra lista y todavía se ven los posts de la anterior
  const [stale, setStale] = useState(false)

  // Evita pedir la misma página dos veces (el scroll puede disparar varias veces seguidas)
  const loadingRef = useRef(true)
  // AbortController de la petición en curso: se cancela si se pide otra lista (otro filtro) o al salir
  const requestRef = useRef(null)
  // postId → número de la última petición de like (para ignorar respuestas viejas)
  const likeRequestsRef = useRef({})

  // Cambia algunos campos de un post sin tocar los demás
  const patchPost = useCallback((id, changes) => {
    setPosts((prev) => prev.map((post) => (post.id === id ? { ...post, ...changes } : post)))
  }, [])

  // Pide una página (cancelando la anterior, si seguía en curso). La agrega al final sin repetir posts y guarda el
  // cursor para la siguiente. Las respuestas de una petición cancelada se ignoran.
  const request = useCallback(
    (cursor) => {
      requestRef.current?.abort()
      const controller = new AbortController()
      requestRef.current = controller
      loadingRef.current = true

      fetchPage({ cursor, filter, signal: controller.signal }).then(
        (data) => {
          if (controller.signal.aborted) return
          // Primera página (sin cursor): reemplaza lo que hubiera (los posts de la lista anterior).
          // Las siguientes se agregan al final sin repetir.
          setPosts((prev) => {
            if (cursor === undefined) return data.posts
            const known = new Set(prev.map((post) => post.id))
            return [...prev, ...data.posts.filter((post) => !known.has(post.id))]
          })
          setStale(false)
          setNextCursor(data.nextCursor)
          setHasMore(data.nextCursor !== null) // null = ya no hay más
          loadingRef.current = false
          setLoading(false)
        },
        (err) => {
          if (controller.signal.aborted || err.code === 'ERR_CANCELED') return
          if (cursor === undefined) setPosts([]) // no se dejan los posts de otra lista junto al error
          setStale(false)
          setError(getErrorMessage(err))
          loadingRef.current = false
          setLoading(false)
        },
      )
    },
    [fetchPage, filter],
  )

  // Si cambia la lista (otro filtro u otra fetchPage), se reinicia durante el render (patrón de React para "reiniciar
  // el estado cuando cambia una prop"). Los posts NO se vacían: se marcan como viejos (stale) y se ven atenuados
  // hasta que llega la primera página nueva, que los reemplaza.
  const [list, setList] = useState({ fetchPage, filter })
  if (list.fetchPage !== fetchPage || list.filter !== filter) {
    setList({ fetchPage, filter })
    setStale(posts.length > 0)
    setNextCursor(null)
    setHasMore(true)
    setError('')
    setLoading(true)
  }

  // Primera página al entrar y cada vez que cambia la lista. Las siguientes las pide el scroll infinito.
  // Al cambiar de lista o salir se cancela la petición en curso.
  useEffect(() => {
    request(undefined)
    return () => requestRef.current?.abort()
  }, [request])

  // Siguiente página: posts con id menor al cursor. También sirve para "Reintentar".
  const loadMore = useCallback(() => {
    if (loadingRef.current || !hasMore) return
    setLoading(true)
    setError('')
    request(nextCursor ?? undefined)
  }, [request, nextCursor, hasMore])

  // --- Acciones (lanzan el error para que el componente lo muestre) ---

  // data: { content, level_id?, files? }; options: { onUploadProgress } (ver api/posts.js)
  const createPost = useCallback(
    async (data, options) => {
      const post = await create(data, options)
      if (accepts(post)) setPosts((prev) => [post, ...prev]) // el más nuevo va arriba
      return post
    },
    [create, accepts],
  )

  const updatePost = useCallback(
    async (id, changes) => {
      const post = await postsApi.updatePost(id, changes)
      patchPost(id, post)
      return post
    },
    [patchPost],
  )

  // moderation (opcional): { reason_category, message } cuando lo borra un moderador (ver DeleteContentDialog)
  const deletePost = useCallback(async (id, moderation) => {
    await postsApi.deletePost(id, moderation)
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
    refreshing: stale && loading, // se ven los posts de la lista anterior mientras llega la nueva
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
