const { Model, DataTypes } = require('sequelize');

const RECOVER_TABLE = 'recovers';

// Tokens para recuperar contraseña (se usará más adelante en /recuperar).
const RecoverSchema = {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true,
    allowNull: false,
  },
  user_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: { model: 'users', key: 'id' },
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE',
  },
  token: {
    type: DataTypes.STRING(255),
    allowNull: false,
    unique: true,
  },
  expires_at: {
    type: DataTypes.DATE,
    allowNull: false,
  },
  used_at: {
    type: DataTypes.DATE,
    allowNull: true,
  },
};

class Recover extends Model {
  static config(sequelize) {
    return {
      sequelize,
      tableName: RECOVER_TABLE,
      modelName: 'Recover',
    };
  }
}

module.exports = { Recover, RecoverSchema, RECOVER_TABLE };
