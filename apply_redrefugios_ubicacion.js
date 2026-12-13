/**
 * RedRefugios: reemplaza los kilómetros manuales por geolocalización del navegador.
 * Ejecutar desde la carpeta raíz del proyecto: node apply_redrefugios_ubicacion.js
 * El instalador crea una copia de seguridad y valida todas las sustituciones antes de escribir.
 */
const fs = require('fs');
const path = require('path');
const root = process.cwd();
const backupDir = path.join(root, '.backup-ubicacion-' + new Date().toISOString().replace(/[:.]/g, '-'));

const paths = [
  'js/auth.js', 'js/location.js', 'server.js', 'js/helpers.js', 'js/shelters.js',
  'js/dashboard.js', 'js/main.js', 'js/data.js', 'css/styles.css', 'schema.sql', 'init-db.js'
];
const files = {};
for (const file of paths) {
  if (file === 'js/location.js') continue;
  const fullPath = path.join(root, file);
  if (!fs.existsSync(fullPath)) {
    throw new Error('No se encontró ' + file + '. Ejecuta el instalador desde la carpeta raíz de RedRefugios.');
  }
  files[file] = fs.readFileSync(fullPath, 'utf8');
}

function rep(file, oldText, newText) {
  const count = files[file].split(oldText).length - 1;
  if (count !== 1) {
    throw new Error(file + ': esperaba 1 coincidencia y encontré ' + count + '. No se modificó ningún archivo.');
  }
  files[file] = files[file].replace(oldText, newText);
}

// Geolocalización compartida para el registro y para actualizar la posición de un refugio.
files['js/location.js'] = `// Obtiene coordenadas reales mediante el permiso del navegador.\nexport function getCurrentCoordinates() {\n  return new Promise(function(resolve, reject) {\n    if (!navigator.geolocation) {\n      reject(new Error('Este navegador no permite obtener la ubicación.'));\n      return;\n    }\n\n    const localHost = ['localhost', '127.0.0.1', '::1'].includes(window.location.hostname);\n    if (window.isSecureContext === false && !localHost) {\n      reject(new Error('La ubicación necesita una conexión HTTPS o localhost.'));\n      return;\n    }\n\n    navigator.geolocation.getCurrentPosition(\n      function(position) {\n        resolve({ latitude: position.coords.latitude, longitude: position.coords.longitude });\n      },\n      function(error) {\n        let message = 'No se pudo obtener la ubicación.';\n        if (error && error.code === 1) message = 'Debes permitir el acceso a la ubicación en tu navegador.';\n        else if (error && error.code === 2) message = 'El dispositivo no pudo determinar la ubicación.';\n        else if (error && error.code === 3) message = 'La ubicación tardó demasiado. Inténtalo nuevamente.';\n        reject(new Error(message));\n      },\n      { enableHighAccuracy: true, timeout: 15000, maximumAge: 300000 }\n    );\n  });\n}\n`;

// 1. Registro y acceso.
rep('js/auth.js',
  "import { $$ } from './helpers.js';",
  "import { $$, currentUser } from './helpers.js';\nimport { getCurrentCoordinates } from './location.js';");
rep('js/auth.js',
  `            '<label class="field" style="margin-bottom:12px;"><span>Dirección</span><input type="text" name="address" placeholder="Calle y número"></label>' +\n            '<label class="field"><span>Distancia (km)</span><input type="number" name="distance" step="0.1" min="0" value="1.0"></label>' +`,
  `            '<label class="field" style="margin-bottom:12px;"><span>Dirección</span><input type="text" name="address" placeholder="Calle y número"></label>' +\n            '<p class="location-help">Al crear la cuenta, te pediremos permiso para guardar la ubicación del refugio y calcular la distancia real para los donantes.</p>' +`);
rep('js/auth.js',
  `        await refresh();\n        goHome();\n        return true;`,
  `        await refresh();\n        goHome();\n        const loggedUser = currentUser();\n        if (loggedUser && loggedUser.type === 'user' && typeof app.requestBrowserLocation === 'function') {\n          app.requestBrowserLocation();\n        }\n        return true;`);
