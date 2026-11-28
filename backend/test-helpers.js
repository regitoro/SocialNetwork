// Utilidades compartidas por los scripts de prueba de extremo a extremo (test-posts.js, test-users.js).
// Requieren el backend corriendo (npm run dev) y el seed aplicado (npm run seed).
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
require('dotenv').config({ path: path.join(__dirname, '.env'), quiet: true });
const sequelize = require('./src/libs/sequelize');
const { User, Role, Image, SimulatedEmail } = require('./src/models');
const storage = require('./src/libs/storage');

const API = `http://localhost:${(process.env.PORT || '3001').trim()}/api`;
const suffix = Date.now().toString(36); // hace únicos los usernames y emails de cada corrida

// Ids de los usuarios de prueba (se borran al final aunque la prueba falle)
const createdUsers = [];
const results = { passed: 0, failed: 0 };

// Petición a la API. body: objeto (se manda como JSON) o FormData (multipart; fetch pone el boundary).
// Los registros llevan cada uno su propio contador de rate limit (X-Test-Rate-Key, solo en desarrollo): las pruebas
// registran muchos usuarios seguidos y el límite de 5 por hora las bloquearía. test-auth.js prueba el límite aparte.
let registerCount = 0;

async function call(method, url, token, body, extraHeaders = {}) {
  const testRateKey = url === '/auth/register' && !extraHeaders['X-Test-Rate-Key'] ? { 'X-Test-Rate-Key': `register-${suffix}-${++registerCount}` } : {};
  const res = await fetch(API + url, {
    method,
    headers: {
      ...testRateKey,
      ...extraHeaders,
      ...(body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  return { status: res.status, data: text ? JSON.parse(text) : null };
}

function check(label, condition, detail) {
  if (condition) results.passed++;
  else results.failed++;
  console.log(`${condition ? 'OK  ' : 'FALLA'} ${label}${detail ? `  → ${detail}` : ''}`);
}

function show(title, response) {
  console.log(`\n--- ${title} (HTTP ${response.status})`);
  console.log(JSON.stringify(response.data, null, 2));
}

// Marca un usuario para borrarlo al final (por si una prueba lo crea sin createUser)
const trackUser = (id) => createdUsers.push(id);

// Nombre completo válido (solo letras) para un usuario de prueba: 'c_admvo2' → 'Prueba C Admvo'
function fullNameFor(name) {
  const words = name.replace(/[^a-zA-Z]+/g, ' ').trim().split(' ').filter(Boolean);
  return ['Prueba', ...words.map((w) => w[0].toUpperCase() + w.slice(1))].join(' ');
}

// Registra un usuario (siempre nace Alumno y PENDIENTE de aprobación) y lo aprueba directo en la BD (las pruebas de
// la aprobación están en test-auth.js). Si se pide otro rol, también se cambia en la BD. → { token, user, username }
async function createUser(name, role) {
  // El username ya no se manda: el backend lo genera del correo (la parte antes de la @, en minúsculas)
  const username = `${name}_${suffix}`.toLowerCase();
  const email = `${username}@uvaq.edu.mx`;
  const password = 'password123';
  const reg = await call('POST', '/auth/register', null, { full_name: fullNameFor(name), email, password });
  if (reg.status !== 201) throw new Error(`No se pudo registrar ${username}: ${reg.data?.message}`);
  const created = await User.findOne({ where: { email }, attributes: ['id'] });
  createdUsers.push(created.id);
  const changes = { is_approved: true };
  if (role) {
    const roleRow = await Role.findOne({ where: { name: role } });
    changes.role_id = roleRow.id;
  }
  await User.update(changes, { where: { id: created.id } });
  const { data } = await call('POST', '/auth/login', null, { email, password });
  return { token: data.token, user: data.user, username };
}

async function loginAdmin() {
  const { data } = await call('POST', '/auth/login', null, {
    email: process.env.ADMIN_EMAIL.trim(),
    password: process.env.ADMIN_PASSWORD.trim(),
  });
  return { token: data.token, user: data.user };
}

// FormData para endpoints multipart. fields: { campo: valor }, files: [{ name, type, buffer }]
function multipartForm(fields = {}, files = [], fileField = 'images') {
  const form = new FormData();
  Object.entries(fields).forEach(([key, value]) => {
    if (value !== undefined) form.append(key, String(value));
  });
  files.forEach((file) => form.append(fileField, new Blob([file.buffer], { type: file.type }), file.name));
  return form;
}

// Imagen de prueba generada al momento → { name, type, buffer }
async function makeImage({ width = 300, height = 300, color = '#1e3a8a', format = 'png' } = {}) {
  const image = sharp({ create: { width, height, channels: 3, background: color } });
  const buffer = await (format === 'jpeg' ? image.jpeg() : image.png()).toBuffer();
  return { name: `prueba.${format === 'jpeg' ? 'jpg' : 'png'}`, type: `image/${format}`, buffer };
}

// Archivos en uploads/
const uploadsCount = () => (fs.existsSync(storage.UPLOADS_DIR) ? fs.readdirSync(storage.UPLOADS_DIR).length : 0);
const fileExists = (url) => fs.existsSync(path.join(storage.UPLOADS_DIR, path.basename(url)));

// Descarga una imagen publicada y devuelve sus metadatos (formato, tamaño, EXIF)
async function fetchImageInfo(url) {
  const res = await fetch(url);
  const buffer = Buffer.from(await res.arrayBuffer());
  return { status: res.status, type: res.headers.get('content-type'), meta: await sharp(buffer).metadata() };
}

// Ejecuta la prueba, imprime el resultado y SIEMPRE limpia los usuarios de prueba.
// images.user_id tiene ON DELETE CASCADE (borra las filas, no los archivos): por eso primero los archivos.
async function run(main) {
  try {
    await main();
  } catch (error) {
    results.failed++;
    console.error('Error en la prueba:', error);
  } finally {
    console.log(`\nResultado: ${results.passed} OK, ${results.failed} fallas`);
    if (createdUsers.length) {
      const images = await Image.findAll({ where: { user_id: createdUsers }, attributes: ['image_path'] });
      // Sus correos simulados (al borrar al usuario quedarían con user_id null y se acumularían en el panel)
      await SimulatedEmail.destroy({ where: { user_id: createdUsers } });
      await Promise.all(images.map((image) => storage.deleteImage(image.image_path)));
      const deleted = await User.destroy({ where: { id: createdUsers } });
      console.log(`Limpieza: ${deleted} usuarios y ${images.length} archivos de prueba borrados`);
    }
    await sequelize.close();
    process.exitCode = results.failed ? 1 : 0;
  }
}

module.exports = {
  suffix,
  call,
  check,
  show,
  createUser,
  trackUser,
  loginAdmin,
  multipartForm,
  makeImage,
  uploadsCount,
  fileExists,
  fetchImageInfo,
  run,
};
