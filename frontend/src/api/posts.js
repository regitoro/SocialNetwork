import api from './axios.js'
import { moderationBody } from './moderation.js'

// Una función por endpoint de /api/posts. Cada una devuelve el JSON del backend ya "desempacado".

// Solo los niveles que puede usar tu rol → { levels: [{ id, name }], default_level }
export async function getLevels() {
  const { data } = await api.get('/posts/levels')
  return data
}

// → { posts, nextCursor }  (nextCursor = null cuando ya no hay más)
// filter (opcional): FEED_FILTERS (constants/posts.js); sin él, "Todos".
// signal (opcional): AbortSignal para cancelar la petición si se cambia de filtro antes de que responda.
export async function getFeed({ cursor, limit, filter, signal } = {}) {
  const { data } = await api.get('/posts', { params: { cursor, limit, filter }, signal })
  return data
}

// data: { content, level_id?, files? } → post
// Se envía como multipart/form-data. No se pone el header Content-Type a mano: el navegador lo pone
// con el "boundary" que separa cada campo.
// onUploadProgress (opcional): recibe el progreso de la subida (para mostrar "Subiendo 45%").
export async function createPost({ content, level_id, files = [] }, { onUploadProgress } = {}) {
  const form = new FormData()
  if (content) form.append('content', content)
  if (level_id) form.append('level_id', String(level_id))
  files.forEach((file) => form.append('images', file))

  const { data } = await api.post('/posts', form, { onUploadProgress })
  return data.post
}

// changes: { content?, level_id? } → post actualizado
export async function updatePost(id, changes) {
  const { data } = await api.patch(`/posts/${id}`, changes)
  return data.post
}

// moderation (opcional): { reason_category, message } cuando lo borra un moderador que no es el autor
export async function deletePost(id, moderation) {
  await api.delete(`/posts/${id}`, moderationBody(moderation))
}

// → { liked, likes_count }
export async function toggleLike(id) {
  const { data } = await api.post(`/posts/${id}/like`)
  return data
}

// Comentarios raíz del más antiguo al más nuevo, cada uno con replies_count y sus 2 primeras respuestas
// → { comments, nextCursor }
export async function getComments(postId, { cursor, limit } = {}) {
  const { data } = await api.get(`/posts/${postId}/comments`, { params: { cursor, limit } })
  return data
}

// → { comment, comments_count }
// parentId (opcional): comentario al que respondes (raíz o respuesta; el backend lo guarda en el hilo de la raíz)
export async function addComment(postId, content, parentId) {
  const { data } = await api.post(`/posts/${postId}/comments`, { content, ...(parentId && { parent_id: parentId }) })
  return data
}

// Más respuestas de un comentario raíz (id > cursor) → { replies, nextCursor }
export async function getReplies(commentId, { cursor, limit } = {}) {
  const { data } = await api.get(`/posts/comments/${commentId}/replies`, { params: { cursor, limit } })
  return data
}

// → { comments_count }
// moderation (opcional): { reason_category, message } cuando lo borra un moderador que no es el autor
export async function deleteComment(commentId, moderation) {
  const { data } = await api.delete(`/posts/comments/${commentId}`, moderationBody(moderation))
  return data
}

// Una publicación (404 si no existe o no tienes permiso para verla) → post
export async function getPost(id) {
  const { data } = await api.get(`/posts/${id}`)
  return data.post
}

// Las funciones de los comentarios con la forma que pide CommentSection
export const postCommentsApi = { list: getComments, add: addComment, replies: getReplies, remove: deleteComment }