rep('js/auth.js',
  `    document.getElementById('registerForm').addEventListener('submit', async function(e) {\n      e.preventDefault();\n      const body = Object.fromEntries(new FormData(e.target));\n      body.role = activeRole;\n      if (await enter('/api/register', body, 'registerError')) {\n        toast(body.role === 'shelter' ? '¡Refugio registrado!' : '¡Cuenta creada!');\n      }\n    });`,
  `    document.getElementById('registerForm').addEventListener('submit', async function(e) {\n      e.preventDefault();\n      const body = Object.fromEntries(new FormData(e.target));\n      body.role = activeRole;\n      const button = e.target.querySelector('button[type="submit"]');\n      const errorBox = document.getElementById('registerError');\n      button.disabled = true;\n      errorBox.textContent = '';\n\n      try {\n        if (activeRole === 'shelter') {\n          button.textContent = 'Obteniendo ubicación...';\n          Object.assign(body, await getCurrentCoordinates());\n        }\n        if (await enter('/api/register', body, 'registerError')) {\n          toast(body.role === 'shelter' ? '¡Refugio registrado!' : '¡Cuenta creada!');\n        }\n      } catch (error) {\n        errorBox.textContent = error.message;\n      } finally {\n        button.disabled = false;\n        button.textContent = 'Crear cuenta';\n      }\n    });`);

// 2. Backend: validar coordenadas y guardar si la ubicación del refugio fue verificada.
rep('server.js', "const BASE = { lat: -34.9011, lng: -56.1645 };\n", '');
rep('server.js',
  `  if (!name || !/^[^\\s@]+@[^\\s@]+$/.test(email)) fail(400, 'Completa nombre y email');\n  if (password.length < 6) fail(400, 'La contraseña debe tener al menos 6 caracteres');\n\n  const hash = await bcrypt.hash(password, 10);`,
  `  if (!name || !/^[^\\s@]+@[^\\s@]+$/.test(email)) fail(400, 'Completa nombre y email');\n  if (password.length < 6) fail(400, 'La contraseña debe tener al menos 6 caracteres');\n\n  let latitude = null;\n  let longitude = null;\n  if (type === 'shelter') {\n    latitude = Number(req.body.latitude);\n    longitude = Number(req.body.longitude);\n    if (req.body.latitude === undefined || req.body.latitude === '' ||\n        req.body.longitude === undefined || req.body.longitude === '' ||\n        !Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||\n        !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {\n      fail(400, 'Necesitamos la ubicación real del refugio para crear la cuenta.');\n    }\n  }\n\n  const hash = await bcrypt.hash(password, 10);`);
rep('server.js',
  `        let distance = Number(req.body.distance);\n        if (!Number.isFinite(distance) || distance < 0) distance = 1;\n        await conn.query('INSERT INTO shelters VALUES (?, ?, ?, ?, ?, ?, ?)',\n          [shelterId, name, text(req.body.address, 200) || 'Sin dirección',\n            BASE.lat + distance / 111, BASE.lng, distance, Date.now()]);`,
  `        // Estas coordenadas se obtuvieron con permiso del navegador.\n        await conn.query('INSERT INTO shelters (id, name, address, lat, lng, distance, last_update, location_verified) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',\n          [shelterId, name, text(req.body.address, 200) || 'Sin dirección',\n            latitude, longitude, 0, Date.now(), 1]);`);
rep('server.js',
  `    'SELECT id, name, address, lat, lng, distance, last_update FROM shelters ORDER BY id');`,
  `    'SELECT id, name, address, lat, lng, distance, last_update, location_verified FROM shelters ORDER BY id');`);
rep('server.js',
  `      id: s.id, name: s.name, address: s.address, lat: s.lat, lng: s.lng, distance: s.distance,\n      lastUpdate: Number(s.last_update),`,
  `      id: s.id, name: s.name, address: s.address, lat: s.lat, lng: s.lng, distance: s.distance,\n      locationVerified: Boolean(s.location_verified),\n      lastUpdate: Number(s.last_update),`);
