const { Model, DataTypes } = require('sequelize');

const IMAGE_TABLE = 'images';

// Una imagen subida por un usuario. El archivo lo maneja libs/storage.js;
// aquí solo se guarda su "path" (lo que devolvió storage.saveImage).
// Se reutiliza en posts (post_images), avatar (profiles.avatar_id) y, más adelante, álbumes y Marketplace.
const ImageSchema = {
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
  // FK a albums.id. La relación se agrega cuando exista el modelo Album.
  album_id: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
  image_path: {
    type: DataTypes.STRING(500),
    allowNull: false,
  },
  mime_type: {
    type: DataTypes.STRING(50),
    allowNull: true,
  },
  size: {
    type: DataTypes.INTEGER, // bytes (ya procesada)
    allowNull: true,
  },
};

class Image extends Model {
  static config(sequelize) {
    return {
      sequelize,
      tableName: IMAGE_TABLE,
      modelName: 'Image',
    };
  }
}

module.exports = { Image, ImageSchema, IMAGE_TABLE };
