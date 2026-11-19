const { Model, DataTypes } = require('sequelize');
const { GROUP_ROLES, MEMBER_STATUS } = require('../libs/groups');

const GROUP_MEMBER_TABLE = 'group_members';

// Membresía de un usuario en un grupo. UNA fila por pareja (grupo, usuario).
// - status pending = solicitud de ingreso a un grupo privado; active = miembro.
// - role admin = administra el grupo (el admin principal es user_groups.created_by, también con role admin).
// - last_read_at: hasta cuándo leyó el chat del grupo (para contar los mensajes no leídos).
const GroupMemberSchema = {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true,
    allowNull: false,
  },
  group_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: { model: 'user_groups', key: 'id' },
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE',
  },
  user_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: { model: 'users', key: 'id' },
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE',
  },
  role: {
    type: DataTypes.ENUM(...Object.values(GROUP_ROLES)),
    allowNull: false,
    defaultValue: GROUP_ROLES.MEMBER,
  },
  status: {
    type: DataTypes.ENUM(...Object.values(MEMBER_STATUS)),
    allowNull: false,
    defaultValue: MEMBER_STATUS.ACTIVE,
  },
  last_read_at: {
    type: DataTypes.DATE,
    allowNull: true,
  },
};

class GroupMember extends Model {
  static config(sequelize) {
    return {
      sequelize,
      tableName: GROUP_MEMBER_TABLE,
      modelName: 'GroupMember',
      indexes: [
        { unique: true, fields: ['group_id', 'user_id'] },
        // "Mis grupos" y las salas de Socket.IO al conectarse
        { fields: ['user_id', 'status'] },
      ],
    };
  }
}

module.exports = { GroupMember, GroupMemberSchema, GROUP_MEMBER_TABLE };
