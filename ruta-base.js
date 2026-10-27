const path = require('node:path');

// Cuando la app corre empaquetada con pkg (process.pkg existe), los archivos
// reales (base de datos, carpeta public, icono) viven junto al .exe, no dentro
// del snapshot virtual. En desarrollo (node server.js) viven junto a este archivo.
function rutaExterna(...segmentos) {
  const base = process.pkg ? path.dirname(process.execPath) : __dirname;
  return path.join(base, ...segmentos);
}

module.exports = { rutaExterna };
