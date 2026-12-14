// Listado de refugios, tarjetas, detalle y geolocalización.
import {
  $$, esc, currentUser, getShelter, pctOf, overallPct, fillClass, statusOf,
  needClass, faceOf, criticalFoods, formatAgo, distanceToShelter, useFallbackLocation, foodInfo
} from './helpers.js';
import { getPendingQuantity } from './donations.js';

export function requestBrowserLocation(app) {
  const { locationState, view, render, toast } = app;
    if (locationState.loading) return;

    if (window.location && window.location.protocol === 'file:') {
      useFallbackLocation('Abre RedRefugios desde localhost o HTTPS para permitir la ubicación.');
      toast('La ubicación necesita localhost o HTTPS');
      if (view.name === 'list' || view.name === 'detail') render();
      return;
    }

    var localHost = ['localhost', '127.0.0.1', '::1'].includes(window.location.hostname);
    if (window.isSecureContext === false && !localHost) {
      useFallbackLocation('La ubicación necesita una conexión HTTPS.');
      toast('Activa HTTPS para compartir tu ubicación');
      if (view.name === 'list' || view.name === 'detail') render();
      return;
    }

    if (!navigator.geolocation || typeof navigator.geolocation.getCurrentPosition !== 'function') {
      useFallbackLocation('Este navegador no permite obtener tu ubicación. Las distancias no están disponibles.');
      toast('Geolocalización no disponible');
      if (view.name === 'list' || view.name === 'detail') render();
      return;
    }

    locationState.loading = true;
    locationState.note = 'Solicitando ubicación al navegador...';
    if (view.name === 'list') render();

    navigator.geolocation.getCurrentPosition(
      function(pos) {
        locationState.loading = false;
        locationState.source = 'gps';
        locationState.coords = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude
        };
        locationState.note = 'Ubicación activa. Las distancias se calculan desde tu posición actual.';
        toast('Ubicación actualizada ✓');
        if (view.name === 'list' || view.name === 'detail') render();
      },
      function(err) {
        var msg = 'No se pudo obtener tu ubicación. Las distancias no están disponibles.';
        if (err && err.code === 1) {
          msg = 'Permiso de ubicación denegado. Puedes activarlo desde los ajustes del navegador.';
        } else if (err && err.code === 2) {
          msg = 'Posición no disponible en este momento. Inténtalo nuevamente.';
        } else if (err && err.code === 3) {
          msg = 'Tiempo de espera agotado al obtener ubicación. Inténtalo nuevamente.';
        }
        useFallbackLocation(msg);
        toast('Distancias no disponibles');
        if (view.name === 'list' || view.name === 'detail') render();
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 }
    );
  }

