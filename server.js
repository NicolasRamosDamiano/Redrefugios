// Servidor: entrega la página y expone la API que lee y escribe en MariaDB.
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const bcrypt = require('bcryptjs');
const { mariadb, config, database } = require('./db');

const pool = mariadb.createPool({ ...config, database, connectionLimit: 5 });
const app = express();
app.use(express.json({ limit: '20kb' }));

// Solo se publican estos archivos. server.js y .env no quedan accesibles desde el navegador.
app.get(['/', '/index.html'], (req, res) => res.sendFile(path.join(__dirname, 'index.html')));
app.use('/css', express.static(path.join(__dirname, 'css')));
app.use('/js', express.static(path.join(__dirname, 'js')));

const STANDARD = {
  carne: ['Carne', '🥩', 'kg'], vegetales: ['Vegetales', '🥬', 'kg'], leche: ['Leche', '🥛', 'L'],
  granos: ['Granos', '🌾', 'kg'], agua: ['Agua', '💧', 'L'], conservas: ['Conservas', '🥫', 'u'],
  frutas: ['Frutas', '🍎', 'kg'], pan: ['Pan', '🍞', 'kg']
};
const DEFAULT_CAPACITY = { carne: 50, vegetales: 40, leche: 30, granos: 60, agua: 100, conservas: 80, frutas: 25, pan: 20 };
const SESSION_MS = 7 * 24 * 60 * 60 * 1000;

class ApiError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
function fail(status, message) { throw new ApiError(status, message); }
const newId = (prefix) => prefix + '_' + crypto.randomBytes(8).toString('hex');
const sha256 = (text) => crypto.createHash('sha256').update(text).digest('hex');
const text = (value, max) => String(value ?? '').trim().slice(0, max);
function wholeNumber(value, min) {
  if (!Number.isInteger(value) || value < min || value > 1000000) fail(400, 'Cantidad no válida');
  return value;
}

// Ejecuta varias consultas como una sola operación: o se guardan todas o ninguna.
async function transaction(work) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await work(conn);
    await conn.commit();
    return result;
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}

async function createSession(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  await pool.query('DELETE FROM sessions WHERE expires_at < ?', [Date.now()]);
  await pool.query('INSERT INTO sessions VALUES (?, ?, ?)', [sha256(token), userId, Date.now() + SESSION_MS]);
  return token;
}

async function requireUser(req, res, next) {
  req.token = (req.headers.authorization || '').replace('Bearer ', '');
  const [user] = await pool.query(
    'SELECT u.id, u.email, u.name, u.type, u.shelter_id AS shelterId FROM sessions s ' +
    'JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?',
    [sha256(req.token), Date.now()]);
  if (!user) fail(401, 'Tu sesión terminó. Vuelve a iniciar sesión.');
  req.user = user;
  next();
}

function requireType(type) {
  return (req, res, next) => {
    if (req.user.type !== type) fail(403, 'No tienes permiso para hacer esto');
    next();
  };
}
const asShelter = [requireUser, requireType('shelter')];
const touch = (conn, shelterId) =>
  conn.query('UPDATE shelters SET last_update = ? WHERE id = ?', [Date.now(), shelterId]);

// ---- Cuentas ----
app.post('/api/register', async (req, res) => {
  const email = text(req.body.email, 190).toLowerCase();
  const name = text(req.body.name, 100);
  const password = String(req.body.password || '');
  const type = req.body.role === 'shelter' ? 'shelter' : 'user';
  if (!name || !/^[^\s@]+@[^\s@]+$/.test(email)) fail(400, 'Completa nombre y email');
  if (password.length < 6) fail(400, 'La contraseña debe tener al menos 6 caracteres');

  let latitude = null;
  let longitude = null;
  if (type === 'shelter') {
    latitude = Number(req.body.latitude);
    longitude = Number(req.body.longitude);
    if (req.body.latitude === undefined || req.body.latitude === '' ||
        req.body.longitude === undefined || req.body.longitude === '' ||
        !Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
        !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
      fail(400, 'Necesitamos la ubicación real del refugio para crear la cuenta.');
    }
  }

  const hash = await bcrypt.hash(password, 10);
  const userId = newId('u');
  try {
    await transaction(async (conn) => {
      let shelterId = null;
      if (type === 'shelter') {
        shelterId = newId('s');
        // Estas coordenadas se obtuvieron con permiso del navegador.
        await conn.query('INSERT INTO shelters (id, name, address, lat, lng, distance, last_update, location_verified) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
          [shelterId, name, text(req.body.address, 200) || 'Sin dirección',
            latitude, longitude, 0, Date.now(), 1]);
        for (const [key, capacity] of Object.entries(DEFAULT_CAPACITY)) {
          await conn.query('INSERT INTO foods (shelter_id, food_key, capacity) VALUES (?, ?, ?)',
            [shelterId, key, capacity]);
        }
      }
      await conn.query('INSERT INTO users VALUES (?, ?, ?, ?, ?, ?)',
        [userId, email, hash, name, type, shelterId]);
    });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') fail(409, 'Ya existe una cuenta con ese email');
    throw error;
  }
  res.json({ token: await createSession(userId) });
});

