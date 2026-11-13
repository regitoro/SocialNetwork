// Utilidades compartidas por los scripts de prueba de extremo a extremo (test-posts.js, test-users.js).
// Requieren el backend corriendo (npm run dev) y el seed aplicado (npm run seed).
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
require('dotenv').config({ path: path.join(__dirname, '.env'), quiet: true });
const sequelize = require('./src/libs/sequelize');
const { User, Role, Image } = require('./src/models');
const storage = require('./src/libs/storage');

const API = `http://localhost:${(process.env.PORT || '3001').trim()}/api`;
const suffix = Date.now().toString(36); // hace únicos los usernames y emails de cada corrida

// Ids de los usuarios de prueba (se borran al final aunque la prueba falle)
const createdUsers = [];
const results = { passed: 0, failed: 0 };

// Petición a la API. body: objeto (se manda como JSON) o FormData (multipart; fetch pone el boundary).
async function call(method, url, token, body) {
  const res = await fetch(API + url, {
    method,
    headers: {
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

// Registra un usuario (siempre nace Alumno). Si se pide otro rol, se cambia directo en la BD.
// → { token, user, username }
async function createUser(name, role) {
  const username = `${name}_${suffix}`;
  const email = `${username}@prueba.test`;
  const password = 'password123';
  const reg = await call('POST', '/auth/register', null, { username, email, password });
  if (reg.status !== 201) throw new Error(`No se pudo registrar ${username}: ${reg.data?.message}`);
  createdUsers.push(reg.data.user.id);
  if (role) {
    const roleRow = await Role.findOne({ where: { name: role } });
    await User.update({ role_id: roleRow.id }, { where: { id: reg.data.user.id } });
  }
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
  loginAdmin,
  multipartForm,
  makeImage,
  uploadsCount,
  fileExists,
  fetchImageInfo,
  run,
};
