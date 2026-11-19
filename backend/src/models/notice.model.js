const { Model, DataTypes } = require('sequelize');
const { NOTICE_PRIORITIES, MAX_NOTICE_TITLE } = require('../libs/notices');

const NOTICE_TABLE = 'notices';

// Aviso oficial de la institución (lo publican Administrador y Administrativo; lo leen todos).
// user_id es el autor. ON DELETE RESTRICT: no se puede borrar un usuario que tiene noticias
// (son comunicados oficiales; por eso también se siguen viendo si el autor está suspendido).
const NoticeSchema = {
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
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
  },
  title: {
    type: DataTypes.STRING(MAX_NOTICE_TITLE),
    allowNull: false,
  },
  content: {
    type: DataTypes.TEXT,
    allowNull: false,
  },
  priority: {
    type: DataTypes.ENUM(...Object.values(NOTICE_PRIORITIES)),
    allowNull: false,
    defaultValue: NOTICE_PRIORITIES.MEDIUM,
  },
};

class Notice extends Model {
  static config(sequelize) {
    return {
      sequelize,
      tableName: NOTICE_TABLE,
      modelName: 'Notice',
      indexes: [
        // Lista del más reciente al más antiguo y la noticia destacada de los últimos días
        { fields: ['created_at'] },
        // Filtro por prioridad
        { fields: ['priority'] },
      ],
    };
  }
}

module.exports = { Notice, NoticeSchema, NOTICE_TABLE };
