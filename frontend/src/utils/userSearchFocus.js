// Pedir desde cualquier página que se enfoque la búsqueda de personas del Navbar (ej. el estado vacío del Feed
// "Aún no tienes amigos"), sin pasar props por todo el layout: un evento del navegador que escucha el Navbar.
const FOCUS_EVENT = 'user-search:focus'

export function requestUserSearchFocus() {
  window.dispatchEvent(new Event(FOCUS_EVENT))
}

// Lo usa el Navbar. → función para dejar de escuchar (para el cleanup de useEffect)
export function onUserSearchFocusRequest(handler) {
  window.addEventListener(FOCUS_EVENT, handler)
  return () => window.removeEventListener(FOCUS_EVENT, handler)
}
