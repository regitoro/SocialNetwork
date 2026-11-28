import { Link } from 'react-router-dom'
import { GraduationCap } from 'lucide-react'
import { APP_NAME } from '../../constants/app.js'

// Logo de TataNet: marca (birrete en un cuadro azul con un brillo arriba) + nombre.
// Lo usan el Sidebar (arriba), el panel "Más" del celular y la barra superior en celular.
// showName={false}: solo la marca (sidebar colapsado).
function Logo({ onClick, showName = true }) {
  return (
    <Link
      to="/feed"
      onClick={onClick}
      aria-label={showName ? undefined : APP_NAME}
      className="flex min-w-0 items-center gap-2.5 rounded-[var(--radius-control)]"
    >
      <span className="flex size-8 shrink-0 items-center justify-center rounded-[9px] bg-primary text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.25),0_2px_6px_-1px_rgb(0_0_0/0.5)]">
        <GraduationCap className="size-[18px]" strokeWidth={2.2} aria-hidden="true" />
      </span>
      {showName && <span className="truncate text-[17px] font-semibold tracking-title text-gray-950">{APP_NAME}</span>}
    </Link>
  )
}

export default Logo
