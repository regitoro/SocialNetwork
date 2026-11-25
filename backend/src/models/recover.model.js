const { Model, DataTypes } = require('sequelize');

const RECOVER_TABLE = 'recovers';

// Enlaces para recuperar contraseña (/recuperar/:token). token guarda SOLO el hash SHA-256 del token que va en el
// enlace (si alguien lee la tabla, no puede usar los enlaces). Sirven una vez (used_at) y vencen en 1 hora.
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
