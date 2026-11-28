<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/img/logo-horizontal-oscuro.svg">
    <img src="docs/img/logo-horizontal-claro.svg" alt="E-turno" width="420">
  </picture>
</p>

<p align="center">
  <b>Entrega de turno de enfermería, cama por cama, en tiempo real y sin internet.</b><br>
  Un computador de la sala hace de servidor y todo el equipo lo usa desde el navegador.
</p>

<p align="center">
  <a href="https://github.com/francodiazb21/Eturnos/releases/latest"><img alt="Descargar" src="https://img.shields.io/badge/descargar-Windows%20x64-1d4ed8?style=for-the-badge"></a>
</p>

![Tablero de camas de E-turno](docs/img/tablero.png)

## ¿Qué es?

E-turno reemplaza la hoja de papel de la entrega de turno. Cada cama de la sala es una tarjeta con los datos del paciente y sus notas, ordenadas por secciones de color (Evolución, Pendientes / Alertas, Prioridad media, Indicaciones). Lo que escribe una enfermera aparece al instante en los demás computadores de la sala. Al final del turno se imprime el reporte de los pacientes seleccionados.

Funciona **dentro de la red local del servicio**: no necesita internet, ni servidores externos, ni cuentas en la nube. Los datos de los pacientes nunca salen del equipo donde se instala.

## Funciones