app.post('/api/login', async (req, res) => {
  const email = text(req.body.email, 190).toLowerCase();
  const [user] = await pool.query('SELECT id, password_hash FROM users WHERE email = ?', [email]);
  if (!user || !(await bcrypt.compare(String(req.body.password || ''), user.password_hash))) {
    fail(401, 'Email o contraseña incorrectos');
  }
  res.json({ token: await createSession(user.id) });
});

app.post('/api/logout', requireUser, async (req, res) => {
  await pool.query('DELETE FROM sessions WHERE token_hash = ?', [sha256(req.token)]);
  res.json({ ok: true });
});

// ---- Lectura de datos ----
app.get('/api/data', requireUser, async (req, res) => {
  const me = req.user;
  const shelters = await pool.query(
    'SELECT id, name, address, lat, lng, distance, last_update, location_verified FROM shelters ORDER BY id');
  const foods = await pool.query('SELECT * FROM foods ORDER BY seq');
  // Cada persona ve sus solicitudes. De las ajenas solo las pendientes y sin datos del donante,
  // porque se necesitan para calcular cuánto queda disponible.
  const requests = await pool.query(
    'SELECT d.*, u.name AS donor_name FROM donation_requests d JOIN users u ON u.id = d.donor_id ' +
    "WHERE d.donor_id = ? OR d.shelter_id = ? OR d.status = 'pending'",
    [me.id, me.shelterId]);

  res.json({
    session: { userId: me.id },
    users: [me],
    shelters: shelters.map((s) => ({
      id: s.id, name: s.name, address: s.address, lat: s.lat, lng: s.lng, distance: s.distance,
      locationVerified: Boolean(s.location_verified),
      lastUpdate: Number(s.last_update),
      foods: Object.fromEntries(foods.filter((f) => f.shelter_id === s.id).map((f) => [f.food_key, {
        current: f.current_qty, capacity: f.capacity, note: f.note,
        ...(f.label && { label: f.label, emoji: f.emoji, unit: f.unit })
      }]))
    })),
    donationRequests: requests.map((d) => {
      const visible = d.donor_id === me.id || d.shelter_id === me.shelterId;
      return {
        id: d.id, shelterId: d.shelter_id, foodKey: d.food_key, quantity: d.quantity, status: d.status,
        food: { label: d.label, emoji: d.emoji, unit: d.unit },
        donorId: visible ? d.donor_id : null,
        donorName: visible ? d.donor_name : '',
        createdAt: Number(d.created_at),
        respondedAt: d.responded_at === null ? null : Number(d.responded_at)
      };
    })
  });
});

// ---- Panel del refugio ----
app.patch('/api/my-shelter', asShelter, async (req, res) => {
  const { shelterId, id } = req.user;
  await transaction(async (conn) => {
    if (req.body.name !== undefined) {
      const name = text(req.body.name, 100) || fail(400, 'El nombre no puede estar vacío');
      await conn.query('UPDATE shelters SET name = ? WHERE id = ?', [name, shelterId]);
      await conn.query('UPDATE users SET name = ? WHERE id = ?', [name, id]);
    }
    if (req.body.address !== undefined) {
      const address = text(req.body.address, 200) || fail(400, 'La dirección no puede estar vacía');
      await conn.query('UPDATE shelters SET address = ? WHERE id = ?', [address, shelterId]);
    }
    if (req.body.latitude !== undefined || req.body.longitude !== undefined) {
      const latitude = Number(req.body.latitude);
      const longitude = Number(req.body.longitude);
      if (req.body.latitude === undefined || req.body.longitude === undefined ||
          req.body.latitude === '' || req.body.longitude === '' ||
          !Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
          !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
        fail(400, 'Las coordenadas de ubicación no son válidas');
      }
      await conn.query('UPDATE shelters SET lat = ?, lng = ?, location_verified = 1 WHERE id = ?', [latitude, longitude, shelterId]);
    }
    await touch(conn, shelterId);
  });
  res.json({ ok: true });
});

app.post('/api/my-shelter/foods', asShelter, async (req, res) => {
  const { shelterId } = req.user;
  const label = text(req.body.label, 30) || fail(400, 'Escribe qué necesitan');
  const capacity = wholeNumber(req.body.capacity, 1);
  const wanted = label.toLowerCase();
  const standardKey = Object.keys(STANDARD).find((k) => STANDARD[k][0].toLowerCase() === wanted);
  const key = standardKey || newId('custom');

  await transaction(async (conn) => {
    const existing = await conn.query(
      'SELECT food_key, label FROM foods WHERE shelter_id = ? FOR UPDATE', [shelterId]);
    const repeated = existing.some((f) =>
      (f.label || STANDARD[f.food_key]?.[0] || '').toLowerCase() === wanted);
    if (repeated) fail(409, 'Esa categoría ya está en tu lista');

    const unit = ['u', 'kg', 'L', 'paquetes', 'cajas'].includes(req.body.unit) ? req.body.unit : 'u';
    await conn.query(
      'INSERT INTO foods (shelter_id, food_key, capacity, label, emoji, unit, note) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [shelterId, key, capacity,
        standardKey ? null : label,
        standardKey ? null : (text(req.body.emoji, 8) || '📝'),
        standardKey ? null : unit,
        text(req.body.note, 150)]);
    await touch(conn, shelterId);
  });
  res.json({ ok: true });
});

