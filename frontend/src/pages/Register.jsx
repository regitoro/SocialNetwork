import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { CheckCircle2 } from 'lucide-react'
import { LOGIN_PATH } from '../constants/auth.js'
import { useAuth } from '../context/AuthContext.jsx'
import { getErrorMessage } from '../api/axios.js'
import { useAuthConfig } from '../hooks/useAuthConfig.js'
import {
  MAX_USERNAME,
  compactErrors,
  emailDomainsHint,
  validateEmail,
  validatePassword,
  validateUsername,
} from '../utils/validators.js'
import AuthCard from '../components/AuthCard.jsx'
import FormField from '../components/FormField.jsx'
import SubmitButton from '../components/SubmitButton.jsx'

const EMPTY_FORM = { username: '', email: '', password: '', confirmPassword: '', birthdate: '' }

// Sin selector de rol: el backend asigna "Alumno" a todos los registros.
function Register() {
  const { register } = useAuth()
  const navigate = useNavigate()
  const { allowedEmailDomains } = useAuthConfig() // solo correos institucionales

  const [form, setForm] = useState(EMPTY_FORM)
  const [errors, setErrors] = useState({})
  const [serverError, setServerError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [created, setCreated] = useState(false) // la cuenta se creó: queda pendiente de aprobación

  const handleChange = (event) => {
    const { name, value } = event.target
    setForm((prev) => ({ ...prev, [name]: value }))
    setErrors((prev) => ({ ...prev, [name]: null }))
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setServerError('')

    const newErrors = compactErrors({
      username: validateUsername(form.username),
      email: validateEmail(form.email, { allowedDomains: allowedEmailDomains }),
      password: validatePassword(form.password),
      // Solo se valida aquí, no se envía al backend
      confirmPassword:
        form.confirmPassword !== form.password ? 'Las contraseñas no coinciden' : null,
    })
    setErrors(newErrors)
    if (Object.keys(newErrors).length > 0) return

    setSubmitting(true)
    try {
      // La cuenta queda PENDIENTE: no se inicia sesión hasta que un Administrador la apruebe
      await register({
        username: form.username.trim(),
        email: form.email.trim(),
        password: form.password,
        birthdate: form.birthdate || undefined, // opcional
      })
      setCreated(true)
    } catch (error) {
      setServerError(getErrorMessage(error)) // ej. "El email ya está registrado"
    } finally {
      setSubmitting(false)
    }
  }

  if (created) {
    return (
      <AuthCard title="¡Cuenta creada!">
        <div role="status" className="flex flex-col items-center text-center">
          <span className="flex size-14 items-center justify-center rounded-full bg-green-100 text-green-700">
            <CheckCircle2 className="size-8" aria-hidden="true" />
          </span>
          <p className="mt-4 text-gray-700">Un administrador debe aprobarla antes de que puedas entrar.</p>
          <p className="mt-2 text-sm text-gray-500">Te avisaremos por correo cuando esté lista.</p>
          <button
            type="button"
            onClick={() => navigate(LOGIN_PATH)}
            className="mt-6 w-full rounded-lg bg-primary py-2 font-semibold text-white hover:bg-primary-dark"
          >
            Ir a iniciar sesión
          </button>
        </div>
      </AuthCard>
    )
  }

  return (
    <AuthCard title="Crear cuenta">
      <form onSubmit={handleSubmit} noValidate>
        {serverError && (
          <p className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{serverError}</p>
        )}

        <FormField
          label="Nombre de usuario"
          name="username"
          autoComplete="username"
          maxLength={MAX_USERNAME}
          value={form.username}
          onChange={handleChange}
          error={errors.username}
        />
        <FormField
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          value={form.email}
          onChange={handleChange}
          error={errors.email}
          hint={emailDomainsHint(allowedEmailDomains)}
        />
        <FormField
          label="Contraseña"
          name="password"
          type="password"
          autoComplete="new-password"
          value={form.password}
          onChange={handleChange}
          error={errors.password}
        />
        <FormField
          label="Confirmar contraseña"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          value={form.confirmPassword}
          onChange={handleChange}
          error={errors.confirmPassword}
        />
        <FormField
          label="Fecha de nacimiento (opcional)"
          name="birthdate"
          type="date"
          value={form.birthdate}
          onChange={handleChange}
          error={errors.birthdate}
        />

        <SubmitButton loading={submitting} loadingText="Creando cuenta...">
          Crear cuenta
        </SubmitButton>
      </form>

      <p className="mt-4 text-center text-sm text-gray-600">
        ¿Ya tienes cuenta?{' '}
        <Link to="/login" className="font-semibold text-primary hover:underline">
          Inicia sesión
        </Link>
      </p>
    </AuthCard>
  )
}

export default Register
