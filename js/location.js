// Obtiene coordenadas reales mediante el permiso del navegador.
export function getCurrentCoordinates() {
  return new Promise(function(resolve, reject) {
    if (!navigator.geolocation) {
      reject(new Error('Este navegador no permite obtener la ubicación.'));
      return;
    }

    const localHost = ['localhost', '127.0.0.1', '::1'].includes(window.location.hostname);
    if (window.isSecureContext === false && !localHost) {
      reject(new Error('La ubicación necesita una conexión HTTPS o localhost.'));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      function(position) {
        resolve({ latitude: position.coords.latitude, longitude: position.coords.longitude });
      },
      function(error) {
        let message = 'No se pudo obtener la ubicación.';
        if (error && error.code === 1) message = 'Debes permitir el acceso a la ubicación en tu navegador.';
        else if (error && error.code === 2) message = 'El dispositivo no pudo determinar la ubicación.';
        else if (error && error.code === 3) message = 'La ubicación tardó demasiado. Inténtalo nuevamente.';
        reject(new Error(message));
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 300000 }
    );
  });
}
