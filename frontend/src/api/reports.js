import api from './axios.js'

// Endpoints de /api/reports (cualquier usuario con sesión). La revisión está en api/admin.js.

// Reporta un contenido que puedes ver. details es opcional (máximo 500).
// → { id, target_type, target_id, category, details, status, created_at }
// Errores: 400 (tu propio contenido o tipo no disponible), 404 (no existe o no lo puedes ver), 409 (ya lo reportaste)
export async function createReport({ targetType, targetId, category, details }) {
  const { data } = await api.post('/reports', {
    target_type: targetType,
    target_id: targetId,
    category,
    details: details || undefined,
  })
  return data.report
}
