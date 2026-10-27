const fs = require('node:fs');
const Database = require('better-sqlite3');
const { SECRETO_LICENCIA, MESES_VIGENCIA_PRUEBA } = require('./config');
const { generarClave, validarClave } = require('./licencia-util');
const { rutaExterna } = require('./ruta-base');

fs.mkdirSync(rutaExterna('data'), { recursive: true });
const dbPath = rutaExterna('data', 'eturnos.db');
const db = new Database(dbPath);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS camas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre TEXT NOT NULL UNIQUE,
    paciente_id INTEGER REFERENCES pacientes(id)
  );

  CREATE TABLE IF NOT EXISTS pacientes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    cama TEXT NOT NULL,
    nombre TEXT NOT NULL,
    rut TEXT,
    edad INTEGER,
    fecha_ingreso TEXT NOT NULL,
    medico_tratante TEXT,
    enfermero_cargo TEXT,
    tens_cargo TEXT,
    estado TEXT NOT NULL DEFAULT 'activo',
    fecha_alta TEXT
  );

  CREATE TABLE IF NOT EXISTS categorias_nota (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre TEXT NOT NULL UNIQUE,
    color TEXT NOT NULL DEFAULT 'azul',
    orden INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS notas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    paciente_id INTEGER NOT NULL,
    categoria_id INTEGER REFERENCES categorias_nota(id),
    texto TEXT NOT NULL,
    color TEXT NOT NULL DEFAULT 'azul',
    fecha_creacion TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    realizado INTEGER NOT NULL DEFAULT 0,
    comentario TEXT,
    archivada INTEGER NOT NULL DEFAULT 0,
    fecha_archivado TEXT,
    FOREIGN KEY (paciente_id) REFERENCES pacientes(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS licencia (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    clave TEXT NOT NULL,
    fecha_activacion TEXT NOT NULL,
    fecha_expiracion TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS claves_usadas (
    id_clave TEXT PRIMARY KEY,
    clave TEXT NOT NULL,
    duracion_meses INTEGER NOT NULL,
    fecha_uso TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );
`);

// Migracion: agrega la columna rut a bases de datos creadas antes de que existiera.
const columnasPacientes = db.prepare("PRAGMA table_info(pacientes)").all().map((c) => c.name);
if (!columnasPacientes.includes('rut')) {
  db.exec('ALTER TABLE pacientes ADD COLUMN rut TEXT');
}

// Migracion: agrega la columna categoria_id a bases de datos creadas antes de que existiera.
const columnasNotas = db.prepare("PRAGMA table_info(notas)").all().map((c) => c.name);
if (!columnasNotas.includes('categoria_id')) {
  db.exec('ALTER TABLE notas ADD COLUMN categoria_id INTEGER REFERENCES categorias_nota(id)');
}

// Migracion: notas "realizadas" (con comentario) y archivado, para bases de datos previas.
if (!columnasNotas.includes('realizado')) {
  db.exec('ALTER TABLE notas ADD COLUMN realizado INTEGER NOT NULL DEFAULT 0');
}
if (!columnasNotas.includes('comentario')) {
  db.exec('ALTER TABLE notas ADD COLUMN comentario TEXT');
}
if (!columnasNotas.includes('archivada')) {
  db.exec('ALTER TABLE notas ADD COLUMN archivada INTEGER NOT NULL DEFAULT 0');
}
if (!columnasNotas.includes('fecha_archivado')) {
  db.exec('ALTER TABLE notas ADD COLUMN fecha_archivado TEXT');
}

// Categorias de notas por defecto: dan las "secciones" fijas dentro de cada tarjeta.
const CATEGORIAS_DEFECTO = [
  { nombre: 'Evolución', color: 'azul', orden: 1 },
  { nombre: 'Pendientes / Alertas', color: 'rojo', orden: 2 },
  { nombre: 'Prioridad media', color: 'amarillo', orden: 3 },
  { nombre: 'Indicaciones', color: 'verde', orden: 4 },
];

const totalCategorias = db.prepare('SELECT COUNT(*) AS total FROM categorias_nota').get().total;
if (totalCategorias === 0) {
  const insertarCategoria = db.prepare(
    'INSERT INTO categorias_nota (nombre, color, orden) VALUES (?, ?, ?)'
  );
  for (const cat of CATEGORIAS_DEFECTO) {
    insertarCategoria.run(cat.nombre, cat.color, cat.orden);
  }
}

// Migracion: notas existentes sin categoria se asignan por color a una categoria por defecto.
const notasSinCategoria = db.prepare('SELECT id, color FROM notas WHERE categoria_id IS NULL').all();
if (notasSinCategoria.length > 0) {
  const categoriasPorColor = db.prepare('SELECT id, color FROM categorias_nota').all();
  const asignarCategoria = db.prepare('UPDATE notas SET categoria_id = ? WHERE id = ?');
  for (const nota of notasSinCategoria) {
    const categoria = categoriasPorColor.find((c) => c.color === nota.color) || categoriasPorColor[0];
    if (categoria) asignarCategoria.run(categoria.id, nota.id);
  }
}

function activarClave(clave, duracionMeses, idClave) {
  const activacion = new Date();
  const expiracion = new Date(activacion);
  expiracion.setMonth(expiracion.getMonth() + duracionMeses);

  db.prepare(
    `INSERT INTO licencia (id, clave, fecha_activacion, fecha_expiracion) VALUES (1, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET clave = excluded.clave, fecha_activacion = excluded.fecha_activacion, fecha_expiracion = excluded.fecha_expiracion`
  ).run(clave, activacion.toISOString(), expiracion.toISOString());

  db.prepare(
    'INSERT INTO claves_usadas (id_clave, clave, duracion_meses) VALUES (?, ?, ?)'
  ).run(idClave, clave, duracionMeses);
}

// Primer arranque: se autogenera y activa una clave de prueba (6 meses) usando el mismo
// keygen que usaria el vendedor, para que la app funcione de inmediato sin pasos extra.
const licenciaExistente = db.prepare('SELECT * FROM licencia WHERE id = 1').get();
if (!licenciaExistente) {
  const claveDePrueba = generarClave(SECRETO_LICENCIA, MESES_VIGENCIA_PRUEBA);
  const { idClave, duracionMeses } = validarClave(SECRETO_LICENCIA, claveDePrueba);
  activarClave(claveDePrueba, duracionMeses, idClave);
  console.log(`\nClave de prueba generada y activada (valida ${MESES_VIGENCIA_PRUEBA} meses): ${claveDePrueba}\n`);
}

module.exports = db;
module.exports.activarClave = activarClave;
