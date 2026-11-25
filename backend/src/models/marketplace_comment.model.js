const { Model, DataTypes } = require('sequelize');
const { MAX_COMMENT } = require('../libs/marketplace');

const MARKETPLACE_COMMENT_TABLE = 'marketplace_comments';

// Pregunta pública al vendedor de un producto (o su respuesta). Solo se puede comentar mientras el producto está
// disponible; los comentarios anteriores se siguen viendo (lo valida marketplace.service).
const MarketplaceCommentSchema = {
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
  marketplace_post_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: { model: 'marketplace_posts', key: 'id' },
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE',
  },
  // Respuestas (un solo nivel): id de la pregunta RAÍZ; null = pregunta principal. Borrar la raíz borra sus respuestas.
  parent_id: {
    type: DataTypes.INTEGER,
    allowNull: true,
    references: { model: 'marketplace_comments', key: 'id' },
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE',
  },
  content: {
    type: DataTypes.STRING(MAX_COMMENT),
    allowNull: false,
  },
};

class MarketplaceComment extends Model {
  static config(sequelize) {
    return {
      sequelize,
      tableName: MARKETPLACE_COMMENT_TABLE,
      modelName: 'MarketplaceComment',
      indexes: [{ fields: ['marketplace_post_id'] }, { fields: ['parent_id'] }],
    };
  }
}

module.exports = { MarketplaceComment, MarketplaceCommentSchema, MARKETPLACE_COMMENT_TABLE };
