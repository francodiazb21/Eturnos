const fs = require('node:fs');
const path = require('node:path');
const { rutaExterna } = require('./ruta-base');

const CARPETA_BACKUPS = rutaExterna('data', 'backups');
const MAXIMO_BACKUPS = 30;
const INTERVALO_MS = 6 * 60 * 60 * 1000;

function nombreBackup() {
  const ahora = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const sello =
    `${ahora.getFullYear()}${pad(ahora.getMonth() + 1)}${pad(ahora.getDate())}` +
    `-${pad(ahora.getHours())}${pad(ahora.getMinutes())}${pad(ahora.getSeconds())}`;
  return `eturnos-${sello}.db`;
}

function limpiarBackupsViejos() {
  const archivos = fs
    .readdirSync(CARPETA_BACKUPS)
    .filter((nombre) => nombre.endsWith('.db'))
    .map((nombre) => {
      const ruta = path.join(CARPETA_BACKUPS, nombre);
      return { ruta, mtime: fs.statSync(ruta).mtimeMs };
    })
    .sort((a, b) => b.mtime - a.mtime);

  for (const archivo of archivos.slice(MAXIMO_BACKUPS)) {
    fs.unlinkSync(archivo.ruta);
  }
}

// Usa la API de respaldo online de SQLite (no una copia de archivo): sigue siendo
// consistente aunque el servidor este escribiendo al mismo tiempo (modo WAL).
async function hacerBackup(db) {
  fs.mkdirSync(CARPETA_BACKUPS, { recursive: true });
  const destino = path.join(CARPETA_BACKUPS, nombreBackup());
  await db.backup(destino);
  limpiarBackupsViejos();
  return destino;
}

function iniciarBackupsAutomaticos(db) {
  hacerBackup(db).catch((error) => console.error('No se pudo crear el respaldo inicial:', error.message));

  const intervalo = setInterval(() => {
    hacerBackup(db).catch((error) => console.error('No se pudo crear el respaldo automatico:', error.message));
  }, INTERVALO_MS);

  return intervalo;
}

module.exports = { hacerBackup, iniciarBackupsAutomaticos, CARPETA_BACKUPS };
