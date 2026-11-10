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
  // FK a images.id. La relación se agrega cuando exista el modelo Image (dominio media).
  avatar_id: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
  bio: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
  birthdate: {
    type: DataTypes.DATEONLY, // solo fecha: '2004-05-10'
    allowNull: true,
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
