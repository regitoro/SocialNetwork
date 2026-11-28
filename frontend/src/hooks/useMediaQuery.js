import { useSyncExternalStore } from 'react'

// true mientras la media query se cumpla (se actualiza al cambiar el tamaño de la ventana).
// const isDesktop = useMediaQuery('(min-width: 64rem)')
export function useMediaQuery(query) {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(query)
      list.addEventListener('change', onChange)
      return () => list.removeEventListener('change', onChange)
    },
    () => window.matchMedia(query).matches,
    () => false,
  )
}

// Mismos puntos de quiebre que Tailwind (md = 48rem, lg = 64rem)
export const MEDIA = Object.freeze({
  MD: '(min-width: 48rem)',
  LG: '(min-width: 64rem)',
})
