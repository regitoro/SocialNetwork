import { getPriorityOption } from '../../constants/notices.js'

// Insignia tenue con la prioridad de una noticia: Alta (rojo), Media (ámbar) o Baja (gris)
function NoticePriorityBadge({ priority }) {
  const { label, badge } = getPriorityOption(priority)
  return (
    <span className={`inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[11px] leading-4 font-semibold ${badge}`}>
      <span className="sr-only">Prioridad: </span>
      {label}
    </span>
  )
}

export default NoticePriorityBadge
