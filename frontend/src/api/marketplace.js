import api from './axios.js'
import { moderationBody } from './moderation.js'

// Una función por endpoint de /api/marketplace.
// product: { id, title, description, price (número; 0 = gratis), is_free, is_available, category: { id, name },
//            images: [{ id, url }], seller: { id, username, role, avatar_url }, likes_count, comments_count,
//            liked_by_me, is_edited, created_at }
// comment: { id, marketplace_post_id, parent_id, content, mentions: [{ id, username }], author: { id, username, role, avatar_url },
//           created_at, replies_count?, replies? } (los dos últimos solo en las preguntas raíz)

// → [{ id, name }]
export async function getCategories() {
  const { data } = await api.get('/marketplace/categories')
  return data.categories
}

// filters: { q, categoryId, minPrice, maxPrice, sort, includeSold, sellerMe, likedMe, page, limit } (los vacíos no se
// mandan). likedMe: los que guardaste con "Me interesa" (incluidos los vendidos).
// → { products, total, page, total_pages }
export async function getProducts(filters = {}, { signal } = {}) {
  const { q, categoryId, minPrice, maxPrice, sort, includeSold, sellerMe, likedMe, page, limit } = filters
  const { data } = await api.get('/marketplace', {
    signal,
    params: {
      q: q || undefined,
      category_id: categoryId || undefined,
      min_price: minPrice === '' || minPrice === undefined ? undefined : minPrice,
      max_price: maxPrice === '' || maxPrice === undefined ? undefined : maxPrice,
      sort: sort || undefined,
      include_sold: includeSold ? 'true' : undefined,
      seller: sellerMe ? 'me' : undefined,
      liked: likedMe ? 'me' : undefined,
      page: page || undefined,
      limit: limit || undefined,
    },
  })
  return data
}

// → product (404 si no existe o el vendedor está suspendido)
export async function getProduct(id) {
  const { data } = await api.get(`/marketplace/${id}`)
  return data.product
}

// { title, description, price, category_id } + files (de 1 a 4) → product. Va como multipart/form-data.
export async function createProduct({ title, description, price, category_id }, files) {
  const form = new FormData()
  form.append('title', title)
  if (description) form.append('description', description)
  form.append('price', String(price))
  form.append('category_id', String(category_id))
  files.forEach((file) => form.append('images', file))
  const { data } = await api.post('/marketplace', form)
  return data.product
}

// changes: solo lo que cambió ({ title?, description?, price?, category_id?, is_available? }) → product
export async function updateProduct(id, changes) {
  const { data } = await api.patch(`/marketplace/${id}`, changes)
  return data.product
}

// moderation (opcional): { reason_category, message } cuando lo borra un moderador que no es el autor
export async function deleteProduct(id, moderation) {
  await api.delete(`/marketplace/${id}`, moderationBody(moderation))
}

// Crea o reutiliza la conversación con el vendedor → conversation_id
export async function contactSeller(id) {
  const { data } = await api.post(`/marketplace/${id}/contact`)
  return data.conversation_id
}

// --- "Me interesa" y preguntas al vendedor ---

// Da o quita el "Me interesa" → { liked, likes_count }
export async function toggleLike(id) {
  const { data } = await api.post(`/marketplace/${id}/like`)
  return data
}

// Preguntas raíz del más antiguo al más nuevo, cada una con replies_count y sus 2 primeras respuestas
// → { comments, nextCursor }
export async function getComments(productId, { cursor, limit } = {}) {
  const { data } = await api.get(`/marketplace/${productId}/comments`, { params: { cursor, limit } })
  return data
}

// → { comment, comments_count } (400 si el producto ya no está disponible)
// parentId (opcional): comentario al que respondes (raíz o respuesta; el backend lo guarda en el hilo de la raíz)
export async function addComment(productId, content, parentId) {
  const { data } = await api.post(`/marketplace/${productId}/comments`, { content, ...(parentId && { parent_id: parentId }) })
  return data
}

// Más respuestas de un comentario raíz (id > cursor) → { replies, nextCursor }
export async function getReplies(commentId, { cursor, limit } = {}) {
  const { data } = await api.get(`/marketplace/comments/${commentId}/replies`, { params: { cursor, limit } })
  return data
}

// → { comments_count }
// moderation (opcional): { reason_category, message } cuando lo borra un moderador que no es el autor
export async function deleteComment(commentId, moderation) {
  const { data } = await api.delete(`/marketplace/comments/${commentId}`, moderationBody(moderation))
  return data
}

// Las funciones de las preguntas con la forma que pide CommentSection
export const productCommentsApi = { list: getComments, add: addComment, replies: getReplies, remove: deleteComment }
