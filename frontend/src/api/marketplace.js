import api from './axios.js'

// Una función por endpoint de /api/marketplace.
// product: { id, title, description, price (número; 0 = gratis), is_free, is_available, category: { id, name },
//            images: [{ id, url }], seller: { id, username, role, avatar_url }, is_edited, created_at }

// → [{ id, name }]
export async function getCategories() {
  const { data } = await api.get('/marketplace/categories')
  return data.categories
}

// filters: { q, categoryId, minPrice, maxPrice, sort, includeSold, sellerMe, page, limit } (los vacíos no se mandan)
// → { products, total, page, total_pages }
export async function getProducts(filters = {}, { signal } = {}) {
  const { q, categoryId, minPrice, maxPrice, sort, includeSold, sellerMe, page, limit } = filters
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

export async function deleteProduct(id) {
  await api.delete(`/marketplace/${id}`)
}

// Crea o reutiliza la conversación con el vendedor → conversation_id
export async function contactSeller(id) {
  const { data } = await api.post(`/marketplace/${id}/contact`)
  return data.conversation_id
}
