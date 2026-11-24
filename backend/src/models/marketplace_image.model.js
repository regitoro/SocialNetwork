const { Model, DataTypes } = require('sequelize');

const MARKETPLACE_IMAGE_TABLE = 'marketplace_images';

// Tabla intermedia marketplace_posts ↔ images (como post_images). El orden de las imágenes de un producto es el
// de su id (orden de subida): la primera es la portada.
const MarketplaceImageSchema = {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true,
    allowNull: false,
  },
  marketplace_post_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: { model: 'marketplace_posts', key: 'id' },
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE',
  },
  image_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: { model: 'images', key: 'id' },
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE',
  },
};

class MarketplaceImage extends Model {
  static config(sequelize) {
    return {
      sequelize,
      tableName: MARKETPLACE_IMAGE_TABLE,
      modelName: 'MarketplaceImage',
      indexes: [{ unique: true, fields: ['marketplace_post_id', 'image_id'] }],
    };
  }
}

module.exports = { MarketplaceImage, MarketplaceImageSchema, MARKETPLACE_IMAGE_TABLE };
