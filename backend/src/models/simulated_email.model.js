const { Model, DataTypes } = require('sequelize');

const SIMULATED_EMAIL_TABLE = 'simulated_emails';

// Correos SIMULADOS: esta plataforma no envía correos reales. libs/mailer.js imprime cada correo en la consola del
// servidor y lo guarda aquí; solo los administradores los ven (pestaña "Correos simulados" del panel).
const SimulatedEmailSchema = {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true,
    allowNull: false,
  },
  // Destinatario, si es un usuario registrado (al borrarlo, el correo se conserva con user_id = null)
  user_id: {
    type: DataTypes.INTEGER,
    allowNull: true,
    references: { model: 'users', key: 'id' },
    onDelete: 'SET NULL',
    onUpdate: 'CASCADE',
  },
  to_email: {
    type: DataTypes.STRING(150),
    allowNull: false,
  },
  subject: {
    type: DataTypes.STRING(200),
    allowNull: false,
  },
  body_text: {
    type: DataTypes.TEXT,
    allowNull: false,
  },
  body_html: {
    type: DataTypes.TEXT,
    allowNull: false,
  },
};

class SimulatedEmail extends Model {
  static config(sequelize) {
    return {
      sequelize,
      tableName: SIMULATED_EMAIL_TABLE,
      modelName: 'SimulatedEmail',
      indexes: [{ fields: ['created_at'] }],
    };
  }
}

module.exports = { SimulatedEmail, SimulatedEmailSchema, SIMULATED_EMAIL_TABLE };
