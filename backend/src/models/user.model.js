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
  username: {
    type: DataTypes.STRING(100),
    allowNull: false,
    unique: true,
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
