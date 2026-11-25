import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import { getErrorMessage } from '../api/axios.js'
import { LOGOUT_MESSAGES } from '../constants/admin.js'
import { RECOVER_PATH } from '../constants/auth.js'
import { compactErrors, validateEmail, validatePassword } from '../utils/validators.js'
import AuthCard from '../components/AuthCard.jsx'
import FormField from '../components/FormField.jsx'
import SubmitButton from '../components/SubmitButton.jsx'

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
    <AuthCard title="Iniciar sesión">
      <form onSubmit={handleSubmit} noValidate>
        {/* Aviso de por qué se cerró la sesión (ej. cuenta suspendida por un administrador) */}
        {successMessage && !serverError && (
          <p role="status" className="mb-4 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800">
            {successMessage}
          </p>
        )}
        {logoutMessage && !serverError && (
          <p role="alert" className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
            {logoutMessage}
          </p>
        )}
        {serverError && (
          <p
            role="alert"
            className={`mb-4 rounded-lg p-3 text-sm ${
              serverError.blocked ? 'border border-amber-200 bg-amber-50 text-amber-800' : 'bg-red-50 text-red-700'
            }`}
          >
            {serverError.text}
          </p>
        )}

        <FormField
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          value={form.email}
          onChange={handleChange}
          error={errors.email}
        />
        <FormField
          label="Contraseña"
          name="password"
          type="password"
          autoComplete="current-password"
          value={form.password}
          onChange={handleChange}
          error={errors.password}
        />

        <SubmitButton loading={submitting} loadingText="Entrando...">
          Entrar
        </SubmitButton>
      </form>

      <div className="mt-4 flex flex-col items-center gap-2 text-sm">
        <Link to={RECOVER_PATH} className="text-primary hover:underline">
          ¿Olvidaste tu contraseña?
        </Link>
        <p className="text-gray-600">
          ¿No tienes cuenta?{' '}
          <Link to="/registro" className="font-semibold text-primary hover:underline">
            Crear cuenta
          </Link>
        </p>
      </div>
    </AuthCard>
  )
}

export default Login
