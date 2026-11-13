import api from './axios.js'

// Una función por endpoint de /api/posts. Cada una devuelve el JSON del backend ya "desempacado".

// Solo los niveles que puede usar tu rol → { levels: [{ id, name }], default_level }
export async function getLevels() {
  const { data } = await api.get('/posts/levels')
  return data
}

// → { posts, nextCursor }  (nextCursor = null cuando ya no hay más)
export async function getFeed({ cursor, limit } = {}) {
  const { data } = await api.get('/posts', { params: { cursor, limit } })
  return data
}

// data: { content, level_id? } → post
export async function createPost(data) {
  const { data: response } = await api.post('/posts', data)
  return response.post
}

// changes: { content?, level_id? } → post actualizado
export async function updatePost(id, changes) {
  const { data } = await api.patch(`/posts/${id}`, changes)
  return data.post
}

export async function deletePost(id) {
  await api.delete(`/posts/${id}`)
}

// → { liked, likes_count }
export async function toggleLike(id) {
  const { data } = await api.post(`/posts/${id}/like`)
  return data
}

// → { comments, nextCursor }  (del más antiguo al más nuevo)
export async function getComments(postId, { cursor, limit } = {}) {
  const { data } = await api.get(`/posts/${postId}/comments`, { params: { cursor, limit } })
  return data
}

// → { comment, comments_count }
export async function addComment(postId, content) {
  const { data } = await api.post(`/posts/${postId}/comments`, { content })
  return data
}

// → { comments_count }
export async function deleteComment(commentId) {
  const { data } = await api.delete(`/posts/comments/${commentId}`)
  return data
}
