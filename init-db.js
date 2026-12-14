// Crea la base de datos, las tablas y los datos de demostración. Se ejecuta con: npm run db
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const { mariadb, config, database } = require('./db');

const KEYS = ['carne', 'vegetales', 'leche', 'granos', 'agua', 'conservas', 'frutas', 'pan'];
// [id, nombre, dirección, lat, lng, distancia, [actual, capacidad] por alimento]
const SHELTERS = [
  ['s1', 'Refugio Esperanza', 'Av. Principal 123, Centro', -34.9058, -56.1695, 0.8,
    [[8, 50], [22, 40], [5, 30], [35, 60], [80, 100], [40, 80], [10, 25], [6, 20]]],
  ['s2', 'Comedor San José', 'Calle Los Olivos 45', -34.8962, -56.1780, 1.4,
    [[42, 60], [35, 50], [20, 40], [55, 70], [90, 100], [60, 90], [22, 30], [16, 25]]],
  ['s3', 'Hogar Nuevo Amanecer', 'Pasaje El Sol 8', -34.8890, -56.1510, 2.1,
    [[48, 60], [44, 55], [34, 40], [60, 70], [95, 100], [80, 90], [28, 35], [20, 25]]],
  ['s4', 'Centro Comunitario La Paz', 'Ruta 5 km 12', -34.8750, -56.1920, 3.6,
    [[20, 80], [18, 60], [10, 50], [30, 90], [40, 120], [25, 100], [8, 40], [5, 30]]]
];

async function main() {
  const conn = await mariadb.createConnection({ ...config, multipleStatements: true });
  try {
    await conn.query(`CREATE DATABASE IF NOT EXISTS \`${database}\` CHARACTER SET utf8mb4`);
    await conn.query(`USE \`${database}\``);
    await conn.query(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));

    // Migra bases existentes sin borrar refugios ni inventarios.
    const locationColumn = await conn.query("SHOW COLUMNS FROM shelters LIKE 'location_verified'");
    if (!locationColumn.length) {
      await conn.query('ALTER TABLE shelters ADD COLUMN location_verified TINYINT(1) NOT NULL DEFAULT 0');
    }
    const imageColumn = await conn.query("SHOW COLUMNS FROM shelters LIKE 'image_key'");
    if (!imageColumn.length) {
      await conn.query('ALTER TABLE shelters ADD COLUMN image_key VARCHAR(255) NULL AFTER last_update');
    }
    // Los registros antiguos y de demostración no se consideran ubicaciones verificadas.

    const [{ total }] = await conn.query('SELECT COUNT(*) AS total FROM shelters');
    if (Number(total) > 0) {
      console.log('La base ya tenía datos: no se cambió nada.');
      return;
    }

    for (const [id, name, address, lat, lng, distance, foods] of SHELTERS) {
      await conn.query('INSERT INTO shelters (id, name, address, lat, lng, distance, last_update, location_verified) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [id, name, address, lat, lng, distance, Date.now(), 0]);
      for (let i = 0; i < KEYS.length; i++) {
        await conn.query('INSERT INTO foods (shelter_id, food_key, current_qty, capacity) VALUES (?, ?, ?, ?)',
          [id, KEYS[i], foods[i][0], foods[i][1]]);
      }
    }
    const hash = await bcrypt.hash('123456', 10);
    await conn.query('INSERT INTO users VALUES (?, ?, ?, ?, ?, ?)',
      ['u1', 'donante@demo.com', hash, 'Ana Donante', 'user', null]);
    await conn.query('INSERT INTO users VALUES (?, ?, ?, ?, ?, ?)',
      ['u2', 'refugio@demo.com', hash, 'Refugio Esperanza', 'shelter', 's1']);
    console.log('Base de datos "' + database + '" creada con los datos de demostración.');
  } finally {
    await conn.end();
  }
}

main().catch(function(error) {
  console.error('No se pudo preparar la base de datos:', error.message);
  process.exit(1);
});
