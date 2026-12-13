// Punto de entrada: coordina los módulos y administra la navegación.
import { state, view, locationState } from './data.js';
import { $$, esc, currentUser, formatAgo, getShelter, toast } from './helpers.js';
import { api, refresh, hasToken, clearData } from './storage.js';
import { renderAuth } from './auth.js';
import { renderList, renderDetail, requestBrowserLocation, openShelter } from './shelters.js';
import { openDonateModal, getPendingCount } from './donations.js';
import { renderDashboard } from './dashboard.js';

function showError(message, error) {
  const box = document.getElementById('errorBox');
  if (!box) return;
  box.style.display = 'block';
  box.textContent = '⚠️ Error: ' + message + (error ? '\n' + (error.stack || error) : '');
}

window.addEventListener('error', function(event) {
  showError(event.message, event.error);
});

window.addEventListener('unhandledrejection', function(event) {
  showError('Promesa rechazada: ' + event.reason);
});

const app = {
  state,
  view,
  locationState,
  toast
};

function go(nextView) {
  view.name = nextView.name;
  view.shelterId = nextView.shelterId || null;
  render();
  window.scrollTo(0, 0);
}

function goHome() {
  const user = currentUser();
  if (!user) return go({ name: 'auth' });
  if (user.type === 'shelter') return go({ name: 'dashboard' });
  return go({ name: 'list' });
}

function renderTopbar() {
  const topbar = document.getElementById('topbar');
  if (!topbar) return;

  const user = currentUser();
  if (!user) {
    topbar.innerHTML = '<div class="brand" id="brandBtn"><span class="brand-icon">🥫</span> RedRefugios</div>';
  } else {
    const role = user.type === 'shelter' ? 'Refugio' : 'Donante';
    const roleClass = user.type === 'shelter' ? 'user-chip shelter' : 'user-chip';
    topbar.innerHTML =
      '<div class="brand" id="brandBtn"><span class="brand-icon">🥫</span> RedRefugios</div>' +
      '<div class="topbar-right">' +
        '<span class="' + roleClass + '" id="topbarUserName">' + esc(user.name.split(' ')[0]) +
          ' <span class="role-badge">' + role + '</span></span>' +
        '<button class="logout-btn" id="logoutBtn">Salir</button>' +
      '</div>';

    document.getElementById('logoutBtn').addEventListener('click', async function() {
      await api('POST', '/api/logout').catch(function() {});
      clearData();
      go({ name: 'auth' });
    });
  }

  const brandButton = document.getElementById('brandBtn');
  if (brandButton) brandButton.addEventListener('click', goHome);
}

function renderNav() {
  const slot = document.getElementById('navSlot');
  if (!slot) return;

  const user = currentUser();
  if (!user || user.type !== 'shelter') {
    slot.innerHTML = '';
    return;
  }

  slot.innerHTML =
    '<nav class="shelter-nav">' +
      '<button class="nav-btn ' + (view.name === 'dashboard' ? 'active' : '') + '" data-view="dashboard">🏠 Mi panel' +
        (getPendingCount(state, user.shelterId) ? ' <span class="nav-count">' + getPendingCount(state, user.shelterId) + '</span>' : '') +
      '</button>' +
      '<button class="nav-btn ' + (view.name === 'list' || view.name === 'detail' ? 'active' : '') + '" data-view="list">🔍 Ver refugios</button>' +
    '</nav>';

  $$('.nav-btn', slot).forEach(function(button) {
    button.addEventListener('click', function() {
      go(button.dataset.view === 'dashboard' ? { name: 'dashboard' } : { name: 'list' });
    });
  });
}

function render() {
  try {
    renderTopbar();
    renderNav();

    if (view.name === 'auth') return renderAuth(app);
    if (!currentUser()) {
      view.name = 'auth';
      view.shelterId = null;
      return renderAuth(app);
    }

    if (view.name === 'list') return renderList(app);
    if (view.name === 'detail') return renderDetail(app, view.shelterId);
    if (view.name === 'dashboard') return renderDashboard(app);
  } catch (error) {
    showError('Fallo al renderizar la vista "' + view.name + '"', error);
    console.error(error);
  }
}

// Los módulos de funcionalidad reciben estas acciones mediante el objeto app.
Object.assign(app, {
  go,
  goHome,
  render,
  renderTopbar,
  requestBrowserLocation: function() { requestBrowserLocation(app); },
  openShelter: function(id) { openShelter(app, id); },
  openDonateModal: function(shelterId, foodKey) { openDonateModal(app, shelterId, foodKey); }
});

// Consulta el servidor cada 5 segundos para ver cambios hechos desde otros dispositivos.
function isIdle() {
  const active = document.activeElement;
  const typing = active && /^(INPUT|SELECT|TEXTAREA)$/.test(active.tagName);
  const modalOpen = document.getElementById('modalRoot').innerHTML !== '';
  const draft = $$('#newNeedForm input').some(function(input) { return input.value !== ''; });
  return !typing && !modalOpen && !draft;
}

async function sync() {
  if (!hasToken()) return;
  const user = currentUser();
  const shelterId = user && user.type === 'shelter' ? user.shelterId : null;
  const previousPending = shelterId ? getPendingCount(state, shelterId) : 0;

  try {
    if (!await refresh(isIdle)) return;
  } catch (error) {
    if (error.status === 401) {
      clearData();
      go({ name: 'auth' });
      toast(error.message);
    }
    return;
  }
  if (shelterId && getPendingCount(state, shelterId) > previousPending) {
    toast('🔔 Tienes una nueva solicitud de donación');
  }
  render();
}

async function boot() {
  try {
    if (hasToken()) {
      await refresh();
      const user = currentUser();
      view.name = user.type === 'shelter' ? 'dashboard' : 'list';
    }
  } catch (error) {
    clearData();
    toast(error.message);
  }
  render();
  const loggedUser = currentUser();
  if (loggedUser && loggedUser.type === 'user') requestBrowserLocation(app);
  setInterval(sync, 5000);
}

// Mantiene actualizado el texto relativo de la última actualización del refugio.
setInterval(function() {
  if (view.name === 'detail' && view.shelterId) {
    const ago = document.getElementById('agoText');
    const shelter = getShelter(view.shelterId);
    if (ago && shelter) ago.textContent = formatAgo(shelter.lastUpdate);
  }
}, 1000);

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
