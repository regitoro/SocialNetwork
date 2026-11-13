const { Model, DataTypes } = require('sequelize');

const PROFILE_TABLE = 'profiles';

const ProfileSchema = {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true,
    allowNull: false,
  },
  user_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    unique: true, // relación 1 a 1 con users
    references: { model: 'users', key: 'id' },
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE',
  },
  // Foto de perfil. Si se borra la imagen, el perfil se queda sin avatar (SET NULL).
  avatar_id: {
    type: DataTypes.INTEGER,
    allowNull: true,
    references: { model: 'images', key: 'id' },
    onDelete: 'SET NULL',
    onUpdate: 'CASCADE',
  },
  bio: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
  birthdate: {
    type: DataTypes.DATEONLY, // solo fecha: '2004-05-10'
    allowNull: true,
  },
  // Cuenta privada: sus posts de nivel Amigos solo los ven sus amigos.
  // Cuenta pública: sus posts de nivel Amigos los ve cualquier usuario con sesión.
  is_private: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: true, // las cuentas nuevas empiezan privadas
  },
};

class Profile extends Model {
  static config(sequelize) {
    return {
      sequelize,
      tableName: PROFILE_TABLE,
      modelName: 'Profile',
    };
  }
}

module.exports = { Profile, ProfileSchema, PROFILE_TABLE };
