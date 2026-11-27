import { useCallback, useRef, useState } from 'react'
import { MoreHorizontal } from 'lucide-react'
import { useClickOutside } from '../../hooks/useClickOutside.js'

const ITEM_CLASS = 'flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-gray-100'

// Botón "⋯" con un menú de opciones (se cierra al elegir, al tocar fuera o con Escape).
// items: [{ label, icon?, onClick, danger? }] (los null/false se ignoran). Si no queda ninguna, no se pinta.
// label: texto del botón para lectores de pantalla. icon (opcional): icono del botón (por defecto "⋯").
// <DropdownMenu label="Opciones de la publicación" items={[{ label: 'Editar', icon: Pencil, onClick: edit }]} />
function DropdownMenu({ items, label, icon: ButtonIcon = MoreHorizontal, buttonClassName = '' }) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef(null)
  const close = useCallback(() => setOpen(false), [])
  useClickOutside(containerRef, close, open)

  const options = items.filter(Boolean)
  if (options.length === 0) return null

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={label}
        className={`rounded-full p-1.5 text-gray-500 hover:bg-gray-100 hover:text-gray-900 ${buttonClassName}`}
      >
        <ButtonIcon className="size-5" aria-hidden="true" />
      </button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 z-20 mt-1 w-48 overflow-hidden rounded-lg border border-gray-200 bg-surface py-1 text-left shadow-lg"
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
              className={`${ITEM_CLASS} ${danger ? 'text-red-600 hover:bg-red-50' : 'text-gray-700'}`}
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