rep('server.js',
  `    if (req.body.address !== undefined) {\n      const address = text(req.body.address, 200) || fail(400, 'La dirección no puede estar vacía');\n      await conn.query('UPDATE shelters SET address = ? WHERE id = ?', [address, shelterId]);\n    }\n    await touch(conn, shelterId);`,
  `    if (req.body.address !== undefined) {\n      const address = text(req.body.address, 200) || fail(400, 'La dirección no puede estar vacía');\n      await conn.query('UPDATE shelters SET address = ? WHERE id = ?', [address, shelterId]);\n    }\n    if (req.body.latitude !== undefined || req.body.longitude !== undefined) {\n      const latitude = Number(req.body.latitude);\n      const longitude = Number(req.body.longitude);\n      if (req.body.latitude === undefined || req.body.longitude === undefined ||\n          req.body.latitude === '' || req.body.longitude === '' ||\n          !Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||\n          !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {\n        fail(400, 'Las coordenadas de ubicación no son válidas');\n      }\n      await conn.query('UPDATE shelters SET lat = ?, lng = ?, location_verified = 1 WHERE id = ?', [latitude, longitude, shelterId]);\n    }\n    await touch(conn, shelterId);`);

// 3. Base de datos: una migración marca como no verificadas las posiciones antiguas generadas a partir de km.
rep('schema.sql',
  `  distance    DOUBLE       NOT NULL,\n  last_update BIGINT       NOT NULL`,
  `  distance    DOUBLE       NOT NULL,\n  last_update BIGINT       NOT NULL,\n  location_verified TINYINT(1) NOT NULL DEFAULT 0`);
rep('init-db.js',
  `    await conn.query(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));`,
  `    await conn.query(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));\n\n    // Migra bases existentes sin borrar refugios ni inventarios.\n    const locationColumn = await conn.query("SHOW COLUMNS FROM shelters LIKE 'location_verified'");\n    if (!locationColumn.length) {\n      await conn.query('ALTER TABLE shelters ADD COLUMN location_verified TINYINT(1) NOT NULL DEFAULT 0');\n    }\n    // Los registros antiguos y de demostración no se consideran ubicaciones verificadas.`);
rep('init-db.js',
  `      await conn.query('INSERT INTO shelters VALUES (?, ?, ?, ?, ?, ?, ?)',\n        [id, name, address, lat, lng, distance, Date.now()]);`,
  `      await conn.query('INSERT INTO shelters (id, name, address, lat, lng, distance, last_update, location_verified) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',\n        [id, name, address, lat, lng, distance, Date.now(), 0]);`);

// 4. Cálculo: usar solo coordenadas validadas y ubicación GPS autorizada.
rep('js/helpers.js',
  `export function ensureShelterCoords(s) {\n    if (s && typeof s.lat === 'number' && typeof s.lng === 'number' && !isNaN(s.lat) && !isNaN(s.lng)) {\n      return { lat: s.lat, lng: s.lng };\n    }\n    var fb = FALLBACK_COORDS_BY_ID[s && s.id];\n    if (fb) {\n      s.lat = fb.lat;\n      s.lng = fb.lng;\n      return fb;\n    }\n    var offsetKm = typeof s.distance === 'number' && !isNaN(s.distance) ? s.distance : 1.0;\n    var degOffset = offsetKm / 111;\n    s.lat = FALLBACK_LOCATION.lat + degOffset;\n    s.lng = FALLBACK_LOCATION.lng;\n    return { lat: s.lat, lng: s.lng };\n  }\n\nexport function distanceToShelter(s) {\n    if (locationState.source === 'fallback' && typeof s.distance === 'number' && !isNaN(s.distance)) {\n      return s.distance;\n    }\n    var c = ensureShelterCoords(s);\n    return haversineKm(locationState.coords.lat, locationState.coords.lng, c.lat, c.lng);\n  }`,
  `export function ensureShelterCoords(s) {\n    if (!s || !s.locationVerified) return null;\n    if (s.lat === null || s.lat === undefined || s.lng === null || s.lng === undefined) return null;\n    if (!Number.isFinite(Number(s.lat)) || !Number.isFinite(Number(s.lng))) return null;\n    return { lat: Number(s.lat), lng: Number(s.lng) };\n  }\n\nexport function distanceToShelter(s) {\n    if (locationState.source !== 'gps') return null;\n    var coords = ensureShelterCoords(s);\n    if (!coords) return null;\n    return haversineKm(locationState.coords.lat, locationState.coords.lng, coords.lat, coords.lng);\n  }`);

