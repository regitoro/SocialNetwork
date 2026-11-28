import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Loader2, Search } from 'lucide-react'
import * as usersApi from '../../api/users.js'
import { getErrorMessage } from '../../api/axios.js'
import { useClickOutside } from '../../hooks/useClickOutside.js'
import { useDebounce } from '../../hooks/useDebounce.js'
import { MIN_SEARCH_LENGTH, profilePath } from '../../constants/users.js'
import Avatar from '../ui/Avatar.jsx'
import UserName from '../ui/UserName.jsx'

// Búsqueda de usuarios con menú desplegable de resultados.
// - Consulta al servidor 300 ms después de que dejas de escribir (useDebounce) y cancela la anterior.
// - Teclado: ↑ ↓ para moverte, Enter para abrir el perfil, Esc para cerrar.
// onDone (opcional): se llama al elegir un resultado o cerrar (ej. el panel de búsqueda en celular).
// onSelect(user) (opcional): qué hacer al elegir a alguien. Por defecto abre su perfil (Navbar); en un grupo,
// "Agregar miembro" lo usa para agregarlo. placeholder (opcional): texto de la caja.
// focusRequest (opcional): número; cada vez que sube, la caja se enfoca (Navbar, con requestUserSearchFocus).
// shortcut (opcional): texto del atajo de teclado que se muestra dentro de la caja (ej. "Ctrl K"; el Navbar lo escucha).
function UserSearch({
  shortcut,
  autoFocus = false,
  focusRequest = 0,
  onDone,
  onSelect,
  placeholder = 'Buscar por nombre, usuario o correo',
  className = '',
}) {
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)
  // Resultado de la última búsqueda TERMINADA, con el texto que se buscó
  const [result, setResult] = useState({ q: '', users: [], error: '' })

  const containerRef = useRef(null)
  const inputRef = useRef(null)
  const listId = useId()

  // Si la caja está oculta (ej. la de escritorio en celular), focus() no hace nada
  useEffect(() => {
    if (focusRequest > 0) inputRef.current?.focus()
  }, [focusRequest])

  const trimmed = query.trim()
  const debounced = useDebounce(trimmed, 300)
  const canSearch = trimmed.length >= MIN_SEARCH_LENGTH

  useEffect(() => {
    if (debounced.length < MIN_SEARCH_LENGTH) return
    const controller = new AbortController() // si escribes otra cosa, esta petición se cancela
    usersApi.searchUsers(debounced, { signal: controller.signal }).then(
      (users) => setResult({ q: debounced, users, error: '' }),
      (err) => {
        if (err.code !== 'ERR_CANCELED') setResult({ q: debounced, users: [], error: getErrorMessage(err) })
      },
    )
    return () => controller.abort()
  }, [debounced])

  // "Buscando..." mientras sigues escribiendo o mientras llega la respuesta de lo último que escribiste
  const searching = canSearch && (trimmed !== debounced || result.q !== debounced)
  const users = canSearch && !searching ? result.users : []

  const close = useCallback(() => {
    setOpen(false)
    setActiveIndex(-1)
    onDone?.()
  }, [onDone])
  useClickOutside(containerRef, close, open)

  const goTo = (user) => {
    if (onSelect) onSelect(user)
    else navigate(profilePath(user.username))
    setQuery('')
    inputRef.current?.blur()
    close()
  }

  const handleKeyDown = (event) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      inputRef.current?.blur()
      close()
    } else if (event.key === 'ArrowDown' && users.length > 0) {
      event.preventDefault()
      setOpen(true)
      setActiveIndex((index) => (index + 1) % users.length)
    } else if (event.key === 'ArrowUp' && users.length > 0) {
      event.preventDefault()
      setActiveIndex((index) => (index <= 0 ? users.length - 1 : index - 1))
    } else if (event.key === 'Enter' && users.length > 0) {
      event.preventDefault()
      goTo(users[Math.max(activeIndex, 0)])
    }
  }

  const showDropdown = open && canSearch

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <form role="search" onSubmit={(event) => event.preventDefault()}>
        <label className="relative block">
          <span className="sr-only">Buscar usuarios</span>
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-gray-500"
            aria-hidden="true"
          />
          <input
            ref={inputRef}
            type="search"
            role="combobox"
            aria-expanded={showDropdown}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={activeIndex >= 0 ? `${listId}-${activeIndex}` : undefined}
            autoFocus={autoFocus}
            autoComplete="off"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setOpen(true)
              setActiveIndex(-1)
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            aria-keyshortcuts={shortcut ? 'Control+K Meta+K' : undefined}
            className={`peer h-10 w-full rounded-full border border-line-strong bg-white/[0.04] pl-10 text-sm text-gray-900 outline-none transition-[background-color,border-color,box-shadow] duration-200 placeholder:text-gray-500 hover:bg-white/[0.06] focus:border-primary/60 focus:bg-surface focus:ring-4 focus:ring-primary/15 [&::-webkit-search-cancel-button]:hidden ${
              shortcut ? 'pr-20' : 'pr-4'
            }`}
          />
          {/* Atajo visible mientras la caja está vacía y sin foco */}
          {shortcut && !query && (
            <kbd className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md border border-line-strong bg-white/[0.04] px-1.5 py-0.5 font-sans text-[11px] font-medium text-gray-500 peer-focus:opacity-0">
              {shortcut}
            </kbd>
          )}
        </label>
      </form>

      {showDropdown && (
        <div className="absolute inset-x-0 top-full z-40 mt-2 overflow-hidden rounded-[var(--radius-card)] border border-line-strong bg-elevated shadow-[var(--shadow-float)]">
          {searching && (
            <p className="flex items-center gap-2 px-4 py-3 text-sm text-gray-500" aria-live="polite">
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              Buscando...
            </p>
          )}
          {!searching && result.error && <p className="px-4 py-3 text-sm text-red-600">{result.error}</p>}
          {!searching && !result.error && users.length === 0 && (
            <p className="px-4 py-3 text-sm text-gray-500" aria-live="polite">
              Sin resultados para “{trimmed}”
            </p>
          )}
          {!searching && users.length > 0 && (
            <ul id={listId} role="listbox" aria-label="Usuarios encontrados" className="max-h-80 overflow-y-auto py-1">
              {users.map((user, index) => (
                <li
                  key={user.id}
                  id={`${listId}-${index}`}
                  role="option"
                  aria-selected={index === activeIndex}
                  // onMouseDown (no onClick): ocurre antes de que el input pierda el foco
                  onMouseDown={(event) => {
                    event.preventDefault()
                    goTo(user)
                  }}
                  onMouseEnter={() => setActiveIndex(index)}
                  className={`flex cursor-pointer items-center gap-3 px-4 py-2 ${
                    index === activeIndex ? 'bg-white/[0.06]' : 'hover:bg-white/[0.04]'
                  }`}
                >
                  <Avatar name={user.full_name || user.username} src={user.avatar_url} />
                  <span className="min-w-0">
                    <UserName user={user} link={false} className="max-w-full" />
                    <span className="block truncate text-xs text-gray-500">{user.role}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}

export default UserSearch
