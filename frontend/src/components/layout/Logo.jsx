import { Link } from 'react-router-dom'
import { GraduationCap } from 'lucide-react'
import { APP_NAME } from '../../constants/app.js'

// Logo + nombre de la plataforma. Lo usan el Navbar y el Sidebar en móvil.
// hideNameOnMobile: en pantallas muy angostas solo se ve el icono.
function Logo({ onClick, hideNameOnMobile = false }) {
  return (
    <Link to="/feed" onClick={onClick} className="flex min-w-0 items-center gap-2">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary text-accent">
        <GraduationCap className="size-5" aria-hidden="true" />
      </span>
      <span
        className={`truncate font-bold text-primary ${hideNameOnMobile ? 'hidden sm:inline' : ''}`}
      >
        {APP_NAME}
      </span>
    </Link>
  )
}

export default Logo
