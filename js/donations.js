// Solicitudes de donación: el inventario solo cambia cuando el refugio acepta.
import { state } from './data.js';
import { esc, currentUser, getShelter, foodInfo } from './helpers.js';
import { api, refresh } from './storage.js';

export function getPendingRequests(appState, shelterId) {
  return (appState.donationRequests || [])
    .filter(function(request) {
      return request.shelterId === shelterId && request.status === 'pending';
    })
    .sort(function(a, b) { return a.createdAt - b.createdAt; });
}

export function getPendingCount(appState, shelterId) {
  return getPendingRequests(appState, shelterId).length;
}

export function getPendingQuantity(appState, shelterId, foodKey) {
  return (appState.donationRequests || []).reduce(function(total, request) {
    if (request.shelterId === shelterId && request.foodKey === foodKey && request.status === 'pending') {
      return total + Number(request.quantity || 0);
    }
    return total;
  }, 0);
}

export function openDonateModal(app, shelterId, foodKey) {
  const { toast, render } = app;
  const user = currentUser();
  const shelter = getShelter(shelterId);
  if (!user || user.type !== 'user' || !shelter || !shelter.foods[foodKey]) return;

  const food = shelter.foods[foodKey];
  const info = foodInfo(shelter, foodKey);
  const missing = Math.max(0, food.capacity - food.current);
  const alreadyRequested = getPendingQuantity(state, shelterId, foodKey);
  const available = Math.max(0, missing - alreadyRequested);

  if (available <= 0) {
    toast(alreadyRequested > 0
      ? 'La cantidad disponible ya está reservada en solicitudes pendientes'
      : 'Ese alimento ya está completo');
    return;
  }

  const defaultQty = Math.min(available, Math.max(1, Math.round(food.capacity * 0.2)));
  document.getElementById('modalRoot').innerHTML =
    '<div class="modal-overlay" id="modalOverlay">' +
      '<div class="modal-card">' +
        '<div class="modal-header">' +
          '<span class="food-icon">' + esc(info.emoji) + '</span>' +
          '<div><h3>Ofrecer ' + esc(info.label) + '</h3><p>a ' + esc(shelter.name) + '</p></div>' +
        '</div>' +
        '<div class="modal-body">' +
          '<p>Quedan <strong>' + missing + ' ' + esc(info.unit) + '</strong> por cubrir.' +
          (alreadyRequested ? ' Hay ' + alreadyRequested + ' ' + esc(info.unit) + ' en solicitudes pendientes.' : '') +
          '</p>' +
          (food.note ? '<p>📝 ' + esc(food.note) + '</p>' : '') +
          '<p>Tu solicitud deberá ser aceptada por el refugio. El inventario no cambiará antes de su aceptación.</p>' +
          '<label class="field"><span>Cantidad a ofrecer (' + esc(info.unit) + ')</span>' +
          '<input type="number" id="donateQty" class="edit-input" value="' + defaultQty + '" min="1" max="' + available + '" step="1"></label>' +
          '<p class="donation-available">Disponible para nuevas solicitudes: ' + available + ' ' + esc(info.unit) + '.</p>' +
        '</div>' +
        '<div class="modal-actions">' +
          '<button class="modal-btn secondary" id="modalCancel">Cancelar</button>' +
          '<button class="modal-btn primary" id="modalConfirm">Enviar solicitud</button>' +
        '</div>' +
      '</div>' +
    '</div>';

  const close = function() { document.getElementById('modalRoot').innerHTML = ''; };
  document.getElementById('modalCancel').addEventListener('click', close);
  document.getElementById('modalOverlay').addEventListener('click', function(event) {
    if (event.target.id === 'modalOverlay') close();
  });

  document.getElementById('modalConfirm').addEventListener('click', async function() {
    const input = document.getElementById('donateQty');
    const quantity = Number(input.value);
    const latestFood = shelter.foods[foodKey];
    const latestMissing = latestFood ? Math.max(0, latestFood.capacity - latestFood.current) : 0;
    const latestPending = getPendingQuantity(state, shelterId, foodKey);
    const latestAvailable = Math.max(0, latestMissing - latestPending);

    if (!Number.isInteger(quantity) || quantity < 1 || quantity > latestAvailable) {
      toast('Introduce una cantidad válida. Disponible: ' + latestAvailable + ' ' + info.unit + '.');
      input.max = latestAvailable;
      return;
    }

    this.disabled = true; // evita enviar dos veces con doble clic
    try {
      await api('POST', '/api/donations', { shelterId: shelterId, foodKey: foodKey, quantity: quantity });
      close();
      toast('Solicitud enviada. El refugio debe aceptarla.');
    } catch (error) {
      close();
      toast(error.message);
    }
    await refresh().catch(function() {});
    render();
  });
}

async function answerRequest(app, requestId, action, message) {
  const { toast, render } = app;
  try {
    await api('POST', '/api/donations/' + encodeURIComponent(requestId) + '/' + action);
    toast(message);
  } catch (error) {
    toast(error.message);
  }
  await refresh().catch(function() {});
  render();
}

export function acceptDonationRequest(app, requestId) {
  return answerRequest(app, requestId, 'accept', 'Donación aceptada. Inventario actualizado.');
}

export function rejectDonationRequest(app, requestId) {
  return answerRequest(app, requestId, 'reject', 'Solicitud rechazada.');
}
