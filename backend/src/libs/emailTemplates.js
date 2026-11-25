// ÚNICO lugar con las plantillas de los correos (simulados, ver libs/mailer.js). Cada función devuelve
// { subject, text, html }: el texto plano (consola y clientes sin HTML) y un HTML sencillo con los mismos datos.

const APP_NAME = 'Red Social Institucional';

// URL del frontend para los enlaces (sin "/" al final)
const frontendUrl = () => (process.env.FRONTEND_URL || 'http://localhost:5173').trim().replace(/\/+$/, '');

// Escapa texto para meterlo en el HTML (un username con "<" no debe romper el correo)
const escapeHtml = (value) =>
  String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);

// Marco HTML común: título, párrafos y (opcional) un botón con enlace
function layout({ title, paragraphs, button }) {
  const body = paragraphs.map((p) => `<p style="margin:0 0 12px">${p}</p>`).join('');
  const action = button
    ? `<p style="margin:20px 0"><a href="${escapeHtml(button.url)}" style="background:#1e3a8a;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:600">${escapeHtml(button.label)}</a></p>
       <p style="margin:0 0 12px;font-size:13px;color:#555">Si el botón no funciona, copia este enlace: <a href="${escapeHtml(button.url)}">${escapeHtml(button.url)}</a></p>`
    : '';
  return `<div style="font-family:Arial,sans-serif;font-size:15px;color:#111;max-width:560px">
  <h2 style="color:#1e3a8a;margin:0 0 16px">${escapeHtml(title)}</h2>
  ${body}${action}
  <p style="margin:24px 0 0;font-size:12px;color:#777">${APP_NAME}</p>
</div>`;
}

// Recuperar contraseña: enlace de un solo uso que vence en `minutes` minutos
function passwordResetEmail({ username, token, minutes }) {
  const url = `${frontendUrl()}/recuperar/${token}`;
  return {
    subject: 'Recupera tu contraseña',
    text: [
      `Hola, ${username}:`,
      '',
      'Recibimos una solicitud para cambiar tu contraseña. Ábrela con este enlace:',
      url,
      '',
      `El enlace sirve una sola vez y vence en ${minutes} minutos. Si no lo pediste, ignora este correo.`,
    ].join('\n'),
    html: layout({
      title: 'Recupera tu contraseña',
      paragraphs: [
        `Hola, <strong>${escapeHtml(username)}</strong>:`,
        'Recibimos una solicitud para cambiar tu contraseña.',
        `El enlace sirve una sola vez y vence en ${minutes} minutos. Si no lo pediste, ignora este correo.`,
      ],
      button: { label: 'Cambiar mi contraseña', url },
    }),
  };
}

// Un Administrador aprobó la cuenta que se registró
function accountApprovedEmail({ username }) {
  const url = `${frontendUrl()}/login`;
  return {
    subject: 'Tu cuenta fue aprobada',
    text: [`Hola, ${username}:`, '', 'Un administrador aprobó tu cuenta. Ya puedes iniciar sesión:', url].join('\n'),
    html: layout({
      title: 'Tu cuenta fue aprobada',
      paragraphs: [`Hola, <strong>${escapeHtml(username)}</strong>:`, 'Un administrador aprobó tu cuenta. Ya puedes iniciar sesión.'],
      button: { label: 'Iniciar sesión', url },
    }),
  };
}

// Contraseña temporal (cuenta creada por un Administrador o contraseña restablecida)
function tempPasswordEmail({ username, email, password, isNewAccount }) {
  const url = `${frontendUrl()}/login`;
  const intro = isNewAccount
    ? 'Un administrador creó tu cuenta en la red social de la institución.'
    : 'Un administrador restableció tu contraseña.';
  return {
    subject: isNewAccount ? 'Tu cuenta fue creada' : 'Tu contraseña fue restablecida',
    text: [
      `Hola, ${username}:`,
      '',
      intro,
      `Correo: ${email}`,
      `Contraseña temporal: ${password}`,
      '',
      'Al iniciar sesión tendrás que cambiarla por una nueva:',
      url,
    ].join('\n'),
    html: layout({
      title: isNewAccount ? 'Tu cuenta fue creada' : 'Tu contraseña fue restablecida',
      paragraphs: [
        `Hola, <strong>${escapeHtml(username)}</strong>:`,
        escapeHtml(intro),
        `Correo: <strong>${escapeHtml(email)}</strong><br>Contraseña temporal: <code style="font-size:16px;background:#f3f4f6;padding:2px 6px;border-radius:4px">${escapeHtml(password)}</code>`,
        'Al iniciar sesión tendrás que cambiarla por una nueva.',
      ],
      button: { label: 'Iniciar sesión', url },
    }),
  };
}

module.exports = { passwordResetEmail, accountApprovedEmail, tempPasswordEmail };
