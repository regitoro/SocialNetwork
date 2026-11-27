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
    <div className="flex min-h-dvh flex-col bg-uvaq-navy font-ui text-white lg:flex-row">
      {/* Foto del campus: banner arriba en celular, 60 % de la pantalla en escritorio */}
      <section className="relative h-[35vh] min-h-60 overflow-hidden lg:sticky lg:top-0 lg:h-dvh lg:w-[60%]">
        <img
          src="/campus-uvaq.png"
          alt="Auditorio Universitario de la UVAQ al atardecer"
          className="absolute inset-0 h-full w-full object-cover object-[42%_center] lg:object-[28%_center] motion-safe:animate-photo-settle"
        />
        {/* Solo la parte de abajo se oscurece para leer el texto; el resto conserva los colores reales */}
        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-3/4 bg-gradient-to-t from-[#060f22]/90 via-[#060f22]/45 to-transparent lg:h-1/2"
        />

        <div className="absolute inset-x-0 bottom-0 px-6 pb-5 sm:px-10 lg:px-14 lg:pb-12">
          <p className="font-display text-6xl leading-[0.9] font-normal tracking-[-0.035em] sm:text-7xl lg:text-[clamp(5rem,8vw,8.5rem)]">
            TataNet
          </p>
          <p className="mt-3 hidden max-w-md text-base leading-relaxed text-white/80 sm:block lg:mt-5 lg:text-lg">
            La red privada de alumnos, docentes y personal de la Universidad Vasco de Quiroga.
          </p>
          <p className="mt-3 text-xs text-white/65 lg:mt-8">Auditorio Universitario · UVAQ, Morelia</p>
        </div>
      </section>

      {/* Panel del formulario: fondo sólido, sin tarjeta */}
      <main className="flex flex-1 flex-col px-6 py-8 sm:px-10 lg:w-[40%] lg:px-14 lg:py-12 xl:px-20">
        {/* Logo oficial en su versión a una tinta (blanco), porque el azul original no se ve sobre el marino */}
        <img
          src="/logo-uvaq.svg"
          alt="Universidad Vasco de Quiroga"
          className="h-8 w-auto self-start brightness-0 invert lg:h-10"
        />

        <div className="mt-10 w-full sm:max-w-md lg:max-w-sm motion-safe:animate-form-rise lg:my-auto lg:pt-12">
          <h1 className="font-display text-4xl leading-[1.05] font-normal tracking-[-0.025em] lg:text-5xl">
            Bienvenido de vuelta
          </h1>
          <p className="mt-3 text-[0.95rem] text-white/65">Usa tu correo institucional @uvaq.edu.mx</p>

          <form onSubmit={handleSubmit} noValidate className="mt-9">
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
                  className={`p-1 text-white/60 hover:text-white ${FOCUS_RING}`}
                >
                  {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
                </button>
              }
            />

            <div className="-mt-1 mb-6 flex justify-end">
              <Link to={RECOVER_PATH} className={`text-sm text-white/70 hover:text-white hover:underline ${FOCUS_RING}`}>
                ¿Olvidaste tu contraseña?
              </Link>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-uvaq-gold font-semibold text-uvaq-navy transition-colors duration-150 outline-none hover:bg-uvaq-gold-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:cursor-not-allowed disabled:opacity-70"
            >
              {submitting && <LoaderCircle size={18} aria-hidden="true" className="motion-safe:animate-spin" />}
              {submitting ? 'Entrando...' : 'Entrar'}
            </button>
          </form>

          <p className="mt-8 text-sm text-white/65">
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

// Campo del login: etiqueta arriba, borde de 1px, radio de 8px y borde dorado al enfocar (sin resplandor).
// trailing (opcional): botón dentro del campo, a la derecha (mostrar u ocultar la contraseña).
function LoginField({ label, name, error, trailing, ...inputProps }) {
  const errorId = `${name}-error`
  return (
    <div className="mb-5">
      <label htmlFor={name} className="mb-2 block text-sm font-medium text-white/85">
        {label}
      </label>
      <div className="relative">
        <input
          id={name}
          name={name}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : undefined}
          className={`login-input h-12 w-full rounded-lg border bg-uvaq-navy-soft px-3.5 text-[0.95rem] text-white transition-[border-color] duration-150 outline-none focus:border-uvaq-gold focus:shadow-[inset_0_0_0_1px_var(--color-uvaq-gold)] ${
            error ? 'border-red-400' : 'border-uvaq-line hover:border-[#3b5080]'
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

// Aviso dentro del formulario: barra de color a la izquierda sobre un tinte oscuro (éxito, advertencia o error)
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
