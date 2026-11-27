import { usePageTitle } from '../../hooks/usePageTitle.js'

// Escena de las páginas de acceso (login, registro y recuperar contraseña): foto del campus a pantalla completa
// con el overlay azul, logo UVAQ arriba, "TataNet" con su descripción abajo a la izquierda y la tarjeta de vidrio
// a la derecha. En celular, el nombre va arriba de la tarjeta.
// pageTitle: título de la pestaña. title y subtitle (opcional): encabezado de la tarjeta.
function AuthScene({ pageTitle, title, subtitle, children }) {
  usePageTitle(pageTitle ?? title)

  return (
    <div className="relative isolate flex min-h-dvh flex-col overflow-hidden bg-uvaq-navy font-ui text-white">
      {/* Foto a pantalla completa: el edificio queda a la izquierda y al centro, la tarjeta a la derecha */}
      <img
        src="/campus-uvaq.png"
        alt=""
        aria-hidden="true"
        className="absolute inset-0 -z-20 h-full w-full object-cover object-[60%_center] motion-safe:animate-photo-settle lg:object-[35%_center]"
      />
      <div aria-hidden="true" className="login-overlay absolute inset-0 -z-10" />

      {/* Logo oficial (en blanco); el nombre de la red va grande abajo a la izquierda */}
      <header className="px-4 pt-6 sm:px-[8vw] sm:pt-9">
        <img src="/logo-uvaq.svg" alt="Universidad Vasco de Quiroga" className="h-8 w-auto brightness-0 invert sm:h-9" />
      </header>

      <main className="flex flex-1 flex-col gap-8 px-4 py-8 sm:px-[8vw] lg:flex-row lg:items-center lg:justify-between lg:gap-16 lg:py-8">
        {/* Nombre y descripción: arriba de la tarjeta en celular, abajo a la izquierda en escritorio */}
        <section className="max-w-xl lg:self-end">
          <p className="font-display text-6xl leading-[0.9] font-normal tracking-[-0.04em] [font-variation-settings:'SOFT'_100] sm:text-7xl lg:text-[clamp(5.5rem,9vw,9rem)]">
            TataNet
          </p>
          <p className="mt-4 max-w-md text-base leading-relaxed text-white/80 lg:mt-6 lg:text-lg">
            Un lugar para conectar con la comunidad UVAQ: alumnos, docentes y personal en una sola red.
          </p>
          <p className="mt-5 hidden text-xs text-white/60 lg:block">Foto: Auditorio Universitario · Morelia</p>
        </section>

        <div className="login-glass w-full shrink-0 rounded-2xl px-6 py-8 motion-safe:animate-form-rise sm:max-w-[420px] sm:px-9 sm:py-10">
          <h1 className="font-display text-[2.15rem] leading-[1.08] font-normal tracking-[-0.025em] sm:text-[2.5rem]">
            {title}
          </h1>
          {subtitle && <p className="mt-2.5 text-[0.95rem] text-white/65">{subtitle}</p>}
          {children}
        </div>
      </main>
    </div>
  )
}

export default AuthScene
