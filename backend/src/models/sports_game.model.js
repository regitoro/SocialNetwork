const { Model, DataTypes } = require('sequelize');
const { SPORT_TYPES, GAME_STATUS, VENUE_TYPE_VALUES, DEFAULT_VENUE_TYPE, MAX_TITLE, MAX_TEAM, MAX_LOCATION } = require('../libs/sports');

const SPORTS_GAME_TABLE = 'sports_games';

// Un partido (próximo o con resultado). Lo crean, editan y borran Administrador y Administrativo.
// game_date es DATEONLY (texto 'YYYY-MM-DD'); game_time (hora de inicio) es obligatoria.
// home_score y away_score solo tienen valor cuando status = finished.
// Lugar (venue_type, ver VENUE_TYPES en libs/sports.js); lo que no corresponde al tipo se guarda como null:
// - court: court_id y end_time obligatorios (si se borra la cancha, court_id queda en null); location null.
// - auditorium: court_id y location null.
// - uvaq_other: location obligatorio. - external: location opcional.
// end_time (hora de fin) solo en court; con ella el partido aparta la cancha sola (court_reservations.game_id).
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
  end_time: {
    type: DataTypes.TIME,
    allowNull: true,
  },
  venue_type: {
    type: DataTypes.ENUM(...VENUE_TYPE_VALUES),
    allowNull: false,
    defaultValue: DEFAULT_VENUE_TYPE,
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