- **Tablero de camas.** Cada cama tiene una tarjeta fija, ocupada o «Cama disponible», con nombre, RUT, edad, fecha de ingreso, días hospitalizado (se calcula solo) y el equipo a cargo: médico, enfermero/a y TENS.
- **Notas tipo post-it** con título opcional y sección de color. Se pueden editar, eliminar, marcar como *realizadas* con un comentario («Instalada nueva VVP #20…») y archivar. Las archivadas quedan guardadas en el historial de la cama.
- **Ingreso, cambio de cama y alta.** El paciente se traslada de cama junto con sus notas. Al darle de alta pasa al historial y la cama queda libre. Desde el historial se puede reingresar con los mismos datos.
- **Filtros** por médico, enfermero/a y TENS, y buscador.
- **Ventana flotante** de una tarjeta o de una nota, para tenerla siempre a la vista (Chrome / Edge).
- **Reporte de entrega de turno** de los pacientes seleccionados, listo para imprimir, con la opción de dejar líneas para anotar a mano.
- **Tiempo real.** Varios computadores ven y editan lo mismo a la vez, sin recargar la página.
- **Configurable.** Camas (agregar varias de una vez, renombrar, eliminar) y secciones de notas (nombre, color, orden).
- **Respaldos automáticos** de la base de datos: al iniciar, cada 6 horas y al cerrar. Se guardan los últimos 30.
- **Discreto.** Se inicia con Windows, sin ventanas, con un icono junto al reloj para abrirlo o cerrarlo.

<table>
  <tr>
    <td width="50%"><img src="docs/img/impresion.png" alt="Reporte impreso de entrega de turno"><br><sub>Reporte de entrega de turno, con espacio para notas a mano.</sub></td>
    <td width="50%"><img src="docs/img/historial.png" alt="Historial de pacientes dados de alta"><br><sub>Historial de altas, con la opción de reingresar.</sub><br><br><img src="docs/img/configuracion.png" alt="Configuración de licencia, camas y secciones"><br><sub>Configuración: licencia, camas y secciones de notas.</sub></td>
  </tr>
</table>

> Las capturas usan datos ficticios.

## Instalación (Windows 10 / 11)

1. Descarga `E-turno-vX.Y.Z-windows-x64.zip` desde [Releases](https://github.com/francodiazb21/Eturnos/releases/latest) y descomprímelo.
2. Doble clic en **`instalar.bat`**. Instala para el usuario actual en `%LOCALAPPDATA%\Programs\E-turno` (no pide permisos de administrador), crea accesos directos en el Escritorio y el menú Inicio, y deja configurado el inicio automático con Windows.
3. Abre **E-turno** desde el Escritorio, o con clic derecho en el icono de la bandeja → *Abrir en el navegador*.

**Desde los otros computadores de la sala**, abre en Chrome o Edge `http://<IP-del-servidor>:3000` (la IP se ve con `ipconfig` en el equipo servidor). Si Windows pregunta por el Firewall, permite el acceso en *redes privadas*.

**Actualizar:** ejecuta el `instalar.bat` de la versión nueva. Los datos se conservan.<br>
**Desinstalar:** `desinstalar.bat`. Ojo: borra también los datos; antes copia la carpeta `data` si la necesitas.

## Licencia de uso

E-turno funciona con una clave de licencia. En el primer inicio se activa sola una **clave de prueba de 6 meses**. Cuando vence, la app pide una clave nueva. Para renovarla: **Configuración (⚙) → Licencia**.

Las claves tienen el formato `XXXX-XXXX-XXXX-XXXX`, están firmadas (HMAC-SHA256), traen su duración en meses y se pueden usar una sola vez.

## Datos y privacidad

- Todo queda en una base de datos SQLite en el equipo servidor: `%LOCALAPPDATA%\Programs\E-turno\data\eturnos.db`.
- Los respaldos van a `data\backups\`. Conviene copiar esa carpeta periódicamente a otro medio.
- E-turno no envía datos a internet. No tiene usuarios ni contraseñas: cualquier computador de la red local puede abrirlo, así que úsalo solo en la red interna del servicio.

---

## Desarrollo

Requisitos: **Node.js 24** y Windows (para el ejecutable, el icono de bandeja y los scripts del logo).

```bash
npm install
npm start            # http://localhost:3000
node seed.js         # (opcional) borra la base local y carga 10 camas de prueba
npm run watch:css    # recompila Tailwind mientras editas
```

| Script | Qué hace |
| --- | --- |
| `npm start` | Levanta el servidor (Fastify + Socket.IO) en el puerto `PORT` (3000 por defecto). |
| `npm run build:css` | Compila Tailwind: `src/input.css` → `public/styles.css`. |
| `npm run build:exe` | Empaqueta `dist/app/E-turno.exe` con [@yao-pkg/pkg](https://github.com/yao-pkg/pkg). |
| `npm run build:iconos` | Regenera `assets/tray-icon.ico` y `docs/img/logo-256.png` desde `assets/logo.svg`, usando Edge en modo headless. |
| `npm run release` | CSS, exe y zip de distribución en `release/` (sin la carpeta `data`). |

### Secreto de licencias

Las claves se firman con un secreto que **no está en el repositorio**. `config.js` lo busca en este orden:

1. la variable de entorno `SECRETO_LICENCIA`;
2. el archivo `secreto.local.js` (ignorado por git), que contiene `module.exports = '<secreto>';`;
3. un valor de ejemplo, solo para desarrollo.

El `.exe` del release tiene que compilarse con el mismo secreto que usa `keygen.js` para generar las claves:

```bash
node keygen.js            # 1 clave de 6 meses
node keygen.js 12 5       # 5 claves de 12 meses
```

### Estructura

```
server.js            API REST + Socket.IO + arranque (bandeja, respaldos)
db.js                Esquema SQLite y migraciones; clave de prueba en el primer inicio
backup.js            Respaldos online de SQLite
licencia-util.js     Generación y validación de claves
keygen.js            Generador de claves (lo usa el vendedor, no se publica por HTTP)
tray.js              Icono de bandeja (systray2)
public/              Cliente web: index.html, app.js, print.css, styles.css
instalador/          instalar.bat / desinstalar.bat
scripts/             Generación de iconos y empaquetado del release
```

**Stack:** Node.js 24 · Fastify 5 · better-sqlite3 · Socket.IO 4 · Tailwind CSS 3 · HTML/JS sin frameworks.