export function renderList(app) {
  const { state, locationState } = app;
    var sorted = state.shelters.slice();
    if (locationState.source === 'gps') {
      sorted.sort(function(a, b) {
        var distanceA = distanceToShelter(a);
        var distanceB = distanceToShelter(b);
        if (distanceA === null && distanceB === null) return 0;
        if (distanceA === null) return 1;
        if (distanceB === null) return -1;
        return distanceA - distanceB;
      });
    }
    var urgent = sorted.filter(function(s) { return overallPct(s) < 40; }).length;
    var summaryHTML = urgent > 0
      ? '<div class="summary">⚠️ ' + urgent + ' ' + (urgent === 1 ? 'refugio necesita' : 'refugios necesitan') + ' ayuda urgente</div>'
      : '<div class="summary ok">✅ Todos los refugios están bien abastecidos</div>';

    var user = currentUser();
    var myRequests = user && user.type === 'user'
      ? (state.donationRequests || []).filter(function(request) { return request.donorId === user.id; })
          .sort(function(a, b) { return b.createdAt - a.createdAt; }).slice(0, 5)
      : [];
    var myRequestsHTML = myRequests.length
      ? '<section class="my-donations">' +
          '<div class="my-donations-heading"><h2>Mis donaciones</h2><span>Últimas solicitudes</span></div>' +
          myRequests.map(function(request) {
            var statusLabel = request.status === 'accepted' ? 'Aceptada' : request.status === 'rejected' ? 'Rechazada' : 'Pendiente';
            var shelter = state.shelters.find(function(item) { return item.id === request.shelterId; });
            var food = foodInfo(shelter, request.foodKey, request.food);
            return '<div class="my-donation-row">' +
              '<div><strong>' + esc(food.emoji + ' ' + food.label) + '</strong>' +
              '<p>' + esc(shelter ? shelter.name : 'Refugio') + ' · ' + Number(request.quantity) + ' ' + esc(food.unit) + '</p></div>' +
              '<span class="request-status ' + esc(request.status) + '">' + statusLabel + '</span>' +
            '</div>';
          }).join('') +
        '</section>'
      : '';

    var isGps = locationState.source === 'gps';
    var chipClass = isGps ? 'loc-chip' : 'loc-chip fallback';
    var chipText = isGps ? '📍 Ubicación GPS activa' : '📍 Ubicación sin activar';
    var btnLabel = locationState.loading
      ? 'Obteniendo ubicación...'
      : (isGps ? 'Actualizar ubicación' : 'Usar mi ubicación');

    document.getElementById('main').innerHTML =
      '<section class="hero">' +
        '<div class="loc-bar">' +
          '<span class="' + chipClass + '">' + chipText + '</span>' +
          '<button type="button" class="loc-btn" id="geoBtn" ' + (locationState.loading ? 'disabled' : '') + '>🧭 ' + btnLabel + '</button>' +
        '</div>' +
        '<h1>Refugios cercanos</h1>' +
        '<p>Consulta qué alimentos necesitan y cómo va su almacén en tiempo real.</p>' +
        '<p class="loc-note">' + esc(locationState.note) + '</p>' +
        summaryHTML +
      '</section>' +
      myRequestsHTML +
      '<section class="shelters">' + sorted.map(cardHTML).join('') + '</section>' +
      '<div class="legend">' +
        '<span><i style="background:#22c55e"></i> Bien (70%+)</span>' +
        '<span><i style="background:#f59e0b"></i> Medio (40–70%)</span>' +
        '<span><i style="background:#ef4444"></i> Bajo (&lt;40%)</span>' +
      '</div>';

    document.getElementById('geoBtn').addEventListener('click', function() { requestBrowserLocation(app); });

    $$('.shelter-card').forEach(function(el) {
      el.addEventListener('click', function() { openShelter(app, el.dataset.id); });
    });
  }

  function cardHTML(s) {
    var p = overallPct(s);
    var st = statusOf(p);
    var crit = criticalFoods(s, 3);
    var u = currentUser();
    var isOwner = u && u.type === 'shelter' && u.shelterId === s.id;
    var distKm = distanceToShelter(s);
    var distanceLabel = distKm === null
      ? (s.locationVerified ? 'Activa tu ubicación' : 'Ubicación pendiente')
      : distKm.toFixed(1) + ' km';

    var top = Object.keys(s.foods).map(function(k) {
      var cap = s.foods[k].capacity;
      return { k: k, ratio: cap > 0 ? s.foods[k].current / cap : 0 };
    }).sort(function(a, b) { return a.ratio - b.ratio; }).slice(0, 3);

    var minis = top.map(function(item) {
      var f = s.foods[item.k];
      var fp = pctOf(f);
      return '<div class="mini">' +
        '<div class="mini-label">' +
          '<span class="name">' + esc(foodInfo(s, item.k).emoji + ' ' + foodInfo(s, item.k).label) + '</span>' +
          '<span>' + fp + '%</span>' +
        '</div>' +
        '<div class="mini-bar"><div class="mini-fill ' + fillClass(fp) + '" style="width:' + fp + '%"></div></div>' +
      '</div>';
    }).join('');

    return '<article class="shelter-card" data-id="' + s.id + '">' +
      (s.imageUrl ? '<img src="' + esc(s.imageUrl) + '" alt="Foto de ' + esc(s.name) + '" loading="lazy" style="width:100%;max-height:190px;object-fit:cover;border-radius:12px;margin-bottom:12px;">' : '') +
      '<div class="card-top">' +
        '<div><h2>' + esc(s.name) + (isOwner ? '<span class="owner-tag">TUYO</span>' : '') + '</h2>' +
        '<p class="addr">' + esc(s.address) + '</p></div>' +
        '<span class="distance">' + distanceLabel + '</span>' +
      '</div>' +
      '<div class="card-status ' + st.cls + '">' +
        '<span class="big-face">' + st.face + '</span>' +
        '<div>' +
          '<div class="status-label">' + st.label + '</div>' +
          '<div class="status-need">' + (crit.length ? 'Falta: ' + crit.map(esc).join(', ') : 'Sin faltantes críticos') + '</div>' +
        '</div>' +
      '</div>' +
      '<div class="mini-bars">' + minis + '</div>' +
    '</article>';
  }

export function openShelter(app, id) {
    var u = currentUser();
    if (u && u.type === 'shelter' && u.shelterId === id) return app.go({ name: 'dashboard' });
    app.go({ name: 'detail', shelterId: id });
  }

  // ======== DETAIL ========
