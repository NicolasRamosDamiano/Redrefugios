REDREFUGIOS - ESTRUCTURA MODULAR

Estructura del proyecto:

redrefugios/
├── index.html
├── css/
│   └── styles.css
└── js/
    ├── main.js
    ├── data.js
    ├── storage.js
    ├── helpers.js
    ├── auth.js
    ├── shelters.js
    ├── dashboard.js
    └── donations.js

FUNCIONALIDAD DE SOLICITUDES DE DONACIÓN

1. El donante abre un refugio y elige un alimento para ofrecer.
2. Al enviar, se crea una solicitud con estado "Pendiente".
3. El stock del refugio NO cambia mientras la solicitud esté pendiente.
4. En el panel del refugio aparece un aviso y la lista de solicitudes pendientes.
5. El refugio puede aceptar o rechazar cada solicitud.
6. Al aceptar, la cantidad se suma al inventario y se actualiza la fecha del refugio.
7. Al rechazar, el stock no cambia y la cantidad reservada vuelve a estar disponible para otras solicitudes.
8. El donante puede consultar el estado de sus últimas solicitudes en "Mis donaciones".

Las cantidades que ya están en solicitudes pendientes se reservan para evitar que varias solicitudes superen la capacidad disponible.

PRUEBA CON DOS CUENTAS

Puedes probarlo en una sola pestaña iniciando como donante, enviando una solicitud, cerrando sesión e iniciando como refugio.

También puedes probar el aviso entre dos pestañas del mismo navegador: inicia como refugio en la primera pestaña. Abre la misma dirección en una segunda pestaña, cierra la sesión que aparezca allí e inicia como donante. Cuando envíes una solicitud, el panel del refugio abierto en la primera pestaña recibirá el aviso.

CUENTAS DE DEMOSTRACIÓN

Donante: donante@demo.com / 123456
Refugio: refugio@demo.com / 123456

QUE HACE CADA ARCHIVO

- main.js: inicia la aplicación, navega entre vistas y sincroniza datos entre pestañas.
- data.js: contiene categorías, datos de prueba y estado compartido.
- helpers.js: reúne funciones generales, cálculos y geolocalización.
- auth.js: gestiona registro, inicio de sesión y cuentas demo.
- shelters.js: muestra el listado, tarjetas, detalle y ubicación.
- dashboard.js: panel del refugio, edición de inventario y revisión de solicitudes.
- donations.js: crea solicitudes y controla su aceptación o rechazo.
