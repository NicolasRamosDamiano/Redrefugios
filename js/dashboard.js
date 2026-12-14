// Panel del refugio: edición de datos, cantidades y capacidades.
import { api, refresh, uploadShelterImage } from './storage.js';
import { getCurrentCoordinates } from './location.js';
import {
  $, $$, esc, currentUser, getShelter, pctOf, overallPct, fillClass, statusOf,
  needClass, faceOf, foodInfo
} from './helpers.js';
import { getPendingRequests, acceptDonationRequest, rejectDonationRequest } from './donations.js';

const CONTROL_STYLE = 'width:100%; box-sizing:border-box; padding:9px 10px; border:1px solid #d1d5db; border-radius:10px; font:inherit; font-size:13px; background:#fff;';

export function renderDashboard(app) {
  const { state, go, toast, render, renderTopbar } = app;

    // Envía un cambio al servidor. Si falla, avisa y vuelve a mostrar lo que hay guardado.
    async function send(method, url, body) {
      try {
        await api(method, url, body);
        return true;
      } catch (error) {
        toast(error.message);
        render();
        return false;
      }
    }
    var u = currentUser();
    if (!u || u.type !== 'shelter') return go({ name: 'list' });
    var s = getShelter(u.shelterId);
    if (!s) return go({ name: 'auth' });
    var p = overallPct(s);
    var st = statusOf(p);
    var pendingRequests = getPendingRequests(state, s.id);
    var requestsHTML = pendingRequests.length
      ? pendingRequests.map(function(request) {
          var food = foodInfo(s, request.foodKey, request.food);
          var createdAt = new Date(request.createdAt).toLocaleString('es-UY', { dateStyle: 'short', timeStyle: 'short' });
          return '<article class="donation-request-card">' +
            '<div class="donation-request-info">' +
              '<div class="donation-request-icon">' + esc(food.emoji) + '</div>' +
              '<div><h3>' + esc(food.label) + ' · ' + Number(request.quantity) + ' ' + esc(food.unit) + '</h3>' +
              '<p>Donante: ' + esc(request.donorName || 'Usuario') + '</p>' +
              '<span>Enviada: ' + createdAt + '</span></div>' +
            '</div>' +
            '<div class="donation-request-actions">' +
              '<button type="button" class="request-accept-btn" data-accept-request="' + esc(request.id) + '">Aceptar</button>' +
              '<button type="button" class="request-reject-btn" data-reject-request="' + esc(request.id) + '">Rechazar</button>' +
            '</div>' +
          '</article>';
        }).join('')
      : '<div class="donation-empty"><span>📭</span><strong>No tienes solicitudes pendientes</strong><p>Cuando alguien quiera donar, su solicitud aparecerá aquí.</p></div>' ;

    var donationSectionHTML = '<section class="donation-requests">' +
      (pendingRequests.length
        ? '<div class="donation-alert" role="status">🔔 Tienes ' + pendingRequests.length + ' solicitud' + (pendingRequests.length === 1 ? '' : 'es') + ' de donación pendiente' + (pendingRequests.length === 1 ? '' : 's') + '. Acepta para actualizar el inventario.</div>'
        : '') +
      '<div class="donation-section-heading"><div><h2>Solicitudes de donación</h2><p>Revisa cada ofrecimiento antes de modificar tus existencias.</p></div>' +
      '<span class="notification-count">' + pendingRequests.length + '</span></div>' +
      requestsHTML +
    '</section>';

    var foodRows = Object.keys(s.foods).map(function(k) {
      var f = s.foods[k];
      var info = foodInfo(s, k);
      var fp = pctOf(f);
      var missing = f.capacity - f.current;
      return '<div class="food-row edit-row" data-food="' + k + '">' +
        '<div class="food-icon">' + esc(info.emoji) + '</div>' +
        '<div class="food-body">' +
          '<div class="food-head">' +
            '<span>' + esc(info.label) + '</span>' +
            '<span class="food-amount edit-pct">' + fp + '%</span>' +
          '</div>' +
          '<div class="bar"><div class="bar-fill ' + fillClass(fp) + '" style="width:' + fp + '%"></div></div>' +
          '<div class="edit-controls">' +
            '<label class="edit-group">' +
              '<span class="edit-sublabel">Actual</span>' +
              '<input type="number" class="edit-input edit-input-qty" data-food="' + k + '" min="0" max="' + f.capacity + '" value="' + f.current + '">' +
            '</label>' +
            '<span class="edit-unit">/</span>' +
            '<label class="edit-group">' +
              '<span class="edit-sublabel">Cap. máx</span>' +
              '<input type="number" class="edit-input edit-input-cap" data-food="' + k + '" min="' + Math.max(1, f.current) + '" value="' + f.capacity + '">' +
            '</label>' +
            '<span class="edit-unit">' + esc(info.unit) + '</span>' +
            '<span class="need ' + needClass(fp) + ' edit-need" data-food="' + k + '">' + (missing > 0 ? 'Faltan ' + missing + ' ' + esc(info.unit) : '¡Lleno!') + '</span>' +
            '<span class="food-face edit-face" data-food="' + k + '" style="margin-left:auto;">' + faceOf(fp) + '</span>' +
            '<button type="button" class="category-delete-btn" data-delete-food="' + k + '" title="Eliminar categoría ' + esc(info.label) + '" aria-label="Eliminar ' + esc(info.label) + '">✕</button>' +
          '</div>' +
          '<input type="text" class="edit-note" data-food="' + k + '" maxlength="150" value="' + esc(f.note || '') + '" placeholder="📝 Nota para los donantes (opcional)" aria-label="Nota sobre ' + esc(info.label) + '" style="' + CONTROL_STYLE + 'margin-top:8px;">' +
        '</div>' +
      '</div>';
    }).join('');

    document.getElementById('main').innerHTML =
      '<section class="hero">' +
        '<span class="loc-chip">🏠 Panel de refugio</span>' +
        '<h1 id="dashShelterTitle">' + esc(s.name) + '</h1>' +
        '<p id="dashShelterSubtitle">' + esc(s.address) + '</p>' +
        '<div class="summary info">✏️ Los cambios se guardan automáticamente</div>' +
      '</section>' +
      donationSectionHTML +
      '<section class="shelter-info-card" style="margin-top:16px;">' +
        '<div class="shelter-info-header"><span class="shelter-info-title">📷 Foto del refugio</span></div>' +
        '<p class="addr" style="margin:8px 0 12px;">Sube una imagen del lugar, del equipo o de sus fundadores. Máximo 5 MB.</p>' +
        '<img id="shelterImagePreview" alt="Foto del refugio" src="' + (s.imageUrl ? esc(s.imageUrl) : '') + '" style="display:' + (s.imageUrl ? 'block' : 'none') + ';width:100%;max-width:360px;max-height:220px;object-fit:cover;border-radius:12px;margin-bottom:12px;">' +
        '<input type="file" id="shelterImageInput" accept="image/jpeg,image/png,image/webp" style="display:block;margin:10px 0;">' +
        '<button type="button" class="auth-submit" id="uploadShelterImageBtn">Subir foto</button>' +
      '</section>' +
      '<div class="shelter-info-card">' +
        '<div class="shelter-info-header">' +
          '<span class="shelter-info-title">Datos del refugio</span>' +
        '</div>' +
        '<div class="shelter-info-grid">' +
          '<label class="field">' +
            '<span>Nombre del refugio</span>' +
            '<input type="text" id="dashNameInput" value="' + esc(s.name) + '" placeholder="Nombre del refugio">' +
          '</label>' +
          '<label class="field">' +
            '<span>Dirección</span>' +
            '<input type="text" id="dashAddressInput" value="' + esc(s.address) + '" placeholder="Calle y número">' +
          '</label>' +
        '</div>' +
        '<button type="button" class="loc-btn" id="updateShelterLocationBtn">📍 Actualizar ubicación del refugio</button>' +
      '</div>' +
      '<div class="overall">' +
        '<span class="big-face" id="overallFace">' + st.face + '</span>' +
        '<div>' +
          '<div class="overall-label" id="overallLabel">' + st.label + '</div>' +
          '<div class="overall-sub" id="overallSub">Almacén al ' + p + '% de su capacidad total</div>' +
        '</div>' +
      '</div>' +
      '<div class="foods">' + foodRows + '</div>' +
      '<form class="shelter-info-card" id="newNeedForm" style="margin-top:18px;">' +
        '<div class="shelter-info-header">' +
          '<span class="shelter-info-title">➕ Agregar algo que necesitan</span>' +
        '</div>' +
        '<div class="shelter-info-grid">' +
          '<label class="field"><span>Qué necesitan</span><input type="text" name="label" required maxlength="30" placeholder="Ej: Pañales"></label>' +
          '<label class="field"><span>Cantidad que necesitan</span><input type="number" name="capacity" required min="1" step="1" placeholder="Ej: 20"></label>' +
          '<label class="field"><span>Unidad</span><select name="unit" style="' + CONTROL_STYLE + '">' +
            ['u', 'kg', 'L', 'paquetes', 'cajas'].map(function(x) { return '<option value="' + x + '">' + (x === 'u' ? 'unidades' : x) + '</option>'; }).join('') +
          '</select></label>' +
          '<label class="field"><span>Emoji (opcional)</span><input type="text" name="emoji" maxlength="8" placeholder="📝"></label>' +
          '<label class="field"><span>Nota (opcional)</span><input type="text" name="note" maxlength="150" placeholder="Ej: talle G, para niños"></label>' +
        '</div>' +
        '<button type="submit" class="auth-submit" style="margin-top:12px;">Agregar</button>' +
      '</form>' +
      '<button class="back-btn" id="previewBtn" style="width:100%; justify-content:center; margin-top:18px;">👁️ Ver mi refugio como donante</button>';

    // Vista previa local de la imagen seleccionada.
    var imageInput = document.getElementById('shelterImageInput');
    var imagePreview = document.getElementById('shelterImagePreview');
    var previewObjectUrl = null;
    imageInput.addEventListener('change', function() {
      var file = imageInput.files && imageInput.files[0];
      if (!file) return;
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
        imageInput.value = '';
        toast('Usa JPG, PNG o WebP de hasta 5 MB');
        return;
      }
      if (previewObjectUrl) URL.revokeObjectURL(previewObjectUrl);
      previewObjectUrl = URL.createObjectURL(file);
      imagePreview.src = previewObjectUrl;
      imagePreview.style.display = 'block';
    });
    document.getElementById('uploadShelterImageBtn').addEventListener('click', async function() {
      var file = imageInput.files && imageInput.files[0];
      if (!file) return toast('Selecciona una imagen primero');
      var button = this;
      button.disabled = true;
      button.textContent = 'Subiendo...';
      try {
        var result = await uploadShelterImage(file);
        s.imageUrl = result.imageUrl;
        s.imageKey = result.imageKey;
        imagePreview.src = result.imageUrl;
        imagePreview.style.display = 'block';
        imageInput.value = '';
        toast('Foto del refugio actualizada ✓');
      } catch (error) {
        toast(error.message);
      } finally {
        button.disabled = false;
        button.textContent = 'Subir foto';
        if (previewObjectUrl) URL.revokeObjectURL(previewObjectUrl);
        previewObjectUrl = null;
      }
    });

    // Edición de nombre del refugio
    var nameInput = document.getElementById('dashNameInput');
    nameInput.addEventListener('change', async function() {
      var val = nameInput.value.trim();
      if (!val) {
        nameInput.value = s.name;
        toast('El nombre no puede estar vacío');
        return;
      }
      if (val === s.name) return;
      if (!await send('PATCH', '/api/my-shelter', { name: val })) return;
      s.name = val;
      u.name = val;
      s.lastUpdate = Date.now();
      document.getElementById('dashShelterTitle').textContent = s.name;
      renderTopbar();
      toast('Nombre actualizado ✓');
    });

    // Edición de dirección del refugio
    var addressInput = document.getElementById('dashAddressInput');
    addressInput.addEventListener('change', async function() {
      var val = addressInput.value.trim();
      if (!val) {
        addressInput.value = s.address;
        toast('La dirección no puede estar vacía');
        return;
      }
      if (val === s.address) return;
      if (!await send('PATCH', '/api/my-shelter', { address: val })) return;
      s.address = val;
      s.lastUpdate = Date.now();
      document.getElementById('dashShelterSubtitle').textContent = s.address;
      toast('Dirección actualizada ✓');
    });

    // Actualiza la ubicación real del refugio; también sirve para cuentas antiguas.
    document.getElementById('updateShelterLocationBtn').addEventListener('click', async function() {
      var button = this;
      button.disabled = true;
      button.textContent = 'Obteniendo ubicación...';
      try {
        var coordinates = await getCurrentCoordinates();
        await api('PATCH', '/api/my-shelter', coordinates);
        s.lat = coordinates.latitude;
        s.lng = coordinates.longitude;
        s.locationVerified = true;
        s.lastUpdate = Date.now();
        toast('Ubicación del refugio actualizada ✓');
      } catch (error) {
        toast(error.message);
      } finally {
        button.disabled = false;
        button.textContent = '📍 Actualizar ubicación del refugio';
      }
    });

    // Alta de una necesidad propia del refugio
    document.getElementById('newNeedForm').addEventListener('submit', async function(e) {
      e.preventDefault();
      const body = Object.fromEntries(new FormData(e.target));
      body.label = body.label.trim();
      body.capacity = Number(body.capacity);
      if (!body.label) return toast('Escribe qué necesitan');
      if (!Number.isInteger(body.capacity) || body.capacity < 1) return toast('La cantidad debe ser un número entero mayor a 0');

      // Si falla (por ejemplo, nombre repetido) se conserva lo escrito en el formulario.
      try {
        await api('POST', '/api/my-shelter/foods', body);
        await refresh();
        render();
        toast(body.label + ' agregado ✓');
      } catch (error) {
        toast(error.message);
      }
    });

    // Edición de la nota de cada categoría
    $$('.edit-note').forEach(function(inp) {
      inp.addEventListener('change', async function() {
        const note = inp.value.trim();
        if (!await send('PATCH', '/api/my-shelter/foods/' + inp.dataset.food, { note: note })) return;
        s.foods[inp.dataset.food].note = note;
        s.lastUpdate = Date.now();
        toast('Nota guardada ✓');
      });
    });

    // Edición de cantidad actual por alimento
    $$('.edit-input-qty').forEach(function(inp) {
      inp.addEventListener('change', async function() {
        var k = inp.dataset.food;
        var f = s.foods[k];
        var v = parseInt(inp.value, 10);
        if (isNaN(v)) v = 0;
        if (v > f.capacity) {
          toast('No puede superar la capacidad máxima (' + f.capacity + ' ' + foodInfo(s, k).unit + ')');
        }
        v = Math.max(0, Math.min(f.capacity, v));
        inp.value = v;
        if (!await send('PATCH', '/api/my-shelter/foods/' + k, { current: v })) return;
        f.current = v;
        s.lastUpdate = Date.now();
        updateDashboardRow(s, k, f);
        toast('Guardado ✓');
      });
    });

    // Edición de capacidad máxima por alimento
    $$('.edit-input-cap').forEach(function(inp) {
      inp.addEventListener('change', async function() {
        var k = inp.dataset.food;
        var f = s.foods[k];
        var minAllowed = Math.max(1, f.current);
        var v = parseInt(inp.value, 10);
        if (isNaN(v) || v < minAllowed) {
          v = minAllowed;
          toast('La capacidad no puede ser menor a la cantidad actual (' + minAllowed + ' ' + foodInfo(s, k).unit + ')');
        } else {
          toast('Capacidad actualizada ✓');
        }
        inp.value = v;
        if (!await send('PATCH', '/api/my-shelter/foods/' + k, { capacity: v })) return;
        f.capacity = v;
        s.lastUpdate = Date.now();
        updateDashboardRow(s, k, f);
      });
    });

    // Eliminación de categorías de productos
    $$('[data-delete-food]').forEach(function(btn) {
      btn.addEventListener('click', async function() {
        var k = btn.dataset.deleteFood;
        var label = foodInfo(s, k).label;
        if (!window.confirm('¿Eliminar la categoría "' + label + '" del refugio?')) return;
        if (!await send('DELETE', '/api/my-shelter/foods/' + k)) return;
        delete s.foods[k];
        s.lastUpdate = Date.now();
        var row = $('.edit-row[data-food="' + k + '"]');
        if (row) row.remove();
        var p = overallPct(s);
        var st = statusOf(p);
        document.getElementById('overallFace').textContent = st.face;
        document.getElementById('overallLabel').textContent = st.label;
        document.getElementById('overallSub').textContent = 'Almacén al ' + p + '% de su capacidad total';
        toast(label + ' eliminado ✓');
      });
    });

    $$('[data-accept-request]').forEach(function(btn) {
      btn.addEventListener('click', function() {
        acceptDonationRequest(app, btn.dataset.acceptRequest);
      });
    });

    $$('[data-reject-request]').forEach(function(btn) {
      btn.addEventListener('click', function() {
        rejectDonationRequest(app, btn.dataset.rejectRequest);
      });
    });

    document.getElementById('previewBtn').addEventListener('click', function() {
      go({ name: 'detail', shelterId: s.id });
    });
  }

  function updateDashboardRow(s, k, f) {
    var fp = pctOf(f);
    var missing = f.capacity - f.current;
    var row = $('.edit-row[data-food="' + k + '"]');
    if (!row) return;

    var qtyInput = row.querySelector('.edit-input-qty');
    var capInput = row.querySelector('.edit-input-cap');
    if (qtyInput) qtyInput.max = f.capacity;
    if (capInput) capInput.min = Math.max(1, f.current);

    var pctEl = row.querySelector('.edit-pct');
    if (pctEl) pctEl.textContent = fp + '%';

    var barFill = row.querySelector('.bar-fill');
    barFill.style.width = fp + '%';
    barFill.className = 'bar-fill ' + fillClass(fp);

    var need = row.querySelector('.edit-need');
    need.textContent = missing > 0 ? 'Faltan ' + missing + ' ' + foodInfo(s, k).unit : '¡Lleno!';
    need.className = 'need ' + needClass(fp) + ' edit-need';

    row.querySelector('.edit-face').textContent = faceOf(fp);

    var p = overallPct(s);
    var st = statusOf(p);
    document.getElementById('overallFace').textContent = st.face;
    document.getElementById('overallLabel').textContent = st.label;
    document.getElementById('overallSub').textContent = 'Almacén al ' + p + '% de su capacidad total';
  }

