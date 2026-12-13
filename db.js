// Conexión con MariaDB. Los datos de acceso se leen del archivo .env
require('dotenv').config({ quiet: true });
const mariadb = require('mariadb');

const config = {
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '12345',
  charset: 'utf8mb4' // necesario para guardar emojis
};
const database = process.env.DB_NAME || 'redrefugios';

module.exports = { mariadb, config, database };
