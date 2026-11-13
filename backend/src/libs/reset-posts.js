// SOLO PARA DESARROLLO. Borra TODOS los posts, likes, comentarios y niveles, y reinicia sus ids.
// Se usa cuando cambia el catálogo de niveles (ej. de 4 a 3 niveles) y no vale la pena migrar datos.
// Se corre con: npm run db:reset-posts   (después vuelve a sembrar los niveles con el seed)
// No toca usuarios, roles ni perfiles.
const dotenv = require('dotenv');
dotenv.config({ quiet: true });

const sequelize = require('./sequelize');

async function resetPosts() {
  if (process.env.NODE_ENV === 'production') {
    console.error('Este script no se puede correr en producción.');
    process.exitCode = 1;
    return;
  }
  try {
    // RESTART IDENTITY: los ids vuelven a empezar en 1 (así Institucional queda con id 1)
    await sequelize.query(
      'TRUNCATE TABLE comments, likes, posts, levels RESTART IDENTITY CASCADE'
    );
    console.log('Posts, likes, comentarios y niveles borrados.');
  } catch (error) {
    console.error('Error al limpiar las tablas:', error.message);
    process.exitCode = 1;
  } finally {
    await sequelize.close();
  }
}

resetPosts();
