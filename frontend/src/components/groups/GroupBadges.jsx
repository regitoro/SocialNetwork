import { Globe, Lock } from 'lucide-react'
import { getGroupTypeOption } from '../../constants/groups.js'

// Insignias de un grupo: tipo ("Clase" o "Trabajo") y privacidad (candado si es privado).

export function GroupTypeBadge({ type }) {
  const option = getGroupTypeOption(type)
  return <span className={`rounded-full border px-2 py-0.5 text-[11px] leading-4 font-semibold ${option.badge}`}>{option.label}</span>
}

// compact: solo el icono (con texto para lectores de pantalla), para las tarjetas
export function GroupPrivacyBadge({ isPrivate, compact = false }) {
  const Icon = isPrivate ? Lock : Globe
  const label = isPrivate ? 'Privado' : 'Público'
  if (compact) {
    return (
      <span title={`Grupo ${label.toLowerCase()}`} className="inline-flex items-center text-gray-500">
        <Icon className="size-4" aria-hidden="true" />
        <span className="sr-only">Grupo {label.toLowerCase()}</span>
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-line-strong bg-white/[0.05] px-2 py-0.5 text-[11px] leading-4 font-semibold text-gray-600">
      <Icon className="size-3.5" aria-hidden="true" />
      {label}
    </span>
  )
}
