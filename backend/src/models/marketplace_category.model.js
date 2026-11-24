const { Model, DataTypes } = require('sequelize');
const { MAX_CATEGORY_NAME } = require('../libs/marketplace');

const MARKETPLACE_CATEGORY_TABLE = 'marketplace_categories';

// Categoría de los productos del Marketplace (Libros y apuntes, Electrónica...). Las crea el seed.
// No se puede borrar una categoría con productos (marketplace_posts.category_id es RESTRICT).
const MarketplaceCategorySchema = {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true,
    allowNull: false,
  },
  name: {
    type: DataTypes.STRING(MAX_CATEGORY_NAME),
    allowNull: false,
    unique: true,
  },
};

class MarketplaceCategory extends Model {
  static config(sequelize) {
    return {
      sequelize,
      tableName: MARKETPLACE_CATEGORY_TABLE,
      modelName: 'MarketplaceCategory',
    };
  }
}

module.exports = { MarketplaceCategory, MarketplaceCategorySchema, MARKETPLACE_CATEGORY_TABLE };
