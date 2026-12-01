const { Model, DataTypes } = require('sequelize');

const MODERATION_ACTION_IMAGE_TABLE = 'moderation_action_images';

// Tabla intermedia moderation_actions ↔ images: las imágenes del contenido de un aviso de moderación (post o
// producto), para que el usuario las siga viendo aunque el contenido ya se haya borrado. Mientras una imagen esté
// aquí, deleteImagesIfUnused (media.service) NO la borra. El orden es el de su id (el del contenido original).
const ModerationActionImageSchema = {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true,
    allowNull: false,
  },
  moderation_action_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: { model: 'moderation_actions', key: 'id' },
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

class ModerationActionImage extends Model {
  static config(sequelize) {
    return {
      sequelize,
      tableName: MODERATION_ACTION_IMAGE_TABLE,
      modelName: 'ModerationActionImage',
      indexes: [{ unique: true, fields: ['moderation_action_id', 'image_id'] }],
    };
  }
}

module.exports = { ModerationActionImage, ModerationActionImageSchema, MODERATION_ACTION_IMAGE_TABLE };
