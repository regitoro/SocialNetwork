import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import { getErrorMessage } from '../api/axios.js'
import { LOGOUT_MESSAGES } from '../constants/admin.js'
import { RECOVER_PATH } from '../constants/auth.js'
import { compactErrors, validateEmail, validatePassword } from '../utils/validators.js'
import AuthScene from '../components/auth/AuthScene.jsx'
import AuthField from '../components/auth/AuthField.jsx'
import { AuthNotice, AuthSubmitButton } from '../components/auth/AuthControls.jsx'
import { AUTH_ACCENT_LINK, AUTH_SUBTLE_LINK } from '../components/auth/authStyles.js'

function Login() {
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
    <AuthScene
      pageTitle="Iniciar sesión"
      title="Bienvenido de vuelta"
      subtitle="Usa tu correo institucional @uvaq.edu.mx"
    >
      <form onSubmit={handleSubmit} noValidate className="mt-8">
        {/* Aviso de por qué se cerró la sesión (ej. cuenta suspendida por un administrador) */}
        {successMessage && !serverError && (
          <AuthNotice role="status" tone="success">
            {successMessage}
          </AuthNotice>
        )}
        {logoutMessage && !serverError && <AuthNotice tone="warning">{logoutMessage}</AuthNotice>}
        {serverError && (
          <AuthNotice tone={serverError.blocked ? 'warning' : 'error'}>{serverError.text}</AuthNotice>
        )}

        <AuthField
          label="Correo"
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          value={form.email}
          onChange={handleChange}
          error={errors.email}
        />
        <AuthField
          label="Contraseña"
          name="password"
          type="password"
          autoComplete="current-password"
          value={form.password}
          onChange={handleChange}
          error={errors.password}
        />

        <div className="-mt-1 mb-6 flex justify-end">
          <Link to={RECOVER_PATH} className={AUTH_SUBTLE_LINK}>
            ¿Olvidaste tu contraseña?
          </Link>
        </div>

        <AuthSubmitButton loading={submitting} loadingText="Entrando...">
          Entrar
        </AuthSubmitButton>
      </form>

      <p className="mt-7 text-center text-sm text-white/65">
        ¿No tienes cuenta?{' '}
        <Link to="/registro" className={AUTH_ACCENT_LINK}>
          Crear cuenta
        </Link>
      </p>
    </AuthScene>
  )
}

export default Login
