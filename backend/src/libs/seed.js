// Datos iniciales. Se corre con: npm run seed  (también lo usa npm run db:reset)
// Es idempotente: si se corre varias veces no duplica nada.
const dotenv = require('dotenv');
dotenv.config({ quiet: true });

const bcrypt = require('bcryptjs');
const sequelize = require('./sequelize');
const { Role, User, Profile, Level, CalendarCategory, MarketplaceCategory, Court } = require('../models');
const { ROLES } = require('./roles');
const { LEVELS } = require('./levels');
const { DEFAULT_CATEGORIES, CATEGORY_COLORS } = require('./calendar');
const { DEFAULT_MARKETPLACE_CATEGORIES } = require('./marketplace');
const { DEFAULT_COURTS } = require('./sports');
const { normalizeEmail, isAllowedEmail, emailDomainsMessage } = require('./auth');

// Orden exacto: Alumno debe quedar con id 1 (default de users.role_id)
const ROLE_ORDER = [ROLES.ALUMNO, ROLES.DOCENTE, ROLES.ADMINISTRATIVO, ROLES.ADMINISTRADOR];

// Orden exacto: Institucional debe quedar con id 1 (default de posts.level_id)
const LEVEL_ORDER = [LEVELS.INSTITUCIONAL, LEVELS.AMIGOS, LEVELS.PRIVADO];

// Crea (si no existen) los registros de un catálogo { id, name } en el orden dado.
// Devuelve { nombre: registro }. label solo se usa para los mensajes de consola.
async function seedCatalog(Model, names, label) {
  const records = {};
  // Uno por uno (no en paralelo) para respetar el orden de los ids
  for (const name of names) {
    const [record, created] = await Model.findOrCreate({ where: { name } });
    records[name] = record;
    console.log(`  ${label} ${name} (id ${record.id}) ${created ? 'creado' : 'ya existía'}`);
  }
  if (records[names[0]].id !== 1) {
    console.warn(`  ADVERTENCIA: ${label} ${names[0]} no tiene id 1. Revisa la tabla ${Model.tableName}.`);
  }
  return records;
}

// Devuelve el administrador (el que ya existía o el que se creó)
async function seedAdmin(adminRole) {
  const { ADMIN_EMAIL, ADMIN_USERNAME, ADMIN_PASSWORD } = process.env;
  if (!ADMIN_EMAIL || !ADMIN_USERNAME || !ADMIN_PASSWORD) {
    throw new Error('Faltan ADMIN_EMAIL, ADMIN_USERNAME o ADMIN_PASSWORD en el .env');
  }

  const email = normalizeEmail(ADMIN_EMAIL);
  // El administrador también debe tener un correo institucional (misma regla que el registro)
  if (!isAllowedEmail(email)) {
    throw new Error(`ADMIN_EMAIL (${email}) no es un correo institucional. ${emailDomainsMessage()}: cámbialo en el .env`);
  }
  const existing = await User.findOne({ where: { email } });
  if (existing) {
    // Datos de antes de la aprobación de cuentas: el administrador del seed siempre queda aprobado
    if (!existing.is_approved) await existing.update({ is_approved: true });
    console.log(`  Administrador ${email} ya existía`);
    return existing;
  }

  const admin = await sequelize.transaction(async (transaction) => {
    const created = await User.create(
      {
        username: ADMIN_USERNAME.trim(),
        email,
        password_hash: await bcrypt.hash(ADMIN_PASSWORD, 10),
        role_id: adminRole.id,
        is_approved: true, // el administrador inicial no necesita que nadie lo apruebe
      },
      { transaction }
    );
    await Profile.create({ user_id: created.id }, { transaction });
    return created;
  });
  console.log(`  Administrador ${email} creado`);
  return admin;
}

// Categorías iniciales del calendario (por nombre). created_by = el administrador del seed.
// Si ya existe, solo se le corrige el color cuando no es de CATEGORY_COLORS (datos de antes de las paletas).
async function seedCalendarCategories(admin) {
  for (const { name, color } of DEFAULT_CATEGORIES) {
    const [category, created] = await CalendarCategory.findOrCreate({
      where: { name },
      defaults: { color, created_by: admin.id },
    });
    if (!created && !CATEGORY_COLORS.includes(category.color)) {
      await category.update({ color });
      console.log(`  Categoría del calendario ${name}: color actualizado a ${color}`);
      continue;
    }
    console.log(`  Categoría del calendario ${name} ${created ? 'creada' : 'ya existía'}`);
  }
}

// Categorías iniciales del Marketplace (por nombre: si ya existe, no se toca)
async function seedMarketplaceCategories() {
  for (const name of DEFAULT_MARKETPLACE_CATEGORIES) {
    const [, created] = await MarketplaceCategory.findOrCreate({ where: { name } });
    console.log(`  Categoría del marketplace ${name} ${created ? 'creada' : 'ya existía'}`);
  }
}

// Canchas iniciales de Deportes (por nombre: si ya existe, no se toca)
async function seedCourts() {
  for (const { name, sport } of DEFAULT_COURTS) {
    const [, created] = await Court.findOrCreate({ where: { name }, defaults: { sport } });
    console.log(`  Cancha ${name} ${created ? 'creada' : 'ya existía'}`);
  }
}

// Siembra todo, en orden. No abre ni cierra la conexión: eso lo hace quien la llama.
async function runSeed() {
  console.log('Sembrando datos...');
  const roles = await seedCatalog(Role, ROLE_ORDER, 'Rol');
  await seedCatalog(Level, LEVEL_ORDER, 'Nivel');
  const admin = await seedAdmin(roles[ROLES.ADMINISTRADOR]);
  await seedCalendarCategories(admin);
  await seedMarketplaceCategories();
  await seedCourts();
  console.log('Seed terminado.');
}

// npm run seed: crea las tablas que falten y siembra
async function main() {
  try {
    await sequelize.authenticate();
    await sequelize.sync();
    await runSeed();
  } catch (error) {
    console.error('Error en el seed:', error.message);
    process.exitCode = 1;
  } finally {
    await sequelize.close();
  }
}

// Solo se ejecuta solo si se corre directamente (node seed.js), no cuando otro archivo lo importa
if (require.main === module) main();

module.exports = { runSeed };
