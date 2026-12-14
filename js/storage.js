// Comunicación con el servidor. Los datos viven en MariaDB; "state" es solo una copia en memoria.
import { state } from './data.js';
import { ensureShelterCoords } from './helpers.js';

const TOKEN_KEY = 'redrefugios_token';
// sessionStorage: cada pestaña tiene su sesión, así puedes probar donante y refugio a la vez.
let token = sessionStorage.getItem(TOKEN_KEY);
let snapshot = '';
let writes = 0;

export function hasToken() { return Boolean(token); }

export function setToken(value) {
  token = value;
  if (value) sessionStorage.setItem(TOKEN_KEY, value);
  else sessionStorage.removeItem(TOKEN_KEY);
}

export function clearData() {
  setToken(null);
  snapshot = '';
  state.users = [];
  state.shelters = [];
  state.donationRequests = [];
  state.session = null;
}

export async function api(method, url, body) {
  const headers = {};
  if (token) headers.Authorization = 'Bearer ' + token;
  if (body) headers['Content-Type'] = 'application/json';
  if (method !== 'GET') writes++;

  let response;
  try {
    response = await fetch(url, { method: method, headers: headers, body: body ? JSON.stringify(body) : undefined });
  } catch (error) {
    throw new Error('No hay conexión con el servidor');
  }
  const data = await response.json().catch(function() { return {}; });
  if (!response.ok) {
    const error = new Error(data.error || 'Error en el servidor');
    error.status = response.status;
    throw error;
  }
  return data;
}

// Trae los datos. Devuelve true si cambiaron. "canApply" permite posponerlos si se está escribiendo.
export async function refresh(canApply) {
  const writesBefore = writes;
  const data = await api('GET', '/api/data');
  if (writes !== writesBefore || (canApply && !canApply())) return false;

  const next = JSON.stringify(data);
  if (next === snapshot) return false;
  snapshot = next;
  state.users = data.users;
  state.shelters = data.shelters;
  state.shelters.forEach(ensureShelterCoords);
  state.donationRequests = data.donationRequests;
  state.session = data.session;
  return true;
}

// Sube la foto del refugio como multipart/form-data (no establecer Content-Type manualmente).
export async function uploadShelterImage(file) {
  if (!file) throw new Error('Selecciona una imagen');
  const headers = {};
  if (token) headers.Authorization = 'Bearer ' + token;
  writes++;
  let response;
  try {
    const form = new FormData();
    form.append('image', file);
    response = await fetch('/api/my-shelter/image', { method: 'POST', headers, body: form });
  } catch (error) {
    throw new Error('No hay conexión con el servidor');
  }
  const data = await response.json().catch(function() { return {}; });
  if (!response.ok) {
    const error = new Error(data.error || 'No se pudo subir la imagen');
    error.status = response.status;
    throw error;
  }
  return data;
}
