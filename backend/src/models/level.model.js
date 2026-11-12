const { Model, DataTypes } = require('sequelize');

const LEVEL_TABLE = 'levels';

// Niveles de visibilidad de los posts (ver libs/levels.js).
const LevelSchema = {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true,
    allowNull: false,
  },
  name: {
    type: DataTypes.STRING(50),
    allowNull: false,
    unique: true,
  },
};

class Level extends Model {
  static config(sequelize) {
    return {
      sequelize,
      tableName: LEVEL_TABLE,
      modelName: 'Level',
    };
  }
}

module.exports = { Level, LevelSchema, LEVEL_TABLE };
