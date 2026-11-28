## E-turno v1.0.0

Primera versión pública de **E-turno**, la app para la entrega de turno de enfermería que corre en la red local de la sala, sin internet.

### Descarga e instalación (Windows 10/11, 64 bits)

1. Descarga **`E-turno-v1.0.0-windows-x64.zip`** (más abajo, en *Assets*) y descomprímelo.
2. Ejecuta **`instalar.bat`**. No necesita permisos de administrador.
3. Abre E-turno desde el acceso directo del Escritorio. Los demás computadores de la sala entran con `http://<IP-del-servidor>:3000`.

Incluye una **clave de prueba de 6 meses** que se activa sola en el primer inicio.

### Qué incluye

- Tablero de camas con los datos del paciente y del equipo a cargo (médico, enfermero/a, TENS).
- Notas por secciones de color, con título, que se pueden marcar como realizadas con comentario y archivar.
- Ingreso, cambio de cama (con sus notas), alta, historial y reingreso.
- Filtros y buscador, y ventana flotante de una tarjeta o de una nota.
- Reporte de entrega de turno para imprimir, con espacio para anotar a mano.
- Sincronización en tiempo real entre todos los computadores de la red.
- Respaldos automáticos de la base de datos (al iniciar, cada 6 h y al cerrar).
- Icono en la bandeja del sistema e inicio automático con Windows.

### Notas

- Los datos se guardan solo en el equipo servidor (`%LOCALAPPDATA%\Programs\E-turno\data`).
- Para actualizar a una versión futura basta con ejecutar su `instalar.bat`: los datos se conservan.
- `desinstalar.bat` borra la app **y sus datos**.
