import { useId } from 'react'
import { X } from 'lucide-react'
import { formatDateLabel } from '../../utils/calendarDates.js'
import Modal from '../ui/Modal.jsx'
import GameLink from './GameLink.jsx'
import RequesterLink from './RequesterLink.jsx'

// Lo que ve cualquier usuario al tocar un bloque APROBADO ajeno en la cuadrícula de una cancha (el detalle completo,
// ReservationDetailModal, solo lo ven el solicitante y los responsables). Usa los datos que ya trae el schedule:
// cancha, fecha, horario, propósito y quién lo apartó (o el enlace al partido oficial; aunque los bloques de partidos
// ya enlazan directo al partido desde la cuadrícula). No pide nada al backend.
// <ReservationBlockModal block={block | null} courtName="Cancha de fútbol" onClose={..} />
function ReservationBlockModal({ block, courtName, onClose }) {
  const titleId = useId()
  return (
    <Modal open={Boolean(block)} onClose={onClose} size="sm" labelledBy={titleId}>
      {block && (
        <div className="flex min-h-0 flex-1 flex-col">
          <header className="flex items-center justify-between border-b border-line px-5 py-4">
            <h2 id={titleId} className="text-lg font-semibold text-gray-900">
              Horario apartado
            </h2>
            <button type="button" onClick={onClose} aria-label="Cerrar" className="rounded-full p-1.5 text-gray-500 hover:bg-white/[0.06]">
              <X className="size-5" aria-hidden="true" />
            </button>
          </header>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 px-5 py-5 text-sm">
            <dt className="text-gray-500">Cancha</dt>
            <dd className="font-medium text-gray-900">{courtName}</dd>
            <dt className="text-gray-500">Fecha</dt>
            <dd className="font-medium text-gray-900 first-letter:uppercase">{formatDateLabel(block.date)}</dd>
            <dt className="text-gray-500">Horario</dt>
            <dd className="font-medium text-gray-900">
              {block.start_time}–{block.end_time}
            </dd>
            <dt className="text-gray-500">Propósito</dt>
            <dd className="break-words whitespace-pre-line text-gray-900">{block.purpose}</dd>
            <dt className="text-gray-500">Apartado por</dt>
            <dd>{block.game ? <GameLink game={block.game} onNavigate={onClose} /> : <RequesterLink user={block.user} />}</dd>
          </dl>
        </div>
      )}
    </Modal>
  )
}

export default ReservationBlockModal