export function renderDetail(app, shelterId) {
  const { go, openDonateModal, state } = app;
    var s = getShelter(shelterId);
    if (!s) return go({ name: 'list' });
    var u = currentUser();
    var canDonate = u && u.type === 'user';
    var isOwner = u && u.type === 'shelter' && u.shelterId === s.id;
    var p = overallPct(s);
    var st = statusOf(p);
    var distKm = distanceToShelter(s);
    var distanceLabel = distKm === null
      ? (s.locationVerified ? 'Activa tu ubicación para ver la distancia' : 'Ubicación del refugio pendiente')
      : 'A ' + distKm.toFixed(1) + ' km';

    var foodRows = Object.keys(s.foods).map(function(k) {
      var f = s.foods[k];
      var info = foodInfo(s, k);
      var fp = pctOf(f);
      var missing = f.capacity - f.current;
      var pendingQty = getPendingQuantity(state, s.id, k);
      var availableToRequest = Math.max(0, missing - pendingQty);
      var canDonateThis = canDonate && availableToRequest > 0;
      return '<div class="food-row" data-food="' + k + '">' +
        '<div class="food-icon">' + esc(info.emoji) + '</div>' +
        '<div class="food-body">' +
          '<div class="food-head">' +
            '<span>' + esc(info.label) + '</span>' +
            '<span class="food-amount">' + f.current + ' / ' + f.capacity + ' ' + esc(info.unit) + '</span>' +
          '</div>' +
          '<div class="bar"><div class="bar-fill ' + fillClass(fp) + '" style="width:0%" data-target="' + fp + '"></div></div>' +
          (f.note ? '<p class="addr" style="margin:6px 0 0;">📝 ' + esc(f.note) + '</p>' : '') +
          '<div class="food-foot">' +
            '<span class="need ' + needClass(fp) + '">' + (missing > 0 ? 'Faltan ' + missing + ' ' + esc(info.unit) + (pendingQty > 0 ? ' · ' + pendingQty + ' en solicitudes' : '') : '¡Lleno!') + '</span>' +
            '<span class="food-face">' + faceOf(fp) + '</span>' +
            (canDonateThis ? '<button class="donate-btn" data-food="' + k + '">Donar</button>' : '') +
          '</div>' +
        '</div>' +
      '</div>';
    }).join('');

    var previewBanner = isOwner
      ? '<div class="preview-banner"><span>👁️ Vista previa como donante</span><button id="editBtn">Editar</button></div>'
      : '';

    document.getElementById('main').innerHTML =
      '<button class="back-btn" id="backBtn">← Volver</button>' +
      '<section class="detail-hero">' +
        (s.imageUrl ? '<img src="' + esc(s.imageUrl) + '" alt="Foto de ' + esc(s.name) + '" style="display:block;width:100%;max-height:300px;object-fit:cover;border-radius:16px;margin:12px 0;">' : '') +
        '<span class="loc-chip' + (distKm === null ? ' fallback' : '') + '">📍 ' + distanceLabel + '</span>' +
        '<h1>' + esc(s.name) + '</h1>' +
        '<p class="addr">' + esc(s.address) + '</p>' +
        '<div class="updated">● Actualizado <span id="agoText">' + formatAgo(s.lastUpdate) + '</span></div>' +
      '</section>' +
      previewBanner +
      '<div class="overall">' +
        '<span class="big-face" id="overallFace">' + st.face + '</span>' +
        '<div>' +
          '<div class="overall-label" id="overallLabel">' + st.label + '</div>' +
          '<div class="overall-sub" id="overallSub">Almacén al ' + p + '% de su capacidad total</div>' +
        '</div>' +
      '</div>' +
      '<div class="foods">' + foodRows + '</div>' +
      (canDonate ? '<p class="addr" style="text-align:center; margin-top:14px; font-size:11.5px;">Tu solicitud debe ser aceptada por el refugio. El inventario solo se actualiza después de su aceptación.</p>' : '');

    document.getElementById('backBtn').addEventListener('click', function() { go({ name: 'list' }); });
    if (isOwner) {
      document.getElementById('editBtn').addEventListener('click', function() { go({ name: 'dashboard' }); });
    }

    setTimeout(function() {
      $$('.bar-fill[data-target]').forEach(function(el) {
        el.style.width = el.dataset.target + '%';
      });
    }, 30);

    $$('.donate-btn').forEach(function(btn) {
      btn.addEventListener('click', function() { openDonateModal(s.id, btn.dataset.food); });
    });
  }
