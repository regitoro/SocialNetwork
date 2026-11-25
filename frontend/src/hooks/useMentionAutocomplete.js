import { useEffect, useRef, useState } from 'react'
import * as usersApi from '../api/users.js'
import { MENTION_SEARCH_MIN, isMentionable, mentionPrefix } from '../constants/mentions.js'
import { useDebounce } from './useDebounce.js'

// El @texto que se está escribiendo justo antes del cursor → { start, query } (start = posición del @), o null.
// Igual que en el backend, el @ no puede ir pegado a una letra o número (así "ana@correo" no abre la lista).
const TYPING_MENTION = /(?:^|[^\p{L}\p{N}_@])@([\p{L}\p{N}_.-]*)$/u
function findMentionQuery(value, caret) {
  const match = value.slice(0, caret).match(TYPING_MENTION)
  if (!match) return null
  return { start: caret - match[1].length - 1, query: match[1] }
}

// Autocompletado de menciones para un <textarea>: al escribir @ y al menos MENTION_SEARCH_MIN letras, busca usuarios
// (el mismo endpoint que el buscador del Navbar, 250 ms después de dejar de escribir) y permite elegir uno con
// clic o con el teclado (↑ ↓, Enter o Tab para elegir, Esc para cerrar). Al elegir, reemplaza "@an" por "@ana ".
// - textareaRef: ref del textarea; value / onChange(nuevoTexto): su texto (estado del componente que lo usa).
// → { open, users, activeIndex, setActiveIndex, select(user), handleKeyDown(event) → true si la usó, trackCaret }
//   trackCaret va en onChange y onSelect del textarea (así se sabe dónde está el cursor).
export function useMentionAutocomplete({ textareaRef, value, onChange }) {
  const [caret, setCaret] = useState(0)
  const [result, setResult] = useState({ q: '', users: [] })
  const [active, setActive] = useState({ key: '', index: 0 })
  const [dismissedKey, setDismissedKey] = useState(null) // la búsqueda que se cerró con Esc
  const pendingCaretRef = useRef(null)

  const match = findMentionQuery(value, caret)
  const query = match && match.query.length >= MENTION_SEARCH_MIN ? match.query : ''
  const debounced = useDebounce(query, 250)

  useEffect(() => {
    if (debounced.length < MENTION_SEARCH_MIN) return
    const controller = new AbortController() // si sigues escribiendo, esta búsqueda se cancela
    usersApi.searchUsers(debounced, { signal: controller.signal }).then(
      // Solo los que se pueden mencionar (un username con espacios no se reconocería como mención)
      (users) => setResult({ q: debounced, users: users.filter((user) => isMentionable(user.username)) }),
      () => {}, // un error en las sugerencias no debe molestar: simplemente no aparece la lista
    )
    return () => controller.abort()
  }, [debounced])

  // Coloca el cursor después de la mención elegida (cuando React ya pintó el texto nuevo)
  useEffect(() => {
    if (pendingCaretRef.current === null) return
    const position = pendingCaretRef.current
    pendingCaretRef.current = null
    textareaRef.current?.focus()
    textareaRef.current?.setSelectionRange(position, position)
  }, [value, textareaRef])

  const key = match ? `${match.start}:${query}` : ''
  const users = query && result.q === query ? result.users : []
  const open = users.length > 0 && dismissedKey !== key
  const activeIndex = active.key === key ? Math.min(active.index, users.length - 1) : 0
  const setActiveIndex = (index) => setActive({ key, index })

  const select = (user) => {
    const insert = mentionPrefix(user.username)
    const before = value.slice(0, match.start)
    const position = before.length + insert.length
    pendingCaretRef.current = position
    setCaret(position)
    onChange(before + insert + value.slice(caret))
  }

  const handleKeyDown = (event) => {
    if (!open) return false
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const step = event.key === 'ArrowDown' ? 1 : -1
      setActiveIndex((activeIndex + step + users.length) % users.length)
      return true
    }
    if (event.key === 'Enter' || event.key === 'Tab') {
      event.preventDefault()
      select(users[activeIndex])
      return true
    }
    if (event.key === 'Escape') {
      event.preventDefault()
      setDismissedKey(key)
      return true
    }
    return false
  }

  const trackCaret = (event) => setCaret(event.target.selectionStart ?? 0)

  return { open, users, activeIndex, setActiveIndex, select, handleKeyDown, trackCaret }
}
