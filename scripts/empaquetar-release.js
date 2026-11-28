// Arma el paquete de distribucion de E-turno para un release de GitHub:
//   release/E-turno-v<version>-windows-x64.zip
//     app/E-turno.exe, app/public/, app/assets/   (lo que se copia al equipo del cliente)
//     instalar.bat, desinstalar.bat, LEEME.txt
// Nunca incluye la carpeta data/ (base de datos y respaldos con pacientes reales).
// Requisito: haber corrido antes `npm run build:exe` (o usar `npm run release`, que hace todo).
// Uso: node scripts/empaquetar-release.js

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const raiz = path.join(__dirname, '..');
const { version } = require(path.join(raiz, 'package.json'));
const exe = path.join(raiz, 'dist', 'app', 'E-turno.exe');

if (!fs.existsSync(exe)) {
  console.error('No existe dist/app/E-turno.exe. Corre primero: npm run build:exe');
  process.exit(1);
}
if (!fs.existsSync(path.join(raiz, 'secreto.local.js')) && !process.env.SECRETO_LICENCIA) {
  console.warn('\n  ADVERTENCIA: no hay secreto.local.js ni SECRETO_LICENCIA. El .exe quedo firmado con el');
  console.warn('  secreto de EJEMPLO y no aceptara las claves generadas con el secreto real.\n');
}

const nombre = `E-turno-v${version}-windows-x64`;
const carpetaRelease = path.join(raiz, 'release');
const staging = path.join(carpetaRelease, nombre);
const zip = path.join(carpetaRelease, `${nombre}.zip`);

fs.rmSync(staging, { recursive: true, force: true });
fs.rmSync(zip, { force: true });
fs.mkdirSync(path.join(staging, 'app'), { recursive: true });

fs.copyFileSync(exe, path.join(staging, 'app', 'E-turno.exe'));
fs.cpSync(path.join(raiz, 'public'), path.join(staging, 'app', 'public'), { recursive: true });
fs.cpSync(path.join(raiz, 'assets'), path.join(staging, 'app', 'assets'), { recursive: true });
// Los .bat siempre con fin de linea CRLF (cmd.exe falla en algunos casos con LF).
for (const bat of ['instalar.bat', 'desinstalar.bat']) {
  const texto = fs.readFileSync(path.join(raiz, 'instalador', bat), 'utf8').replace(/\r?\n/g, '\r\n');
  fs.writeFileSync(path.join(staging, bat), texto);
}

const leeme = [
  `E-turno v${version} - Entrega de turno de enfermeria`,
  '',
  'INSTALAR',
  '  1. Descomprime este .zip en cualquier carpeta.',
  '  2. Doble clic en instalar.bat.',
  '  3. Abre E-turno desde el acceso directo del Escritorio. Queda un icono junto al reloj',
  '     (clic derecho: "Abrir en el navegador" o "Cerrar servidor").',
  '',
  'USAR DESDE OTROS COMPUTADORES',
  '  Abre en el navegador http://<IP-del-equipo-servidor>:3000 (la IP se ve con el comando ipconfig).',
  '  Si Windows pregunta por el Firewall, permite el acceso en redes privadas.',
  '',
  'ACTUALIZAR',
  '  Ejecuta instalar.bat de la version nueva. Los datos (pacientes, notas, historial) se conservan.',
  '',
  'LICENCIA',
  '  Al primer inicio se activa una clave de prueba de 6 meses.',
  '  Para renovar: Configuracion (engranaje) > Licencia > ingresa la clave nueva.',
  '',
  'DATOS Y RESPALDOS',
  '  %LOCALAPPDATA%\\Programs\\E-turno\\data\\eturnos.db',
  '  Respaldos automaticos (al iniciar, cada 6 horas y al cerrar): data\\backups\\ (ultimos 30).',
  '',
  'DESINSTALAR',
  '  desinstalar.bat (OJO: borra tambien los datos; respalda la carpeta data antes si los necesitas).',
  '',
].join('\r\n');
fs.writeFileSync(path.join(staging, 'LEEME.txt'), leeme, 'utf8');

execFileSync('powershell', [
  '-NoProfile', '-Command',
  `Compress-Archive -Path '${staging}\\*' -DestinationPath '${zip}' -CompressionLevel Optimal`,
], { stdio: 'inherit' });

fs.rmSync(staging, { recursive: true, force: true });
const mb = (fs.statSync(zip).size / 1024 / 1024).toFixed(1);
console.log(`Listo: release/${nombre}.zip (${mb} MB)`);
