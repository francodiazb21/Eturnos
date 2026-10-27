const os = require('node:os');
const { exec } = require('node:child_process');
const SysTray = require('systray2').default;
const { rutaExterna } = require('./ruta-base');

function abrirEnNavegador(url) {
  const comando = os.platform() === 'win32' ? `start "" "${url}"` : `xdg-open "${url}"`;
  exec(comando);
}

// Icono de bandeja del sistema (solo Windows por ahora). Permite abrir la app
// en el navegador o cerrar el servidor sin usar la consola.
function iniciarBandeja({ url, alCerrar }) {
  if (os.platform() !== 'win32') return null;

  const itemAbrir = {
    title: 'Abrir en el navegador',
    tooltip: 'Abrir E-turno',
    checked: false,
    enabled: true,
    click: () => abrirEnNavegador(url),
  };

  const itemCerrar = {
    title: 'Cerrar servidor',
    tooltip: 'Detener E-turno',
    checked: false,
    enabled: true,
    click: () => {
      systray.kill(false);
      alCerrar();
    },
  };

  const systray = new SysTray({
    menu: {
      icon: rutaExterna('assets', 'tray-icon.ico'),
      title: 'E-turno',
      tooltip: `E-turno - ${url}`,
      items: [itemAbrir, SysTray.separator, itemCerrar],
    },
    debug: false,
    // Cuando corre empaquetado con pkg, el binario de la bandeja vive dentro del
    // snapshot virtual y no se puede ejecutar directo: copyDir lo saca a una carpeta real primero.
    copyDir: Boolean(process.pkg),
  });

  systray.onClick((accion) => {
    if (accion.item.click) accion.item.click();
  });

  systray.ready().catch((error) => {
    console.error('No se pudo iniciar el icono de bandeja:', error.message);
  });

  return systray;
}

module.exports = { iniciarBandeja };
