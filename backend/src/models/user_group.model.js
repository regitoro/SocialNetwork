const { Model, DataTypes } = require('sequelize');
const { GROUP_TYPES, MAX_GROUP_NAME } = require('../libs/groups');

const USER_GROUP_TABLE = 'user_groups';

// Un grupo (equipo) de Trabajo o de Clase. created_by es el ADMIN PRINCIPAL: no se le puede quitar el rol,
// nadie lo expulsa y no puede salir (sí puede borrar el grupo).
// ON DELETE RESTRICT: no se puede borrar un usuario que creó grupos.
// is_private: solo decide cómo se ENTRA (público = directo; privado = solicitud). El contenido de cualquier
// grupo lo ven solo sus miembros activos (y el Administrador de la plataforma, como moderador).
const UserGroupSchema = {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true,
    allowNull: false,
  },
  name: {
    type: DataTypes.STRING(MAX_GROUP_NAME),
    allowNull: false,
  },
  description: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
  // No se puede cambiar después de crear el grupo (lo valida el controller de PATCH)
  type: {
    type: DataTypes.ENUM(...Object.values(GROUP_TYPES)),
    allowNull: false,
    defaultValue: GROUP_TYPES.WORK,
  },
  is_private: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false,
  },
  created_by: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: { model: 'users', key: 'id' },
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
  },
};

class UserGroup extends Model {
  static config(sequelize) {
    return {
      sequelize,
      tableName: USER_GROUP_TABLE,
      modelName: 'UserGroup',
      indexes: [{ fields: ['created_by'] }],
    };
  }
}

module.exports = { UserGroup, UserGroupSchema, USER_GROUP_TABLE };
