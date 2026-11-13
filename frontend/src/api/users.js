import api from './axios.js'

// Una función por endpoint de /api/users.

// isPrivate: boolean → usuario actualizado (mismo formato que /auth/me)
export async function updatePrivacy(isPrivate) {
  const { data } = await api.patch('/users/me/privacy', { is_private: isPrivate })
  return data.user
}
