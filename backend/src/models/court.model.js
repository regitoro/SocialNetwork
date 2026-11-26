const { Model, DataTypes } = require('sequelize');
const { SPORT_TYPES, MAX_COURT_NAME } = require('../libs/sports');

const COURT_TABLE = 'courts';

// Una cancha que se puede apartar. is_active = false: ya no aparece para los usuarios ni acepta solicitudes
// (sus apartados se conservan). Las gestionan Administrador y Administrativo.
const CourtSchema = {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true,
    allowNull: false,
  },
  name: {
    type: DataTypes.STRING(MAX_COURT_NAME),
    allowNull: false,
    unique: true,
  },
  sport: {
    type: DataTypes.ENUM(...SPORT_TYPES),
    allowNull: false,
  },
  is_active: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: true,
  },
};

class Court extends Model {
  static config(sequelize) {
    return { sequelize, tableName: COURT_TABLE, modelName: 'Court' };
  }
}

module.exports = { Court, CourtSchema, COURT_TABLE };
