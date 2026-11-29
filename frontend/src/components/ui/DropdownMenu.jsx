import { useCallback, useRef, useState } from 'react'
import { MoreHorizontal } from 'lucide-react'
import { useClickOutside } from '../../hooks/useClickOutside.js'

const ITEM_CLASS = 'mx-1 flex w-[calc(100%-0.5rem)] items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition-colors hover:bg-white/[0.06]'
const ITEM_PX = 36 // alto aproximado de cada opción (py-2 + texto), para saber si el menú cabe abajo
const MENU_PADDING_PX = 16 // py-1 del menú + mt-1 + un pequeño margen

// Botón "⋯" con un menú de opciones (se cierra al elegir, al tocar fuera o con Escape).
// items: [{ label, icon?, onClick, danger? }] (los null/false se ignoran). Si no queda ninguna, no se pinta.
// label: texto del botón para lectores de pantalla. icon (opcional): icono del botón (por defecto "⋯").
// <DropdownMenu label="Opciones de la publicación" items={[{ label: 'Editar', icon: Pencil, onClick: edit }]} />
// Si no cabe debajo del botón (p. ej. el último elemento de una lista al final de la pantalla), se abre hacia arriba.
function DropdownMenu({ items, label, icon: ButtonIcon = MoreHorizontal, buttonClassName = '' }) {
  const [open, setOpen] = useState(false)
  const [openUp, setOpenUp] = useState(false)
  const containerRef = useRef(null)
  const close = useCallback(() => setOpen(false), [])
  useClickOutside(containerRef, close, open)

  const options = items.filter(Boolean)
  if (options.length === 0) return null

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={(event) => {
          if (!open) {
            // ¿Cabe el menú entre el botón y el borde de abajo de la pantalla? Si no, y arriba hay más espacio, sube
            const rect = event.currentTarget.getBoundingClientRect()
            const menuHeight = options.length * ITEM_PX + MENU_PADDING_PX
            const spaceBelow = window.innerHeight - rect.bottom
            setOpenUp(spaceBelow < menuHeight && rect.top > spaceBelow)
          }
          setOpen((prev) => !prev)
        }}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={label}
        className={`rounded-full p-1.5 text-gray-500 transition-colors hover:bg-white/[0.06] hover:text-gray-900 ${open ? 'bg-white/[0.06] text-gray-900' : ''} ${buttonClassName}`}
      >
        <ButtonIcon className="size-5" aria-hidden="true" />
      </button>
      {open && (
        <div
          role="menu"
          className={`absolute right-0 z-20 w-48 ${openUp ? 'bottom-full mb-1' : 'mt-1'} overflow-hidden rounded-[var(--radius-card)] border border-line-strong bg-elevated py-1 text-left shadow-[var(--shadow-float)]`}
        >
          {options.map(({ label: itemLabel, icon: Icon, onClick, danger }) => (
            <button
              key={itemLabel}
              type="button"
              role="menuitem"
              onClick={() => {
                close()
                onClick()
              }}
              className={`${ITEM_CLASS} ${danger ? 'text-red-400 hover:bg-red-500/10' : 'text-gray-700 hover:text-gray-900'}`}
            >
              {Icon && <Icon className="size-4" aria-hidden="true" />}
              {itemLabel}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export default DropdownMenu