// 5. Refugios: distancias reales, ordenadas de cerca a lejos. No mostrar números si falta ubicación.
rep('js/shelters.js',
  `    var sorted = state.shelters.slice().sort(function(a, b) {\n      return distanceToShelter(a) - distanceToShelter(b);\n    });`,
  `    var sorted = state.shelters.slice();\n    if (locationState.source === 'gps') {\n      sorted.sort(function(a, b) {\n        var distanceA = distanceToShelter(a);\n        var distanceB = distanceToShelter(b);\n        if (distanceA === null && distanceB === null) return 0;\n        if (distanceA === null) return 1;\n        if (distanceB === null) return -1;\n        return distanceA - distanceB;\n      });\n    }`);
rep('js/shelters.js',
  `    var chipText = isGps ? '📍 Ubicación GPS activa' : '📍 Ubicación de referencia';`,
  `    var chipText = isGps ? '📍 Ubicación GPS activa' : '📍 Ubicación sin activar';`);
rep('js/shelters.js',
  `    var distKm = distanceToShelter(s);\n\n    var top = Object.keys(s.foods).map(function(k) {`,
  `    var distKm = distanceToShelter(s);\n    var distanceLabel = distKm === null\n      ? (s.locationVerified ? 'Activa tu ubicación' : 'Ubicación pendiente')\n      : distKm.toFixed(1) + ' km';\n\n    var top = Object.keys(s.foods).map(function(k) {`);
rep('js/shelters.js',
  `        '<span class="distance">' + distKm.toFixed(1) + ' km</span>' +`,
  `        '<span class="distance">' + distanceLabel + '</span>' +`);
rep('js/shelters.js',
  `    var distKm = distanceToShelter(s);\n\n    var foodRows = Object.keys(s.foods).map(function(k) {`,
  `    var distKm = distanceToShelter(s);\n    var distanceLabel = distKm === null\n      ? (s.locationVerified ? 'Activa tu ubicación para ver la distancia' : 'Ubicación del refugio pendiente')\n      : 'A ' + distKm.toFixed(1) + ' km';\n\n    var foodRows = Object.keys(s.foods).map(function(k) {`);
rep('js/shelters.js',
  `        '<span class="loc-chip">📍 A ' + distKm.toFixed(1) + ' km</span>' +`,
  `        '<span class="loc-chip' + (distKm === null ? ' fallback' : '') + '">📍 ' + distanceLabel + '</span>' +`);
rep('js/shelters.js',
  `    if (!navigator.geolocation || typeof navigator.geolocation.getCurrentPosition !== 'function') {\n      useFallbackLocation('Este navegador no soporta geolocalización. Se mantiene la ubicación de referencia.');\n      toast('Geolocalización no disponible; usando referencia');\n      if (view.name === 'list' || view.name === 'detail') render();\n      return;\n    }`,
  `    if (!navigator.geolocation || typeof navigator.geolocation.getCurrentPosition !== 'function') {\n      useFallbackLocation('Este navegador no permite obtener tu ubicación. Las distancias no están disponibles.');\n      toast('Geolocalización no disponible');\n      if (view.name === 'list' || view.name === 'detail') render();\n      return;\n    }`);
