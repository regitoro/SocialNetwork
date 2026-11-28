import { Loader2 } from 'lucide-react'
import { buttonClasses } from './buttonStyles.js'

// Botón base de la app (ver DESIGN.md → Botones).
// variant:
// - primary: azul sólido (la acción principal de la vista)
// - secondary: blanco al 6 % (acciones secundarias)
// - accent: el color de la sección (--accent), p. ej. "Unirse" en Equipos; con accent="market" se fuerza uno
// - ghost: sin fondo hasta el hover (barras de herramientas)
// - danger: rojo sólido (borrar)
// size: sm (32px) | md (40px). icon: componente de lucide-react a la izquierda. loading: spinner y deshabilitado.
// as: otro componente (p. ej. Link de react-router) con sus props (to...).
// <Button icon={Plus} onClick={crear}>Nuevo grupo</Button>
function Button({
  as: Component = 'button',
  variant = 'primary',
  size = 'md',
  icon: Icon,
  loading = false,
  accent,
  className = '',
  children,
  disabled,
  ...props
}) {
  const extra = Component === 'button' ? { type: props.type ?? 'button', disabled: disabled || loading } : {}
  return (
    <Component {...props} {...extra} data-accent={accent} className={buttonClasses({ variant, size, className })}>
      {loading ? (
        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
      ) : (
        Icon && <Icon className="size-4" aria-hidden="true" />
      )}
      {children}
    </Component>
  )
}

export default Button
