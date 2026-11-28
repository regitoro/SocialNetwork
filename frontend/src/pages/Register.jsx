import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { CheckCircle2 } from 'lucide-react'
import { LOGIN_PATH } from '../constants/auth.js'
import { useAuth } from '../context/AuthContext.jsx'
import { getErrorMessage } from '../api/axios.js'
import { useAuthConfig } from '../hooks/useAuthConfig.js'
import {
  MAX_FULL_NAME,
  compactErrors,
  emailDomainsHint,
  normalizeFullName,
  validateEmail,
  validateFullName,
  validatePassword,
} from '../utils/validators.js'
import { EMAIL_NOT_USABLE_MESSAGE, usernameFromEmail } from '../utils/username.js'
import UsernamePreview from '../components/users/UsernamePreview.jsx'
import AuthScene from '../components/auth/AuthScene.jsx'
import AuthField from '../components/auth/AuthField.jsx'
import { AuthNotice, AuthSubmitButton } from '../components/auth/AuthControls.jsx'
import { AUTH_ACCENT_LINK, AUTH_PRIMARY_BUTTON } from '../components/auth/authStyles.js'

const EMPTY_FORM = { full_name: '', email: '', password: '', confirmPassword: '', birthdate: '' }

// Sin selector de rol: el backend asigna "Alumno" a todos los registros. El usuario escribe su NOMBRE COMPLETO; el
// nombre de usuario se genera del correo (la vista previa "Tu usuario será @regi123" va debajo del correo).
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
      full_name: validateFullName(form.full_name),
      email:
        validateEmail(form.email, { allowedDomains: allowedEmailDomains }) ??
        (usernameFromEmail(form.email) ? null : EMAIL_NOT_USABLE_MESSAGE),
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
        full_name: normalizeFullName(form.full_name),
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
      <AuthScene pageTitle="Cuenta creada" title="¡Cuenta creada!">
        <div role="status" className="mt-6">
          <CheckCircle2 className="size-9 text-green-400" aria-hidden="true" />
          <p className="mt-4 leading-relaxed text-white/90">
            Un administrador debe aprobarla antes de que puedas entrar.
          </p>
          <p className="mt-2 text-sm text-white/65">Te avisaremos por correo cuando esté lista.</p>
          <button type="button" onClick={() => navigate(LOGIN_PATH)} className={`mt-8 ${AUTH_PRIMARY_BUTTON}`}>
            Ir a iniciar sesión
          </button>
        </div>
      </AuthScene>
    )
  }

  return (
    <AuthScene
      pageTitle="Crear cuenta"
      title="Crea tu cuenta"
      subtitle="Un administrador la aprobará antes de tu primer ingreso."
    >
      <form onSubmit={handleSubmit} noValidate className="mt-8">
        {serverError && <AuthNotice tone="error">{serverError}</AuthNotice>}

        <AuthField
          label="Nombre completo"
          name="full_name"
          autoComplete="name"
          maxLength={MAX_FULL_NAME}
          placeholder="Ej. Ana Martínez López"
          value={form.full_name}
          onChange={handleChange}
          error={errors.full_name}
        />
        <AuthField
          label="Correo"
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          value={form.email}
          onChange={handleChange}
          error={errors.email}
          hint={
            <>
              {emailDomainsHint(allowedEmailDomains)}
              <UsernamePreview email={form.email} tone="auth" />
            </>
          }
        />
        <AuthField
          label="Contraseña"
          name="password"
          type="password"
          autoComplete="new-password"
          value={form.password}
          onChange={handleChange}
          error={errors.password}
        />
        <AuthField
          label="Confirmar contraseña"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          value={form.confirmPassword}
          onChange={handleChange}
          error={errors.confirmPassword}
        />
        <AuthField
          label="Fecha de nacimiento (opcional)"
          name="birthdate"
          type="date"
          value={form.birthdate}
          onChange={handleChange}
          error={errors.birthdate}
        />

        <div className="pt-1">
          <AuthSubmitButton loading={submitting} loadingText="Creando cuenta...">
            Crear cuenta
          </AuthSubmitButton>
        </div>
      </form>

      <p className="mt-7 text-center text-sm text-white/65">
        ¿Ya tienes cuenta?{' '}
        <Link to={LOGIN_PATH} className={AUTH_ACCENT_LINK}>
          Inicia sesión
        </Link>
      </p>
    </AuthScene>
  )
}

export default Register
