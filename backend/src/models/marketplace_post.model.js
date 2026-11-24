const { Model, DataTypes } = require('sequelize');
const { MAX_TITLE } = require('../libs/marketplace');

const MARKETPLACE_POST_TABLE = 'marketplace_posts';

// Un producto (o servicio) del Marketplace. Lo publica cualquier rol; solo su vendedor (user_id) lo edita.
// price: decimal(10,2), 0 = gratis (Sequelize lo devuelve como texto: usar toPrice de libs/marketplace.js).
// is_available false = vendido o no disponible (se oculta de la lista por defecto).
// Sus imágenes están en marketplace_images (de 1 a 4, no se editan).
const MarketplacePostSchema = {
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
  category_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: { model: 'marketplace_categories', key: 'id' },
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
  },
  title: {
    type: DataTypes.STRING(MAX_TITLE),
    allowNull: false,
  },
  description: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
  price: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false,
    defaultValue: 0,
  },
  is_available: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: true,
  },
};

class MarketplacePost extends Model {
  static config(sequelize) {
    return {
      sequelize,
      tableName: MARKETPLACE_POST_TABLE,
      modelName: 'MarketplacePost',
      indexes: [{ fields: ['category_id'] }, { fields: ['is_available'] }, { fields: ['created_at'] }],
    };
  }
}

module.exports = { MarketplacePost, MarketplacePostSchema, MARKETPLACE_POST_TABLE };
