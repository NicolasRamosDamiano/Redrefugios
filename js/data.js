// Datos compartidos y estado principal de RedRefugios.
// Los módulos importan estas mismas referencias para trabajar sobre un único estado.

export const FOODS = {
  carne:     { label: 'Carne',     emoji: '🥩', unit: 'kg' },
  vegetales: { label: 'Vegetales', emoji: '🥬', unit: 'kg' },
  leche:     { label: 'Leche',     emoji: '🥛', unit: 'L'  },
  granos:    { label: 'Granos',    emoji: '🌾', unit: 'kg' },
  agua:      { label: 'Agua',      emoji: '💧', unit: 'L'  },
  conservas: { label: 'Conservas', emoji: '🥫', unit: 'u'  },
  frutas:    { label: 'Frutas',    emoji: '🍎', unit: 'kg' },
  pan:       { label: 'Pan',       emoji: '🍞', unit: 'kg' }
};

export const STORAGE_KEY = 'redrefugios_v3';

export const FALLBACK_LOCATION = {
  lat: -34.9011,
  lng: -56.1645,
  label: 'Ubicación de referencia'
};

export const FALLBACK_COORDS_BY_ID = {
  s1: { lat: -34.9058, lng: -56.1695 },
  s2: { lat: -34.8962, lng: -56.1780 },
  s3: { lat: -34.8890, lng: -56.1510 },
  s4: { lat: -34.8750, lng: -56.1920 }
};

export const state = {
  users: [],
  shelters: [],
  donationRequests: [],
  session: null
};

export const view = {
  name: 'auth',
  shelterId: null
};

export const locationState = {
  source: 'fallback', // 'gps' | 'fallback'
  coords: { lat: FALLBACK_LOCATION.lat, lng: FALLBACK_LOCATION.lng },
  loading: false,
  note: 'Permite el acceso a tu ubicación para calcular la distancia real a cada refugio. La ubicación se utiliza en este dispositivo.'
};

export function defaultFoods() {
  return {
    carne:     { current: 0, capacity: 50 },
    vegetales: { current: 0, capacity: 40 },
    leche:     { current: 0, capacity: 30 },
    granos:    { current: 0, capacity: 60 },
    agua:      { current: 0, capacity: 100 },
    conservas: { current: 0, capacity: 80 },
    frutas:    { current: 0, capacity: 25 },
    pan:       { current: 0, capacity: 20 }
  };
}

// Crea los datos de demostración cuando todavía no existe información guardada.
export function createSeedData() {
  return {
    shelters: [
      {
        id: 's1', name: 'Refugio Esperanza', address: 'Av. Principal 123, Centro',
        lat: -34.9058, lng: -56.1695, distance: 0.8, lastUpdate: Date.now(),
        foods: {
          carne: { current: 8, capacity: 50 }, vegetales: { current: 22, capacity: 40 },
          leche: { current: 5, capacity: 30 }, granos: { current: 35, capacity: 60 },
          agua: { current: 80, capacity: 100 }, conservas: { current: 40, capacity: 80 },
          frutas: { current: 10, capacity: 25 }, pan: { current: 6, capacity: 20 }
        }
      },
      {
        id: 's2', name: 'Comedor San José', address: 'Calle Los Olivos 45',
        lat: -34.8962, lng: -56.1780, distance: 1.4, lastUpdate: Date.now() - 60000,
        foods: {
          carne: { current: 42, capacity: 60 }, vegetales: { current: 35, capacity: 50 },
          leche: { current: 20, capacity: 40 }, granos: { current: 55, capacity: 70 },
          agua: { current: 90, capacity: 100 }, conservas: { current: 60, capacity: 90 },
          frutas: { current: 22, capacity: 30 }, pan: { current: 16, capacity: 25 }
        }
      },
      {
        id: 's3', name: 'Hogar Nuevo Amanecer', address: 'Pasaje El Sol 8',
        lat: -34.8890, lng: -56.1510, distance: 2.1, lastUpdate: Date.now() - 120000,
        foods: {
          carne: { current: 48, capacity: 60 }, vegetales: { current: 44, capacity: 55 },
          leche: { current: 34, capacity: 40 }, granos: { current: 60, capacity: 70 },
          agua: { current: 95, capacity: 100 }, conservas: { current: 80, capacity: 90 },
          frutas: { current: 28, capacity: 35 }, pan: { current: 20, capacity: 25 }
        }
      },
      {
        id: 's4', name: 'Centro Comunitario La Paz', address: 'Ruta 5 km 12',
        lat: -34.8750, lng: -56.1920, distance: 3.6, lastUpdate: Date.now() - 300000,
        foods: {
          carne: { current: 20, capacity: 80 }, vegetales: { current: 18, capacity: 60 },
          leche: { current: 10, capacity: 50 }, granos: { current: 30, capacity: 90 },
          agua: { current: 40, capacity: 120 }, conservas: { current: 25, capacity: 100 },
          frutas: { current: 8, capacity: 40 }, pan: { current: 5, capacity: 30 }
        }
      }
    ],
    users: [
      { id: 'u1', email: 'donante@demo.com', password: '123456', name: 'Ana Donante', type: 'user' },
      { id: 'u2', email: 'refugio@demo.com', password: '123456', name: 'Refugio Esperanza', type: 'shelter', shelterId: 's1' }
    ],
    session: null
  };
}
