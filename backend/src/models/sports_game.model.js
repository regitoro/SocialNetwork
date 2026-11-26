const { Model, DataTypes } = require('sequelize');
const { SPORT_TYPES, GAME_STATUS, MAX_TITLE, MAX_TEAM, MAX_LOCATION } = require('../libs/sports');

const SPORTS_GAME_TABLE = 'sports_games';

// Un partido (próximo o con resultado). Lo crean, editan y borran Administrador y Administrativo.
// game_date es DATEONLY (texto 'YYYY-MM-DD'); game_time (hora de inicio) es obligatoria.
// home_score y away_score solo tienen valor cuando status = finished.
// court_id (opcional): cancha donde se juega (si se borra la cancha, queda en null).
const SportsGameSchema = {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true,
    allowNull: false,
  },
  sport: {
    type: DataTypes.ENUM(...SPORT_TYPES),
    allowNull: false,
  },
  title: {
    type: DataTypes.STRING(MAX_TITLE),
    allowNull: false,
  },
  home_team: {
    type: DataTypes.STRING(MAX_TEAM),
    allowNull: false,
  },
  away_team: {
    type: DataTypes.STRING(MAX_TEAM),
    allowNull: false,
  },
  game_date: {
    type: DataTypes.DATEONLY,
    allowNull: false,
  },
  game_time: {
    type: DataTypes.TIME,
    allowNull: false,
  },
  location: {
    type: DataTypes.STRING(MAX_LOCATION),
    allowNull: true,
  },
  court_id: {
    type: DataTypes.INTEGER,
    allowNull: true,
    references: { model: 'courts', key: 'id' },
    onDelete: 'SET NULL',
    onUpdate: 'CASCADE',
  },
  status: {
    type: DataTypes.ENUM(...Object.values(GAME_STATUS)),
    allowNull: false,
    defaultValue: GAME_STATUS.SCHEDULED,
  },
  home_score: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
  away_score: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
  description: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
  // RESTRICT: no se puede borrar un usuario que creó partidos
  created_by: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: { model: 'users', key: 'id' },
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
  },
};

class SportsGame extends Model {
  static config(sequelize) {
    return {
      sequelize,
      tableName: SPORTS_GAME_TABLE,
      modelName: 'SportsGame',
      indexes: [{ fields: ['game_date'] }, { fields: ['sport'] }],
    };
  }
}

module.exports = { SportsGame, SportsGameSchema, SPORTS_GAME_TABLE };
