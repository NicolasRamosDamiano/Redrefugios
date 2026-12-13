// Registro, inicio de sesión y acceso de demostración.
// Registro, inicio de sesión y acceso de demostración.
import { currentUser } from './helpers.js';
import { getCurrentCoordinates } from './location.js';
import { api, setToken, refresh } from './storage.js';

export function renderAuth(app) {
  const { view, goHome, toast } = app;

  view.name = 'auth';
  view.shelterId = null;

  document.getElementById('main').innerHTML =
    '<div class="auth-brand">' +
      '<div class="auth-icon">🥫</div>' +
      '<h1>RedRefugios</h1>' +
      '<p>Conecta donantes con refugios que necesitan ayuda</p>' +
    '</div>' +
    '<div class="auth-card">' +
      '<div class="demo-box">' +
        '<p>⚡ Acceso rápido de prueba</p>' +
        '<div class="demo-btns">' +
          '<button class="demo-btn" id="demoDonor"><span class="emo">👤</span>Entrar como donante</button>' +
          '<button class="demo-btn" id="demoShelter"><span class="emo">🏠</span>Entrar como refugio</button>' +
        '</div>' +
      '</div>' +
      '<div class="auth-tabs">' +
        '<button class="auth-tab active" data-tab="login">Iniciar sesión</button>' +
        '<button class="auth-tab" data-tab="register">Crear cuenta</button>' +
      '</div>' +
      '<form class="auth-form" id="loginForm">' +
        '<label class="field"><span>Email</span><input type="email" name="email" required placeholder="tu@email.com"></label>' +
        '<label class="field"><span>Contraseña</span><input type="password" name="password" required placeholder="••••••"></label>' +
        '<button type="submit" class="auth-submit">Entrar</button>' +
        '<div class="auth-error" id="loginError"></div>' +
      '</form>' +
      '<form class="auth-form hidden" id="registerForm">' +
        '<div class="role-selector">' +
          '<button type="button" class="role-btn active" data-role="user">' +
            '<span class="role-emoji">👤</span>' +
            '<span class="role-name">Donante</span>' +
            '<span class="role-desc">Ver refugios y donar</span>' +
          '</button>' +
          '<button type="button" class="role-btn" data-role="shelter">' +
            '<span class="role-emoji">🏠</span>' +
            '<span class="role-name">Refugio</span>' +
            '<span class="role-desc">Gestiono un refugio</span>' +
          '</button>' +
        '</div>' +
        '<label class="field"><span>Nombre</span><input type="text" name="name" required placeholder="Tu nombre"></label>' +
        '<label class="field"><span>Email</span><input type="email" name="email" required placeholder="tu@email.com"></label>' +
        '<label class="field"><span>Contraseña</span><input type="password" name="password" required minlength="6" placeholder="Mín. 6 caracteres"></label>' +
        '<div id="shelterFields" class="hidden">' +
          '<label class="field" style="margin-bottom:12px;"><span>Dirección</span><input type="text" name="address" placeholder="Calle y número"></label>' +
          '<p class="location-help">Al crear la cuenta, te pediremos permiso para guardar la ubicación del refugio y calcular la distancia real para los donantes.</p>' +
        '</div>' +
        '<button type="submit" class="auth-submit">Crear cuenta</button>' +
        '<div class="auth-error" id="registerError"></div>' +
      '</form>' +
    '</div>';

  // Guarda la sesión que devuelve el servidor y entra a la app.
  async function enter(url, body, errorId) {
    try {
      const result = await api('POST', url, body);

      setToken(result.token);
      await refresh();
      goHome();

      const loggedUser = currentUser();

      if (
        loggedUser &&
        loggedUser.type === 'user' &&
        typeof app.requestBrowserLocation === 'function'
      ) {
        app.requestBrowserLocation();
      }

      return true;
    } catch (error) {
      const box = errorId && document.getElementById(errorId);

      if (box) {
        box.textContent = error.message;
      } else {
        toast(error.message);
      }

      return false;
    }
  }

  // Acceso de prueba como donante.
  document.getElementById('demoDonor').addEventListener('click', function() {
    enter('/api/login', {
      email: 'donante@demo.com',
      password: '123456'
    });
  });

  // Acceso de prueba como refugio.
  document.getElementById('demoShelter').addEventListener('click', function() {
    enter('/api/login', {
      email: 'refugio@demo.com',
      password: '123456'
    });
  });

  // Cambio entre las pestañas de inicio de sesión y registro.
  let activeRole = 'user';

  document.querySelectorAll('.auth-tab').forEach(function(tab) {
    tab.addEventListener('click', function() {
      document.querySelectorAll('.auth-tab').forEach(function(t) {
        t.classList.remove('active');
      });

      tab.classList.add('active');

      document.getElementById('loginForm').classList.toggle(
        'hidden',
        tab.dataset.tab !== 'login'
      );

      document.getElementById('registerForm').classList.toggle(
        'hidden',
        tab.dataset.tab !== 'register'
      );
    });
  });

  // Selección del tipo de cuenta.
  document.querySelectorAll('.role-btn').forEach(function(btn) {
    btn.addEventListener('click', function() {
      document.querySelectorAll('.role-btn').forEach(function(b) {
        b.classList.remove('active');
      });

      btn.classList.add('active');
      activeRole = btn.dataset.role;

      document.getElementById('shelterFields').classList.toggle(
        'hidden',
        activeRole !== 'shelter'
      );
    });
  });

  // Inicio de sesión.
  document.getElementById('loginForm').addEventListener('submit', async function(e) {
    e.preventDefault();

    const body = Object.fromEntries(new FormData(e.target));

    if (await enter('/api/login', body, 'loginError')) {
      toast('¡Bienvenido!');
    }
  });

  // Registro de usuario o refugio.
  document.getElementById('registerForm').addEventListener('submit', async function(e) {
    e.preventDefault();

    const body = Object.fromEntries(new FormData(e.target));
    body.role = activeRole;

    const button = e.target.querySelector('button[type="submit"]');
    const errorBox = document.getElementById('registerError');

    button.disabled = true;
    errorBox.textContent = '';

    try {
      if (activeRole === 'shelter') {
        button.textContent = 'Obteniendo ubicación...';

        Object.assign(body, await getCurrentCoordinates());
      }

      if (await enter('/api/register', body, 'registerError')) {
        toast(
          body.role === 'shelter'
            ? '¡Refugio registrado!'
            : '¡Cuenta creada!'
        );
      }
    } catch (error) {
      errorBox.textContent = error.message;
    } finally {
      button.disabled = false;
      button.textContent = 'Crear cuenta';
    }
  });
}