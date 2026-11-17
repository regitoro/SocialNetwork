import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import { getErrorMessage } from '../api/axios.js'
import { LOGOUT_MESSAGES } from '../constants/admin.js'
import { compactErrors, validateEmail, validatePassword } from '../utils/validators.js'
import AuthCard from '../components/AuthCard.jsx'
import FormField from '../components/FormField.jsx'
import SubmitButton from '../components/SubmitButton.jsx'

function Login() {
  const { login, logoutReason } = useAuth()
  const navigate = useNavigate()
  const logoutMessage = logoutReason ? LOGOUT_MESSAGES[logoutReason] : null

  const [form, setForm] = useState({ email: '', password: '' })
  const [errors, setErrors] = useState({})
  const [serverError, setServerError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const handleChange = (event) => {
    const { name, value } = event.target
    setForm((prev) => ({ ...prev, [name]: value }))
    setErrors((prev) => ({ ...prev, [name]: null })) // al escribir se borra el error de ese campo
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setServerError('')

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
      setServerError(getErrorMessage(error)) // ej. "Credenciales incorrectas"
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthCard title="Iniciar sesión">
      <form onSubmit={handleSubmit} noValidate>
        {/* Aviso de por qué se cerró la sesión (ej. cuenta suspendida por un administrador) */}
        {logoutMessage && !serverError && (
          <p role="alert" className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
            {logoutMessage}
          </p>
        )}
        {serverError && (
          <p className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{serverError}</p>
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
        <Link to="/recuperar" className="text-primary hover:underline">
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
