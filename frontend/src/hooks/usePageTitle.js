import { useEffect } from 'react'
import { APP_NAME } from '../constants/app.js'

// Cambia el título de la pestaña: usePageTitle('Feed') → "Feed | Red Social Institucional".
// Al salir de la página se restaura el título anterior.
export function usePageTitle(title) {
  useEffect(() => {
    const previous = document.title
    document.title = title ? `${title} | ${APP_NAME}` : APP_NAME
    return () => {
      document.title = previous
    }
  }, [title])
}
