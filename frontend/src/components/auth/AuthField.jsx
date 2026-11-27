import { useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { AUTH_FOCUS_RING } from './authStyles.js'

// Campo de las páginas de acceso: etiqueta arriba, fondo translúcido, borde de 1px y radio de 10px.
// Al enfocar: borde dorado y un anillo de 3px a baja opacidad (sin resplandor).
// hint (opcional): texto de ayuda debajo (se oculta mientras hay un error).
// Con type="password" agrega el botón para mostrar u ocultar lo que se escribe.
function AuthField({ label, name, type = 'text', error, hint, ...inputProps }) {
  const [showPassword, setShowPassword] = useState(false)
  const isPassword = type === 'password'
  const errorId = `${name}-error`
  const hintId = `${name}-hint`
  const describedBy = error ? errorId : hint ? hintId : undefined

  return (
    <div className="mb-4">
      <label htmlFor={name} className="mb-2 block text-sm font-medium text-white/90">
        {label}
      </label>
      <div className="relative">
        <input
          id={name}
          name={name}
          type={isPassword && showPassword ? 'text' : type}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
          className={`login-input h-11 w-full rounded-[10px] border bg-white/6 px-3.5 text-[0.95rem] text-white transition-[border-color,box-shadow] duration-150 outline-none focus:border-uvaq-gold focus:ring-[3px] focus:ring-uvaq-gold/25 ${
            error ? 'border-red-400' : 'border-white/15 hover:border-white/25'
          } ${isPassword ? 'pr-12' : ''}`}
          {...inputProps}
        />
        {isPassword && (
          <div className="absolute inset-y-0 right-2.5 flex items-center">
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
              aria-pressed={showPassword}
              className={`p-1 text-white/65 hover:text-white ${AUTH_FOCUS_RING}`}
            >
              {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
            </button>
          </div>
        )}
      </div>
      {error && (
        <p id={errorId} className="mt-1.5 text-sm text-red-400">
          {error}
        </p>
      )}
      {hint && !error && (
        <p id={hintId} className="mt-1.5 text-xs text-white/65">
          {hint}
        </p>
      )}
    </div>
  )
}

export default AuthField