rep('js/shelters.js',
  `    if (window.location && window.location.protocol === 'file:') {\n      useFallbackLocation('En modo file:// los navegadores suelen bloquear la geolocalización. Se mantiene la ubicación de referencia.');\n      toast('Modo file://: usando ubicación de referencia');\n      if (view.name === 'list' || view.name === 'detail') render();\n      return;\n    }`,
  `    if (window.location && window.location.protocol === 'file:') {\n      useFallbackLocation('Abre RedRefugios desde localhost o HTTPS para permitir la ubicación.');\n      toast('La ubicación necesita localhost o HTTPS');\n      if (view.name === 'list' || view.name === 'detail') render();\n      return;\n    }\n\n    var localHost = ['localhost', '127.0.0.1', '::1'].includes(window.location.hostname);\n    if (window.isSecureContext === false && !localHost) {\n      useFallbackLocation('La ubicación necesita una conexión HTTPS.');\n      toast('Activa HTTPS para compartir tu ubicación');\n      if (view.name === 'list' || view.name === 'detail') render();\n      return;\n    }`);
rep('js/shelters.js',
  `        locationState.note = 'Ubicación GPS activa (' + pos.coords.latitude.toFixed(4) + ', ' + pos.coords.longitude.toFixed(4) + ').';`,
  `        locationState.note = 'Ubicación activa. Las distancias se calculan desde tu posición actual.';`);
rep('js/shelters.js',
  `        var msg = 'No se pudo obtener tu ubicación; se mantiene la ubicación de referencia.';\n        if (err && err.code === 1) {\n          msg = 'Permiso de ubicación denegado. Se mantiene la ubicación de referencia.';\n        } else if (err && err.code === 2) {\n          msg = 'Posición no disponible en este momento. Se mantiene la ubicación de referencia.';\n        } else if (err && err.code === 3) {\n          msg = 'Tiempo de espera agotado al obtener ubicación. Se mantiene la ubicación de referencia.';\n        }\n        useFallbackLocation(msg);\n        toast('Usando ubicación de referencia');`,
  `        var msg = 'No se pudo obtener tu ubicación. Las distancias no están disponibles.';\n        if (err && err.code === 1) {\n          msg = 'Permiso de ubicación denegado. Puedes activarlo desde los ajustes del navegador.';\n        } else if (err && err.code === 2) {\n          msg = 'Posición no disponible en este momento. Inténtalo nuevamente.';\n        } else if (err && err.code === 3) {\n          msg = 'Tiempo de espera agotado al obtener ubicación. Inténtalo nuevamente.';\n        }\n        useFallbackLocation(msg);\n        toast('Distancias no disponibles');`);

// 6. Panel del refugio: las cuentas ya existentes pueden confirmar la dirección GPS correcta.
rep('js/dashboard.js',
  `import { api, refresh } from './storage.js';`,
  `import { api, refresh } from './storage.js';\nimport { getCurrentCoordinates } from './location.js';`);
rep('js/dashboard.js', `  needClass, faceOf, distanceToShelter, foodInfo`, `  needClass, faceOf, foodInfo`);
rep('js/dashboard.js', `    var distKm = distanceToShelter(s);\n`, '');
rep('js/dashboard.js',
  `        '<p id="dashShelterSubtitle">' + esc(s.address) + ' · ' + distKm.toFixed(1) + ' km</p>' +`,
  `        '<p id="dashShelterSubtitle">' + esc(s.address) + '</p>' +`);
rep('js/dashboard.js',
  `        '</div>' +\n      '</div>' +\n      '<div class="overall">' +`,
  `        '</div>' +\n        '<button type="button" class="loc-btn" id="updateShelterLocationBtn">📍 Actualizar ubicación del refugio</button>' +\n      '</div>' +\n      '<div class="overall">' +`);
rep('js/dashboard.js',
  `      document.getElementById('dashShelterSubtitle').textContent = s.address + ' · ' + distanceToShelter(s).toFixed(1) + ' km';`,
  `      document.getElementById('dashShelterSubtitle').textContent = s.address;`);
