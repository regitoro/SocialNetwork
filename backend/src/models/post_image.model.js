const { Model, DataTypes } = require('sequelize');

const POST_IMAGE_TABLE = 'post_images';

// Tabla intermedia posts ↔ images. El orden de las imágenes de un post es el de su id (orden de subida).
const PostImageSchema = {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true,
    allowNull: false,
  },
  post_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: { model: 'posts', key: 'id' },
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

class PostImage extends Model {
  static config(sequelize) {
    return {
      sequelize,
      tableName: POST_IMAGE_TABLE,
      modelName: 'PostImage',
      indexes: [{ unique: true, fields: ['post_id', 'image_id'] }],
    };
  }
}

module.exports = { PostImage, PostImageSchema, POST_IMAGE_TABLE };
