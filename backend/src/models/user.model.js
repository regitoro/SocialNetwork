const { Model, DataTypes } = require('sequelize');

const USER_TABLE = 'users';

const UserSchema = {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true,
    allowNull: false,
  },
  role_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 1, // 1 = Alumno (ver seed)
    references: { model: 'roles', key: 'id' },
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
  },
  // Se genera del correo (usernameFromEmail en libs/auth.js): nadie lo escribe ni lo cambia
  username: {
    type: DataTypes.STRING(100),
    allowNull: false,
    unique: true,
  },
  // Nombre principal en toda la app. Lo escribe el usuario al registrarse; solo un Administrador lo corrige
  full_name: {
    type: DataTypes.STRING(150),
    allowNull: false,
  },
  email: {
    type: DataTypes.STRING(150),
    allowNull: false,
    unique: true,
  },
  password_hash: {
    type: DataTypes.STRING(255),
    allowNull: false,
  },
  is_active: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: true, // false = suspendido
  },
  // false = pendiente: se registró y un Administrador todavía no aprueba su cuenta (no puede iniciar sesión)
  is_approved: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false,
  },
  // true = tiene una contraseña temporal (la creó o restableció un Administrador): debe cambiarla antes de usar la app
  must_change_password: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false,
  },
  // Última vez que cambió la contraseña: los tokens emitidos ANTES (iat) dejan de servir (cierra las otras sesiones)
  password_changed_at: {
    type: DataTypes.DATE,
    allowNull: true,
  },
};

class User extends Model {
  static config(sequelize) {
    return {
      sequelize,
      tableName: USER_TABLE,
      modelName: 'User',
      // Por defecto NUNCA se lee el hash de la contraseña
      defaultScope: {
        attributes: { exclude: ['password_hash'] },
      },
      scopes: {
        // Solo para el login: User.scope('withPassword').findOne(...)
        withPassword: {
          attributes: { include: ['password_hash'] },
        },
      },
    };
  }
}

module.exports = { User, UserSchema, USER_TABLE };