app.patch('/api/my-shelter/foods/:key', asShelter, async (req, res) => {
  const { shelterId } = req.user;
  await transaction(async (conn) => {
    const where = [shelterId, req.params.key];
    const [food] = await conn.query(
      'SELECT current_qty, capacity, note FROM foods WHERE shelter_id = ? AND food_key = ? FOR UPDATE', where);
    if (!food) fail(404, 'Esa categoría ya no existe');

    const capacity = req.body.capacity === undefined ? food.capacity : wholeNumber(req.body.capacity, 1);
    const current = req.body.current === undefined ? food.current_qty : wholeNumber(req.body.current, 0);
    const note = req.body.note === undefined ? food.note : text(req.body.note, 150);
    if (current > capacity) fail(400, 'La cantidad no puede superar la capacidad máxima');

    await conn.query(
      'UPDATE foods SET current_qty = ?, capacity = ?, note = ? WHERE shelter_id = ? AND food_key = ?',
      [current, capacity, note, ...where]);
    await touch(conn, shelterId);
  });
  res.json({ ok: true });
});

app.delete('/api/my-shelter/foods/:key', asShelter, async (req, res) => {
  const { shelterId } = req.user;
  await transaction(async (conn) => {
    await conn.query('DELETE FROM foods WHERE shelter_id = ? AND food_key = ?', [shelterId, req.params.key]);
    await touch(conn, shelterId);
  });
  res.json({ ok: true });
});

// ---- Donaciones ----
app.post('/api/donations', requireUser, requireType('user'), async (req, res) => {
  const shelterId = text(req.body.shelterId, 40);
  const foodKey = text(req.body.foodKey, 40);
  const quantity = wholeNumber(req.body.quantity, 1);

  await transaction(async (conn) => {
    // FOR UPDATE evita que dos donantes reserven al mismo tiempo la misma cantidad.
    const [food] = await conn.query(
      'SELECT * FROM foods WHERE shelter_id = ? AND food_key = ? FOR UPDATE', [shelterId, foodKey]);
    if (!food) fail(404, 'Esa categoría ya no existe');
    const [{ pending }] = await conn.query(
      'SELECT COALESCE(SUM(quantity), 0) AS pending FROM donation_requests ' +
      "WHERE shelter_id = ? AND food_key = ? AND status = 'pending'", [shelterId, foodKey]);
    const available = Math.max(0, food.capacity - food.current_qty - Number(pending));
    if (quantity > available) fail(409, 'Cantidad no disponible. Quedan: ' + available);

    const [label, emoji, unit] = food.label ? [food.label, food.emoji, food.unit] : STANDARD[foodKey];
    await conn.query(
      'INSERT INTO donation_requests (id, shelter_id, donor_id, food_key, quantity, label, emoji, unit, created_at) ' +
      'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [newId('don'), shelterId, req.user.id, foodKey, quantity, label, emoji, unit, Date.now()]);
  });
  res.json({ ok: true });
});

app.post('/api/donations/:id/:action', asShelter, async (req, res) => {
  const { id, action } = req.params;
  if (!['accept', 'reject'].includes(action)) fail(404, 'Acción no válida');
  const { shelterId } = req.user;

  await transaction(async (conn) => {
    const [request] = await conn.query(
      'SELECT * FROM donation_requests WHERE id = ? AND shelter_id = ? FOR UPDATE', [id, shelterId]);
    if (!request || request.status !== 'pending') fail(409, 'Esta solicitud ya no está pendiente');

    if (action === 'accept') {
      const result = await conn.query(
        'UPDATE foods SET current_qty = current_qty + ? ' +
        'WHERE shelter_id = ? AND food_key = ? AND current_qty + ? <= capacity',
        [request.quantity, shelterId, request.food_key, request.quantity]);
      if (!result.affectedRows) fail(409, 'No hay capacidad suficiente o la categoría fue eliminada');
      await touch(conn, shelterId);
    }
    await conn.query('UPDATE donation_requests SET status = ?, responded_at = ? WHERE id = ?',
      [action === 'accept' ? 'accepted' : 'rejected', Date.now(), id]);
  });
  res.json({ ok: true });
});

app.use('/api', (req, res) => res.status(404).json({ error: 'Ruta no encontrada' }));

app.use((error, req, res, next) => {
  const status = error.status || 500;
  if (status >= 500) console.error(error);
  res.status(status).json({ error: status >= 500 ? 'Error en el servidor' : error.message });
});

const port = Number(process.env.PORT || 3000);
pool.query('SELECT 1 FROM users LIMIT 1')
  .then(() => app.listen(port, () => console.log('RedRefugios funcionando en http://localhost:' + port)))
  .catch((error) => {
    console.error('No se pudo conectar con la base de datos:', error.message);
    console.error('Revisa el archivo .env y ejecuta primero: npm run db');
    process.exit(1);
  });