rep('js/dashboard.js',
  `    // Alta de una necesidad propia del refugio\n    document.getElementById('newNeedForm').addEventListener('submit', async function(e) {`,
  `    // Actualiza la ubicación real del refugio; también sirve para cuentas antiguas.\n    document.getElementById('updateShelterLocationBtn').addEventListener('click', async function() {\n      var button = this;\n      button.disabled = true;\n      button.textContent = 'Obteniendo ubicación...';\n      try {\n        var coordinates = await getCurrentCoordinates();\n        await api('PATCH', '/api/my-shelter', coordinates);\n        s.lat = coordinates.latitude;\n        s.lng = coordinates.longitude;\n        s.locationVerified = true;\n        s.lastUpdate = Date.now();\n        toast('Ubicación del refugio actualizada ✓');\n      } catch (error) {\n        toast(error.message);\n      } finally {\n        button.disabled = false;\n        button.textContent = '📍 Actualizar ubicación del refugio';\n      }\n    });\n\n    // Alta de una necesidad propia del refugio\n    document.getElementById('newNeedForm').addEventListener('submit', async function(e) {`);

// 7. Solicitar ubicación al entrar, y volver a pedirla al restaurar una sesión.
rep('js/main.js',
  `  render();\n  setInterval(sync, 5000);`,
  `  render();\n  const loggedUser = currentUser();\n  if (loggedUser && loggedUser.type === 'user') requestBrowserLocation(app);\n  setInterval(sync, 5000);`);
rep('js/data.js',
  `  note: 'Mostrando distancias estimadas de referencia. Puedes usar tu ubicación real si el navegador lo permite.'`,
  `  note: 'Permite el acceso a tu ubicación para calcular la distancia real a cada refugio. La ubicación se utiliza en este dispositivo.'`);
rep('css/styles.css',
  `.role-desc {\n  color: var(--muted);\n  font-size: 11px;\n}`,
  `.role-desc {\n  color: var(--muted);\n  font-size: 11px;\n}\n\n.location-help {\n  margin-top: 9px;\n  padding: 10px 11px;\n  border: 1px solid #d5e2d8;\n  border-radius: 8px;\n  background: var(--green-soft);\n  color: var(--green-dark);\n  font-size: 12px;\n  line-height: 1.45;\n}\n\n.auth-submit:disabled {\n  opacity: .7;\n  cursor: wait;\n}`);

// Validar toda la actualización antes de tocar los archivos.
const required = [
  ['js/auth.js', 'getCurrentCoordinates'], ['js/auth.js', 'name="distance"'],
  ['server.js', 'location_verified = 1'], ['server.js', 'locationVerified: Boolean(s.location_verified)'],
  ['schema.sql', 'location_verified TINYINT(1)'], ['init-db.js', 'SHOW COLUMNS FROM shelters LIKE'],
  ['js/dashboard.js', 'updateShelterLocationBtn'], ['js/main.js', 'requestBrowserLocation(app)'],
  ['js/shelters.js', 'Ubicación del refugio pendiente']
];
for (const [file, marker] of required) {
  const shouldExist = !(file === 'js/auth.js' && marker === 'name="distance"');
  const exists = files[file].includes(marker);
  if (exists !== shouldExist) throw new Error('Falló la validación de ' + file + ' (' + marker + '). No se modificó ningún archivo.');
}

// Crear copia de seguridad antes de aplicar los cambios.
fs.mkdirSync(backupDir, { recursive: true });
for (const file of Object.keys(files)) {
  const fullPath = path.join(root, file);
  // js/location.js es un archivo nuevo, por lo que no hay nada que respaldar todavía.
  if (!fs.existsSync(fullPath)) continue;
  const backupPath = path.join(backupDir, file);
  fs.mkdirSync(path.dirname(backupPath), { recursive: true });
  fs.copyFileSync(fullPath, backupPath);
}
for (const [file, content] of Object.entries(files)) {
  const fullPath = path.join(root, file);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, content, 'utf8');
}

console.log('Actualización aplicada en:');
Object.keys(files).forEach(file => console.log(' - ' + file));
console.log('Copia de seguridad: ' + path.basename(backupDir));
console.log('Siguiente paso: ejecuta npm run db para migrar la base sin borrar los datos, luego npm start.');
console.log('En producción, la web debe funcionar con HTTPS para que el navegador permita la geolocalización.');
