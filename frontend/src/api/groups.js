import api from './axios.js'

// Una función por endpoint de /api/groups.
// group: { id, name, description, type, is_private, members_count, owner: { id, username, role, avatar_url },
//          my_status (null | 'pending' | 'active'), my_role (null | 'admin' | 'member'), unread_count?, created_at }
// permissions: { is_member, is_admin, is_owner, is_platform_admin, can_view_content, can_view_chat, can_post,
//                can_edit_group, can_delete_group, can_manage_members, can_manage_admins, can_create_events, can_leave }
// member: { user: { id, username, role, avatar_url }, role, status, is_owner, created_at, can_remove, can_change_role }
// message: { id, sender_id, content, created_at, group_id, sender: { id, username, role, avatar_url } }

// --- Grupos ---

// scope: 'mine' (mis grupos, por actividad reciente; con unread_count) | 'discover' (los demás, también privados).
// q y type son opcionales (vacíos no se mandan) → { groups, nextCursor }
export async function getGroups({ scope, q, type, cursor, limit } = {}) {
  const { data } = await api.get('/groups', {
    params: { scope, q: q || undefined, type: type || undefined, cursor, limit },
  })
  return data
}

// → { group, permissions } (la información básica la ve cualquiera; el contenido, según permissions)
export async function getGroup(id) {
  const { data } = await api.get(`/groups/${id}`)
  return data
}

// { name, description?, type, is_private? } → { group, permissions }
export async function createGroup(values) {
  const { data } = await api.post('/groups', values)
  return data
}

// changes: { name?, description?, is_private? } (el tipo no se puede cambiar) → { group, permissions }
export async function updateGroup(id, changes) {
  const { data } = await api.patch(`/groups/${id}`, changes)
  return data
}

export async function deleteGroup(id) {
  await api.delete(`/groups/${id}`)
}

// --- Entrar y salir (las tres → { group, permissions }) ---

// Público → entras directo; privado → queda una solicitud pendiente
export async function joinGroup(id) {
  const { data } = await api.post(`/groups/${id}/join`)
  return data
}

export async function cancelJoinRequest(id) {
  const { data } = await api.delete(`/groups/${id}/join`)
  return data
}

export async function leaveGroup(id) {
  const { data } = await api.post(`/groups/${id}/leave`)
  return data
}

// --- Miembros ---

// status: 'active' (miembros) | 'pending' (solicitudes; solo quien gestiona miembros) → [member]
export async function getMembers(id, status) {
  const { data } = await api.get(`/groups/${id}/members`, { params: { status } })
  return data.members
}

// Agrega directamente (si tenía una solicitud, la aprueba) → member
export async function addMember(id, userId) {
  const { data } = await api.post(`/groups/${id}/members`, { user_id: userId })
  return data.member
}

// → member
export async function approveRequest(id, userId) {
  const { data } = await api.post(`/groups/${id}/members/${userId}/approve`)
  return data.member
}

// Rechaza una solicitud o expulsa a un miembro
export async function removeMember(id, userId) {
  await api.delete(`/groups/${id}/members/${userId}`)
}

// role: 'admin' | 'member' → member
export async function setMemberRole(id, userId, role) {
  const { data } = await api.patch(`/groups/${id}/members/${userId}/role`, { role })
  return data.member
}

// --- Publicaciones (likes, comentarios, editar y borrar siguen en api/posts.js) ---

// → { posts, nextCursor }
export async function getGroupPosts(id, { cursor, limit } = {}) {
  const { data } = await api.get(`/groups/${id}/posts`, { params: { cursor, limit } })
  return data
}

// Igual que createPost de api/posts.js, pero sin nivel (en un grupo no se usa) → post
export async function createGroupPost(id, { content, files = [] }, { onUploadProgress } = {}) {
  const form = new FormData()
  if (content) form.append('content', content)
  files.forEach((file) => form.append('images', file))
  const { data } = await api.post(`/groups/${id}/posts`, form, { onUploadProgress })
  return data.post
}

// --- Chat del grupo ---

// Historial hacia atrás: del MÁS NUEVO al más viejo → { messages, nextCursor }
export async function getMessages(id, { cursor, limit } = {}) {
  const { data } = await api.get(`/groups/${id}/messages`, { params: { cursor, limit } })
  return data
}

// clientId: id temporal del mensaje optimista (vuelve igual en la respuesta y en group:message:new)
// → { message, client_id }
export async function sendMessage(id, content, clientId) {
  const { data } = await api.post(`/groups/${id}/messages`, { content, client_id: clientId })
  return data
}

// → nuevo número de grupos con mensajes sin leer
export async function markAsRead(id) {
  const { data } = await api.patch(`/groups/${id}/read`)
  return data.unread_count
}

// Grupos con mensajes sin leer (contador del menú)
export async function getUnreadCount() {
  const { data } = await api.get('/groups/unread-count')
  return data.unread_count
}
