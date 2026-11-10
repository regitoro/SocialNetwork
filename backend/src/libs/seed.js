// Datos iniciales. Se corre con: npm run seed
// Es idempotente: si se corre varias veces no duplica nada.
const dotenv = require('dotenv');
dotenv.config({ quiet: true });

const bcrypt = require('bcryptjs');
const sequelize = require('./sequelize');
const { Role, User, Profile } = require('../models');
const { ROLES } = require('./roles');

// Orden exacto: Alumno debe quedar con id 1 (default de users.role_id)
const ROLE_ORDER = [ROLES.ALUMNO, ROLES.DOCENTE, ROLES.ADMINISTRATIVO, ROLES.ADMINISTRADOR];

async function seedRoles() {
  const roles = {};
  // Uno por uno (no en paralelo) para respetar el orden de los ids
  for (const name of ROLE_ORDER) {
    const [role, created] = await Role.findOrCreate({ where: { name } });
    roles[name] = role;
    console.log(`  Rol ${name} (id ${role.id}) ${created ? 'creado' : 'ya existía'}`);
  }
  if (roles[ROLES.ALUMNO].id !== 1) {
    console.warn(`  ADVERTENCIA: ${ROLES.ALUMNO} no tiene id 1. Revisa la tabla roles.`);
  }
  return roles;
}

async function seedAdmin(adminRole) {
  const { ADMIN_EMAIL, ADMIN_USERNAME, ADMIN_PASSWORD } = process.env;
  if (!ADMIN_EMAIL || !ADMIN_USERNAME || !ADMIN_PASSWORD) {
    throw new Error('Faltan ADMIN_EMAIL, ADMIN_USERNAME o ADMIN_PASSWORD en el .env');
  }

  const email = ADMIN_EMAIL.trim().toLowerCase();
  const existing = await User.findOne({ where: { email } });
  if (existing) {
    console.log(`  Administrador ${email} ya existía`);
    return;
  }

  await sequelize.transaction(async (transaction) => {
    const admin = await User.create(
      {
        username: ADMIN_USERNAME.trim(),
        email,
        password_hash: await bcrypt.hash(ADMIN_PASSWORD, 10),
        role_id: adminRole.id,
      },
      { transaction }
    );
    await Profile.create({ user_id: admin.id }, { transaction });
  });
  console.log(`  Administrador ${email} creado`);
}

async function seed() {
  try {
    await sequelize.authenticate();
    await sequelize.sync();
    console.log('Sembrando datos...');
    const roles = await seedRoles();
    await seedAdmin(roles[ROLES.ADMINISTRADOR]);
    console.log('Seed terminado.');
  } catch (error) {
    console.error('Error en el seed:', error.message);
    process.exitCode = 1;
  } finally {
    await sequelize.close();
  }
}

seed();
