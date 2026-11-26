import { useEffect, useState } from 'react'
import * as calendarApi from '../api/calendar.js'
import { getErrorMessage } from '../api/axios.js'

// Paletas de colores del calendario (GET /calendar/colors). Son iguales para todos, así que se piden UNA vez
// y se comparten entre todos los componentes (leyenda, selector de las tareas y de las categorías).
let request = null // promesa compartida
let loaded = null // ya cargadas (para no parpadear al montar otro componente)

// → { colors: { category_colors, default_category_color, task_colors, default_task_color, group_event_color,
//               reservation_color, names } | null (cargando), error }
export function useCalendarColors() {
  const [colors, setColors] = useState(loaded)
  const [error, setError] = useState('')

  useEffect(() => {
    if (loaded) return
    let cancelled = false
    if (!request) request = calendarApi.getColors()
    request.then(
      (data) => {
        loaded = data
        if (!cancelled) setColors(data)
      },
      (err) => {
        request = null // permite reintentar la próxima vez
        if (!cancelled) setError(getErrorMessage(err))
      },
    )
    return () => {
      cancelled = true
    }
  }, [])

  return { colors, error }
}
