import { useEffect, useState } from 'react'

export const SKELETON_DELAY_MS = 250

// Envuelve los skeletons de carga para que NO parpadeen cuando los datos llegan rápido.
// Durante los primeros `delay` ms los skeletons ocupan su lugar pero son invisibles (así la página no cambia de
// alto); si la carga sigue después de ese tiempo, aparecen con un fade. Si los datos llegan antes, el componente se
// desmonta y el usuario nunca los ve: pasa directo al contenido (que entra con animate-fade-in).
// <DelayedSkeleton><PostSkeleton /></DelayedSkeleton>
function DelayedSkeleton({ children, delay = SKELETON_DELAY_MS, className = '' }) {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const timer = setTimeout(() => setVisible(true), delay)
    return () => clearTimeout(timer)
  }, [delay])

  return (
    <div className={`${className} ${visible ? 'motion-safe:animate-fade-in' : 'invisible'}`} aria-hidden={!visible}>
      {children}
    </div>
  )
}

export default DelayedSkeleton
