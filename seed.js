// Script de datos de prueba: crea 10 camas con pacientes activos (y un par de altas
// de ejemplo en el historial) para probar la app.
// Uso: node seed.js  (vuelve a crear la base de datos desde cero)

const fs = require('node:fs');
const path = require('node:path');

const dbPath = path.join(__dirname, 'data', 'eturnos.db');
for (const sufijo of ['', '-wal', '-shm']) {
  const archivo = dbPath + sufijo;
  if (fs.existsSync(archivo)) fs.unlinkSync(archivo);
}

const db = require('./db');

function hace(dias) {
  const fecha = new Date();
  fecha.setDate(fecha.getDate() - dias);
  return fecha.toISOString().slice(0, 10);
}

function haceFechaHora(dias) {
  const fecha = new Date();
  fecha.setDate(fecha.getDate() - dias);
  return fecha.toISOString().slice(0, 19).replace('T', ' ');
}

const pacientesActivos = [
  { cama: '101-A', nombre: 'Juana Pérez Soto', rut: '8.123.456-7', edad: 78, dias: 1, medico: 'Dr. Contreras', enfermero: 'Camila Rojas', tens: 'Pedro Muñoz' },
  { cama: '101-B', nombre: 'Manuel Silva Vera', rut: '10.234.567-8', edad: 65, dias: 3, medico: 'Dra. Fuentes', enfermero: 'Camila Rojas', tens: 'Pedro Muñoz' },
  { cama: '102-A', nombre: 'Rosa González Díaz', rut: '6.345.678-9', edad: 82, dias: 7, medico: 'Dr. Contreras', enfermero: 'Felipe Araya', tens: 'Daniela Soto' },
  { cama: '102-B', nombre: 'Carlos Ibáñez Reyes', rut: '12.456.789-0', edad: 54, dias: 2, medico: 'Dra. Morales', enfermero: 'Felipe Araya', tens: 'Daniela Soto' },
  { cama: '103-A', nombre: 'Teresa Flores Castro', rut: '5.567.890-1', edad: 91, dias: 12, medico: 'Dra. Fuentes', enfermero: 'Camila Rojas', tens: 'Daniela Soto' },
  { cama: '103-B', nombre: 'Jorge Herrera Pino', rut: '14.678.901-2', edad: 47, dias: 0, medico: 'Dr. Contreras', enfermero: 'Felipe Araya', tens: 'Pedro Muñoz' },
  { cama: '104-A', nombre: 'Marta Sepúlveda Vidal', rut: '9.789.012-3', edad: 70, dias: 5, medico: 'Dra. Morales', enfermero: 'Camila Rojas', tens: 'Pedro Muñoz' },
  { cama: '104-B', nombre: 'Luis Tapia Cornejo', rut: '11.890.123-4', edad: 60, dias: 20, medico: 'Dr. Contreras', enfermero: 'Felipe Araya', tens: 'Daniela Soto' },
  { cama: '105-A', nombre: 'Ana María Bravo', rut: '7.901.234-5', edad: 88, dias: 4, medico: 'Dra. Fuentes', enfermero: 'Camila Rojas', tens: 'Daniela Soto' },
  { cama: '105-B', nombre: 'Patricio Núñez Ortiz', rut: '13.012.345-6', edad: 59, dias: 9, medico: 'Dra. Morales', enfermero: 'Felipe Araya', tens: 'Pedro Muñoz' },
];

// Ejemplo de camas ya dadas de alta: quedan libres pero su historial queda guardado.
const pacientesHistorial = [
  { cama: '106-A', nombre: 'Eduardo Campos Lara', rut: '4.111.222-3', edad: 73, diasIngreso: 15, diasAlta: 2, medico: 'Dr. Contreras', enfermero: 'Camila Rojas', tens: 'Pedro Muñoz' },
  { cama: '106-B', nombre: 'Gloria Muñoz Araya', rut: '15.222.333-4', edad: 68, diasIngreso: 8, diasAlta: 1, medico: 'Dra. Fuentes', enfermero: 'Felipe Araya', tens: 'Daniela Soto' },
];

const notasEjemplo = [
  { color: 'rojo', texto: 'Alergia a penicilina. Riesgo de caída, requiere baranda arriba.' },
  { color: 'amarillo', texto: 'Pendiente toma de examen de sangre en ayunas.' },
  { color: 'verde', texto: 'Indicación médica: control de signos vitales cada 4 horas.' },
  { color: 'azul', texto: 'Familiar informado sobre evolución durante visita de la mañana.' },
];

const categoriasPorColor = {};
for (const cat of db.prepare('SELECT * FROM categorias_nota').all()) {
  categoriasPorColor[cat.color] = cat;
}

const insertarCama = db.prepare('INSERT INTO camas (nombre, paciente_id) VALUES (?, ?)');
const ocuparCama = db.prepare('UPDATE camas SET paciente_id = ? WHERE id = ?');
const insertarPaciente = db.prepare(`
  INSERT INTO pacientes (cama, nombre, rut, edad, fecha_ingreso, medico_tratante, enfermero_cargo, tens_cargo, estado, fecha_alta)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);
const insertarNota = db.prepare('INSERT INTO notas (paciente_id, categoria_id, texto, color) VALUES (?, ?, ?, ?)');

const transaccion = db.transaction(() => {
  pacientesActivos.forEach((p, indice) => {
    const camaResult = insertarCama.run(p.cama, null);
    const camaId = camaResult.lastInsertRowid;

    const pacienteResult = insertarPaciente.run(
      p.cama, p.nombre, p.rut, p.edad, hace(p.dias), p.medico, p.enfermero, p.tens, 'activo', null
    );
    const pacienteId = pacienteResult.lastInsertRowid;
    ocuparCama.run(pacienteId, camaId);

    const cantidadNotas = (indice % 3) + 1;
    for (let i = 0; i < cantidadNotas; i += 1) {
      const nota = notasEjemplo[(indice + i) % notasEjemplo.length];
      const categoria = categoriasPorColor[nota.color];
      insertarNota.run(pacienteId, categoria ? categoria.id : null, nota.texto, nota.color);
    }
  });

  pacientesHistorial.forEach((p) => {
    insertarCama.run(p.cama, null); // la cama queda libre, lista para un nuevo ingreso

    const pacienteResult = insertarPaciente.run(
      p.cama, p.nombre, p.rut, p.edad, hace(p.diasIngreso), p.medico, p.enfermero, p.tens,
      'alta', haceFechaHora(p.diasAlta)
    );
    const pacienteId = pacienteResult.lastInsertRowid;
    const categoriaVerde = categoriasPorColor.verde;
    insertarNota.run(
      pacienteId,
      categoriaVerde ? categoriaVerde.id : null,
      'Evolución favorable, alta médica indicada por equipo tratante.',
      'verde'
    );
  });
});

transaccion();

console.log(
  `Datos de prueba insertados: ${pacientesActivos.length} camas activas (101-A a 105-B) + ` +
    `${pacientesHistorial.length} camas disponibles con historial (106-A, 106-B).`
);
