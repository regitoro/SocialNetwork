import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Eye, EyeOff, LoaderCircle } from 'lucide-react'
import { useAuth } from '../context/AuthContext.jsx'
import { getErrorMessage } from '../api/axios.js'
import { LOGOUT_MESSAGES } from '../constants/admin.js'
import { RECOVER_PATH } from '../constants/auth.js'
import { compactErrors, validateEmail, validatePassword } from '../utils/validators.js'
import { usePageTitle } from '../hooks/usePageTitle.js'

// Foco visible para enlaces y botones secundarios (el dorado se reserva para el botón principal y los campos)
const FOCUS_RING =
  'rounded-sm outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white'

function Login() {
  usePageTitle('Iniciar sesión')
  const { login, logoutReason } = useAuth()
  const navigate = useNavigate()
  const logoutMessage = logoutReason ? LOGOUT_MESSAGES[logoutReason] : null
  // Aviso de éxito al llegar desde otra pantalla (ej. "Tu contraseña se cambió..." después de recuperarla)
  const successMessage = useLocation().state?.message ?? null

  const [form, setForm] = useState({ email: '', password: '' })
  const [errors, setErrors] = useState({})
  // { text, blocked }: blocked = la cuenta existe pero no puede entrar (pendiente de aprobación o suspendida, 403)
  const [serverError, setServerError] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  // Solo visual: mostrar u ocultar lo que se escribe en la contraseña
  const [showPassword, setShowPassword] = useState(false)

  const handleChange = (event) => {
    const { name, value } = event.target
    setForm((prev) => ({ ...prev, [name]: value }))
    setErrors((prev) => ({ ...prev, [name]: null })) // al escribir se borra el error de ese campo
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setServerError(null)

    const newErrors = compactErrors({
      email: validateEmail(form.email),
      // En login no se revisa la longitud: eso solo importa al crear la contraseña
      password: validatePassword(form.password, { checkLength: false }),
    })
    setErrors(newErrors)
    if (Object.keys(newErrors).length > 0) return

    setSubmitting(true)
    try {
      await login(form.email.trim(), form.password)
      navigate('/feed', { replace: true })
    } catch (error) {
      // 403: "Tu cuenta está pendiente de aprobación..." o "Cuenta suspendida" (el texto viene del backend)
      setServerError({ text: getErrorMessage(error), blocked: error.response?.status === 403 })
    } finally {
      setSubmitting(false)
    }
  }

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

      <main className="flex flex-1 flex-col gap-8 px-4 py-8 sm:px-[8vw] lg:flex-row lg:items-center lg:justify-between lg:gap-16 lg:py-10">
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
            Bienvenido de vuelta
          </h1>
          <p className="mt-2.5 text-[0.95rem] text-white/65">Usa tu correo institucional @uvaq.edu.mx</p>

          <form onSubmit={handleSubmit} noValidate className="mt-8">
            {/* Aviso de por qué se cerró la sesión (ej. cuenta suspendida por un administrador) */}
            {successMessage && !serverError && (
              <Notice role="status" tone="success">
                {successMessage}
              </Notice>
            )}
            {logoutMessage && !serverError && (
              <Notice role="alert" tone="warning">
                {logoutMessage}
              </Notice>
            )}
            {serverError && (
              <Notice role="alert" tone={serverError.blocked ? 'warning' : 'error'}>
                {serverError.text}
              </Notice>
            )}

            <LoginField
              label="Correo"
              name="email"
              type="email"
              autoComplete="email"
              inputMode="email"
              value={form.email}
              onChange={handleChange}
              error={errors.email}
            />

            <LoginField
              label="Contraseña"
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              value={form.password}
              onChange={handleChange}
              error={errors.password}
              trailing={
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  aria-pressed={showPassword}
                  className={`p-1 text-white/65 hover:text-white ${FOCUS_RING}`}
                >
                  {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
                </button>
              }
            />

            <div className="-mt-1 mb-6 flex justify-end">
              <Link to={RECOVER_PATH} className={`text-sm text-white/75 hover:text-white hover:underline ${FOCUS_RING}`}>
                ¿Olvidaste tu contraseña?
              </Link>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-[10px] bg-uvaq-gold font-semibold text-uvaq-navy transition-colors duration-150 outline-none hover:bg-uvaq-gold-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:cursor-not-allowed disabled:opacity-70"
            >
              {submitting && <LoaderCircle size={18} aria-hidden="true" className="motion-safe:animate-spin" />}
              {submitting ? 'Entrando...' : 'Entrar'}
            </button>
          </form>

          <p className="mt-7 text-center text-sm text-white/65">
            ¿No tienes cuenta?{' '}
            <Link
              to="/registro"
              className={`font-semibold text-uvaq-gold underline-offset-4 hover:underline ${FOCUS_RING}`}
            >
              Crear cuenta
            </Link>
          </p>
        </div>
      </main>
    </div>
  )
}

// Campo del login: etiqueta arriba, fondo translúcido, borde de 1px y radio de 10px.
// Al enfocar: borde dorado y un anillo de 3px a baja opacidad (sin resplandor).
// trailing (opcional): botón dentro del campo, a la derecha (mostrar u ocultar la contraseña).
function LoginField({ label, name, error, trailing, ...inputProps }) {
  const errorId = `${name}-error`
  return (
    <div className="mb-5">
      <label htmlFor={name} className="mb-2 block text-sm font-medium text-white/90">
        {label}
      </label>
      <div className="relative">
        <input
          id={name}
          name={name}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : undefined}
          className={`login-input h-12 w-full rounded-[10px] border bg-white/6 px-3.5 text-[0.95rem] text-white transition-[border-color,box-shadow] duration-150 outline-none focus:border-uvaq-gold focus:ring-[3px] focus:ring-uvaq-gold/25 ${
            error ? 'border-red-400' : 'border-white/15 hover:border-white/25'
          } ${trailing ? 'pr-12' : ''}`}
          {...inputProps}
        />
        {trailing && <div className="absolute inset-y-0 right-2.5 flex items-center">{trailing}</div>}
      </div>
      {error && (
        <p id={errorId} className="mt-1.5 text-sm text-red-400">
          {error}
        </p>
      )}
    </div>
  )
}

// Aviso dentro de la tarjeta: barra de color a la izquierda sobre un tinte oscuro (éxito, advertencia o error)
const NOTICE_TONES = {
  success: 'border-green-400 bg-green-50 text-green-800',
  warning: 'border-amber-400 bg-amber-50 text-amber-800',
  error: 'border-red-400 bg-red-50 text-red-800',
}

function Notice({ role, tone, children }) {
  return (
    <p role={role} className={`mb-6 rounded-r-lg border-l-2 px-3.5 py-3 text-sm leading-relaxed ${NOTICE_TONES[tone]}`}>
      {children}
    </p>
  )
}

export default Login
