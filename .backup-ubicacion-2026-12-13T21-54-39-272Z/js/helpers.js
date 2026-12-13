// Funciones reutilizables: DOM, formato, cálculos y geolocalización.
import {
  FOODS, state, locationState, FALLBACK_LOCATION, FALLBACK_COORDS_BY_ID
} from './data.js';

export function toRad(deg) {
    return (deg * Math.PI) / 180;
  }

export function haversineKm(lat1, lng1, lat2, lng2) {
    var R = 6371;
    var dLat = toRad(lat2 - lat1);
    var dLng = toRad(lng2 - lng1);
    var a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) * Math.sin(dLng / 2);
    var c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }

export function ensureShelterCoords(s) {
    if (s && typeof s.lat === 'number' && typeof s.lng === 'number' && !isNaN(s.lat) && !isNaN(s.lng)) {
      return { lat: s.lat, lng: s.lng };
    }
    var fb = FALLBACK_COORDS_BY_ID[s && s.id];
    if (fb) {
      s.lat = fb.lat;
      s.lng = fb.lng;
      return fb;
    }
    var offsetKm = typeof s.distance === 'number' && !isNaN(s.distance) ? s.distance : 1.0;
    var degOffset = offsetKm / 111;
    s.lat = FALLBACK_LOCATION.lat + degOffset;
    s.lng = FALLBACK_LOCATION.lng;
    return { lat: s.lat, lng: s.lng };
  }

export function distanceToShelter(s) {
    if (locationState.source === 'fallback' && typeof s.distance === 'number' && !isNaN(s.distance)) {
      return s.distance;
    }
    var c = ensureShelterCoords(s);
    return haversineKm(locationState.coords.lat, locationState.coords.lng, c.lat, c.lng);
  }

export function useFallbackLocation(reasonMessage) {
    locationState.source = 'fallback';
    locationState.coords = { lat: FALLBACK_LOCATION.lat, lng: FALLBACK_LOCATION.lng };
    locationState.loading = false;
    locationState.note = reasonMessage;
  }

export function $(sel, root) { return (root || document).querySelector(sel); }
export function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

export function esc(s) {
    return String(s).replace(/[&<>"']/g, function(c) {
      return { '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c];
    });
  }
export function uid(p) { return (p || 'id') + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

export function currentUser() {
    if (!state.session) return null;
    return state.users.filter(function(u) { return u.id === state.session.userId; })[0] || null;
  }
export function getShelter(id) {
    return state.shelters.filter(function(s) { return s.id === id; })[0] || null;
  }

// Datos visibles de una categoría: las fijas salen de FOODS y las propias del refugio.
// "saved" permite mostrar solicitudes aunque la categoría ya se haya eliminado.
export function foodInfo(shelter, key, saved) {
    if (FOODS[key]) return FOODS[key];
    var own = (shelter && shelter.foods && shelter.foods[key]) || saved || {};
    return { label: own.label || 'Alimento', emoji: own.emoji || '📦', unit: own.unit || '' };
  }

export function pctOf(f) {
    if (!f.capacity || f.capacity <= 0) return 0;
    return Math.min(100, Math.round((f.current / f.capacity) * 100));
  }
export function overallPct(s) {
    var keys = Object.keys(s.foods || {});
    if (!keys.length) return 0;
    var sum = 0;
    for (var i = 0; i < keys.length; i++) {
      var f = s.foods[keys[i]];
      sum += f.capacity > 0 ? (f.current / f.capacity) : 0;
    }
    return Math.round((sum / keys.length) * 100);
  }
export function fillClass(p) { return p >= 70 ? 'fill-good' : p >= 40 ? 'fill-mid' : 'fill-bad'; }
export function statusOf(p) {
    if (p >= 70) return { face: '😊', label: 'Bien abastecido', cls: 'good' };
    if (p >= 40) return { face: '😐', label: 'Necesita reposición', cls: 'mid' };
    return { face: '😢', label: 'Necesita ayuda urgente', cls: 'bad' };
  }
export function needClass(p) { return p >= 70 ? 'need-good' : p >= 40 ? 'need-mid' : 'need-bad'; }
export function faceOf(p) { return p >= 70 ? '😊' : p >= 40 ? '😐' : '😢'; }

export function criticalFoods(s, limit) {
    limit = limit || 3;
    return Object.keys(s.foods).map(function(k) {
      return { k: k, p: s.foods[k].current / s.foods[k].capacity };
    }).filter(function(x) { return x.p < 0.7; })
      .sort(function(a, b) { return a.p - b.p; })
      .slice(0, limit)
      .map(function(x) { return foodInfo(s, x.k).label; });
  }

export function formatAgo(ts) {
    var s = Math.max(0, Math.floor((Date.now() - ts) / 1000));
    if (s < 5) return 'hace instantes';
    if (s < 60) return 'hace ' + s + 's';
    var m = Math.floor(s / 60);
    if (m < 60) return 'hace ' + m + ' min';
    return 'hace ' + Math.floor(m / 60) + ' h';
  }

  var toastTimer = null;
export function toast(msg) {
    var t = document.getElementById('toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function() { t.classList.remove('show'); }, 2200);
  }

