import { useCallback, useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useClickOutside } from '../../hooks/useClickOutside.js'
import { useLockBodyScroll } from '../../hooks/useLockBodyScroll.js'

const SIZES = { sm: 'max-w-sm', md: 'max-w-lg' }

// Base de todos los modales (ConfirmDialog, EditProfileModal...): fondo oscuro, panel centrado,
// cierre con Escape o tocando fuera, scroll del fondo bloqueado y foco inicial.
// Solo se monta cuando está abierto, así el contenido empieza limpio cada vez.
//
// <Modal open={open} onClose={cerrar} labelledBy={idDelTitulo}> ...contenido... </Modal>
// - closeDisabled: mientras sea true no se puede cerrar (ej. mientras se guarda)
// - initialFocusRef: elemento que recibe el foco al abrir (si no, el panel)
// - role: 'dialog' (normal) o 'alertdialog' (confirmaciones)
function Modal({ open, ...props }) {
  if (!open) return null
  return createPortal(<ModalPanel {...props} />, document.body)
}

function ModalPanel({ onClose, closeDisabled = false, labelledBy, initialFocusRef, role = 'dialog', size = 'md', children }) {
  const panelRef = useRef(null)

  const close = useCallback(() => {
    if (!closeDisabled) onClose()
  }, [closeDisabled, onClose])

  useClickOutside(panelRef, close)
  useLockBodyScroll(true)

  useEffect(() => {
    ;(initialFocusRef?.current ?? panelRef.current)?.focus()
    // Solo al abrir
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div
        ref={panelRef}
        role={role}
        aria-modal="true"
        aria-labelledby={labelledBy}
        tabIndex={-1}
        className={`flex max-h-[90vh] w-full ${SIZES[size] ?? SIZES.md} flex-col overflow-hidden rounded-xl border border-gray-200 bg-surface shadow-2xl shadow-black/50 outline-none`}
      >
        {children}
      </div>
    </div>
  )
}

export default Modal
