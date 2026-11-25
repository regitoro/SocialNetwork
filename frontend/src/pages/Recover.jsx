import { useState } from 'react'
import { Link } from 'react-router-dom'
import { MailCheck } from 'lucide-react'
import * as authApi from '../api/auth.js'
import { getErrorMessage } from '../api/axios.js'
import { FORGOT_PASSWORD_MESSAGE, LOGIN_PATH } from '../constants/auth.js'
import { validateEmail } from '../utils/validators.js'
import AuthCard from '../components/AuthCard.jsx'
import FormField from '../components/FormField.jsx'
import SubmitButton from '../components/SubmitButton.jsx'

// /recuperar: pide el email y SIEMPRE muestra el mismo mensaje, exista o no la cuenta (así nadie puede averiguar
// qué correos están registrados). El enlace llega por correo SIMULADO (consola del servidor y panel de
// administración → "Correos simulados").
function Recover() {
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [sent, setSent] = useState(false)

  const handleSubmit = async (event) => {
    event.preventDefault()
    const problem = validateEmail(email)
    setError(problem ?? '')
    if (problem) return

    setSubmitting(true)
    try {
      await authApi.forgotPassword(email.trim())
      setSent(true)
    } catch (err) {
      setError(getErrorMessage(err)) // ej. demasiados intentos (429) o sin conexión
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthCard title="Recuperar contraseña">
      {sent ? (
        <div role="status" className="flex flex-col items-center text-center">
          <span className="flex size-14 items-center justify-center rounded-full bg-primary-light text-primary">
            <MailCheck className="size-7" aria-hidden="true" />
          </span>
          <p className="mt-4 text-gray-700">{FORGOT_PASSWORD_MESSAGE}.</p>
          <p className="mt-2 text-sm text-gray-500">El enlace vence en 1 hora y sirve una sola vez.</p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate>
          <p className="mb-4 text-sm text-gray-600">Escribe el correo de tu cuenta y te enviaremos un enlace para cambiar tu contraseña.</p>
          <FormField
            label="Email"
            name="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value)
              setError('')
            }}
            error={error}
          />
          <SubmitButton loading={submitting} loadingText="Enviando...">
            Enviar enlace
          </SubmitButton>
        </form>
      )}
      <p className="mt-4 text-center text-sm">
        <Link to={LOGIN_PATH} className="text-primary hover:underline">
          Volver a iniciar sesión
        </Link>
      </p>
    </AuthCard>
  )
}

export default Recover
