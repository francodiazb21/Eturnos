const os = require('node:os');
const Fastify = require('fastify');
const fastifyStatic = require('@fastify/static');
const { Server } = require('socket.io');

const db = require('./db');
const { SECRETO_LICENCIA } = require('./config');
const { validarClave } = require('./licencia-util');
const { iniciarBandeja } = require('./tray');
const { rutaExterna } = require('./ruta-base');
const { hacerBackup, iniciarBackupsAutomaticos } = require('./backup');

const PORT = process.env.PORT || 3000;
const HOST = '0.0.0.0';

const fastify = Fastify({ logger: false });

fastify.register(fastifyStatic, {
  root: rutaExterna('public'),
  prefix: '/',
});

// ---------- Helpers ----------

function getNotasDePaciente(pacienteId) {
  return db
    .prepare(
      `SELECT n.id, n.paciente_id, n.categoria_id, n.texto, n.fecha_creacion,
              n.realizado, n.comentario, n.archivada, n.fecha_archivado,
              COALESCE(c.color, n.color) AS color,
              c.nombre AS categoria_nombre
       FROM notas n
       LEFT JOIN categorias_nota c ON c.id = n.categoria_id
       WHERE n.paciente_id = ?
       ORDER BY n.fecha_creacion DESC, n.id DESC`
    )
    .all(pacienteId);
}

function getPacienteConNotas(id) {
  const paciente = db.prepare('SELECT * FROM pacientes WHERE id = ?').get(id);
  if (!paciente) return null;
  paciente.notas = getNotasDePaciente(id);
  return paciente;
}

function getPacientesPorEstado(estado) {
  const pacientes = db
    .prepare('SELECT * FROM pacientes WHERE estado = ? ORDER BY fecha_ingreso DESC, cama ASC')
    .all(estado);
  for (const p of pacientes) {
    p.notas = getNotasDePaciente(p.id);
  }
  return pacientes;
}

function getCamaPorId(camaId) {
  const cama = db.prepare('SELECT * FROM camas WHERE id = ?').get(camaId);
  if (!cama) return null;
  return { id: cama.id, nombre: cama.nombre, paciente: cama.paciente_id ? getPacienteConNotas(cama.paciente_id) : null };
}

function getCamaPorPacienteId(pacienteId) {
  const cama = db.prepare('SELECT * FROM camas WHERE paciente_id = ?').get(pacienteId);
  return cama || null;
}

function getCamas() {
  const camas = db.prepare('SELECT * FROM camas ORDER BY nombre ASC').all();
  return camas.map((cama) => ({
    id: cama.id,
    nombre: cama.nombre,
    paciente: cama.paciente_id ? getPacienteConNotas(cama.paciente_id) : null,
  }));
}

function emitirCamaActualizada(camaId) {
  const cama = getCamaPorId(camaId);
  if (cama) fastify.io.emit('cama:actualizada', cama);
  return cama;
}

function emitirTodasLasCamasOcupadas() {
  const ids = db.prepare('SELECT id FROM camas WHERE paciente_id IS NOT NULL').all().map((r) => r.id);
  for (const id of ids) emitirCamaActualizada(id);
}

// ---------- Categorias de notas (secciones configurables) ----------

function getCategorias() {
  return db.prepare('SELECT * FROM categorias_nota ORDER BY orden ASC, id ASC').all();
}

function emitirCategorias() {
  const categorias = getCategorias();
  fastify.io.emit('categorias:actualizadas', categorias);
  return categorias;
}

fastify.get('/api/categorias', async () => getCategorias());

fastify.post('/api/categorias', async (request, reply) => {
  const { nombre, color } = request.body || {};
  if (!nombre) return reply.code(400).send({ error: 'nombre es obligatorio' });

  const existente = db.prepare('SELECT 1 FROM categorias_nota WHERE nombre = ?').get(nombre);
  if (existente) return reply.code(409).send({ error: 'Ya existe una categoria con ese nombre.' });

  const maxOrden = db.prepare('SELECT MAX(orden) AS maximo FROM categorias_nota').get().maximo || 0;
  db.prepare('INSERT INTO categorias_nota (nombre, color, orden) VALUES (?, ?, ?)').run(
    nombre,
    color || 'azul',
    maxOrden + 1
  );

  return reply.code(201).send(emitirCategorias());
});

fastify.put('/api/categorias/:id', async (request, reply) => {
  const id = Number(request.params.id);
  const existente = db.prepare('SELECT * FROM categorias_nota WHERE id = ?').get(id);
  if (!existente) return reply.code(404).send({ error: 'Categoria no encontrada' });

  const datos = { ...existente, ...request.body };
  db.prepare('UPDATE categorias_nota SET nombre = ?, color = ?, orden = ? WHERE id = ?').run(
    datos.nombre,
    datos.color,
    datos.orden,
    id
  );

  const categorias = emitirCategorias();
  emitirTodasLasCamasOcupadas();
  return categorias;
});

fastify.post('/api/categorias/:id/mover', async (request, reply) => {
  const id = Number(request.params.id);
  const { direccion } = request.body || {};
  const categorias = getCategorias();
  const indice = categorias.findIndex((c) => c.id === id);
  if (indice === -1) return reply.code(404).send({ error: 'Categoria no encontrada' });

  const indiceVecino = direccion === 'arriba' ? indice - 1 : indice + 1;
  if (indiceVecino < 0 || indiceVecino >= categorias.length) return getCategorias();

  const actual = categorias[indice];
  const vecino = categorias[indiceVecino];
  db.prepare('UPDATE categorias_nota SET orden = ? WHERE id = ?').run(vecino.orden, actual.id);
  db.prepare('UPDATE categorias_nota SET orden = ? WHERE id = ?').run(actual.orden, vecino.id);

  return emitirCategorias();
});

fastify.delete('/api/categorias/:id', async (request, reply) => {
  const id = Number(request.params.id);
  const existente = db.prepare('SELECT * FROM categorias_nota WHERE id = ?').get(id);
  if (!existente) return reply.code(404).send({ error: 'Categoria no encontrada' });

  db.prepare('UPDATE notas SET categoria_id = NULL WHERE categoria_id = ?').run(id);
  db.prepare('DELETE FROM categorias_nota WHERE id = ?').run(id);

  const categorias = emitirCategorias();
  emitirTodasLasCamasOcupadas();
  return categorias;
});

// ---------- Licencia de prueba ----------

function obtenerEstadoLicencia() {
  const licencia = db.prepare('SELECT * FROM licencia WHERE id = 1').get();
  const ahora = new Date();
  const expiracion = new Date(licencia.fecha_expiracion);
  const vencida = ahora.getTime() > expiracion.getTime();
  const diasRestantes = Math.ceil((expiracion.getTime() - ahora.getTime()) / 86400000);
  return {
    fecha_activacion: licencia.fecha_activacion,
    fecha_expiracion: licencia.fecha_expiracion,
    dias_restantes: vencida ? 0 : diasRestantes,
    vencida,
  };
}

fastify.addHook('onRequest', async (request, reply) => {
  const esApi = request.url.startsWith('/api/');
  const esRutaLicencia = request.url.startsWith('/api/licencia');
  if (!esApi || esRutaLicencia) return;

  const estado = obtenerEstadoLicencia();
  if (estado.vencida) {
    reply.code(403).send({ error: 'La clave de prueba expiro. Debes renovarla para continuar.', vencida: true });
  }
});

fastify.get('/api/licencia', async () => obtenerEstadoLicencia());

fastify.post('/api/licencia/renovar', async (request, reply) => {
  const { clave } = request.body || {};
  if (!clave) {
    return reply.code(400).send({ error: 'Debes ingresar una clave.' });
  }

  const resultado = validarClave(SECRETO_LICENCIA, clave);
  if (!resultado.valida) {
    return reply.code(401).send({ error: 'Clave invalida.' });
  }

  const yaUsada = db.prepare('SELECT 1 FROM claves_usadas WHERE id_clave = ?').get(resultado.idClave);
  if (yaUsada) {
    return reply.code(409).send({ error: 'Esta clave ya fue utilizada anteriormente. Usa una clave nueva.' });
  }

  const claveNormalizada = clave.toUpperCase().trim();
  db.activarClave(claveNormalizada, resultado.duracionMeses, resultado.idClave);

  const estado = obtenerEstadoLicencia();
  fastify.io?.emit('licencia:renovada', estado);
  return estado;
});

// ---------- REST API ----------

// Tablero de camas: cada cama es un slot fijo, ocupado por un paciente activo o vacio.
fastify.get('/api/camas', async () => getCamas());

// Crear una cama vacia nueva (para ampliar la sala desde Configuracion).
fastify.post('/api/camas', async (request, reply) => {
  const nombre = (request.body?.nombre || '').trim();
  if (!nombre) return reply.code(400).send({ error: 'nombre es obligatorio' });

  const existente = db.prepare('SELECT 1 FROM camas WHERE nombre = ?').get(nombre);
  if (existente) return reply.code(409).send({ error: `Ya existe una cama llamada ${nombre}.` });

  const result = db.prepare('INSERT INTO camas (nombre) VALUES (?)').run(nombre);
  const cama = emitirCamaActualizada(result.lastInsertRowid);
  return reply.code(201).send(cama);
});

// Renombrar una cama (si esta ocupada, el paciente.cama tambien se actualiza).
fastify.put('/api/camas/:id', async (request, reply) => {
  const id = Number(request.params.id);
  const cama = db.prepare('SELECT * FROM camas WHERE id = ?').get(id);
  if (!cama) return reply.code(404).send({ error: 'Cama no encontrada' });

  const nombre = (request.body?.nombre || '').trim();
  if (!nombre) return reply.code(400).send({ error: 'nombre es obligatorio' });

  const duplicada = db.prepare('SELECT 1 FROM camas WHERE nombre = ? AND id != ?').get(nombre, id);
  if (duplicada) return reply.code(409).send({ error: `Ya existe una cama llamada ${nombre}.` });

  db.prepare('UPDATE camas SET nombre = ? WHERE id = ?').run(nombre, id);
  if (cama.paciente_id) {
    db.prepare('UPDATE pacientes SET cama = ? WHERE id = ?').run(nombre, cama.paciente_id);
  }

  return emitirCamaActualizada(id);
});

// Eliminar una cama vacia (no se puede eliminar si esta ocupada).
fastify.delete('/api/camas/:id', async (request, reply) => {
  const id = Number(request.params.id);
  const cama = db.prepare('SELECT * FROM camas WHERE id = ?').get(id);
  if (!cama) return reply.code(404).send({ error: 'Cama no encontrada' });
  if (cama.paciente_id) return reply.code(409).send({ error: 'No se puede eliminar una cama ocupada.' });

  db.prepare('DELETE FROM camas WHERE id = ?').run(id);
  fastify.io.emit('cama:eliminada', { id });
  return { id };
});

// Historial: pacientes dados de alta (sus datos persisten, la cama queda libre).
fastify.get('/api/pacientes', async (request) => {
  const estado = request.query.estado || 'alta';
  return getPacientesPorEstado(estado);
});

fastify.get('/api/pacientes/:id', async (request, reply) => {
  const paciente = getPacienteConNotas(Number(request.params.id));
  if (!paciente) return reply.code(404).send({ error: 'Paciente no encontrado' });
  return paciente;
});

// Ingresar (admitir) un paciente nuevo en una cama. Si la cama no existe, se crea.
fastify.post('/api/pacientes', async (request, reply) => {
  const { cama, nombre, rut, edad, fecha_ingreso, medico_tratante, enfermero_cargo, tens_cargo } =
    request.body || {};

  if (!cama || !nombre || !fecha_ingreso) {
    return reply.code(400).send({ error: 'cama, nombre y fecha_ingreso son obligatorios' });
  }

  let camaRow = db.prepare('SELECT * FROM camas WHERE nombre = ?').get(cama);
  if (!camaRow) {
    const resultCama = db.prepare('INSERT INTO camas (nombre) VALUES (?)').run(cama);
    camaRow = { id: resultCama.lastInsertRowid, nombre: cama, paciente_id: null };
  }
  if (camaRow.paciente_id) {
    return reply.code(409).send({ error: `La cama ${cama} ya esta ocupada.` });
  }

  const result = db
    .prepare(
      `INSERT INTO pacientes (cama, nombre, rut, edad, fecha_ingreso, medico_tratante, enfermero_cargo, tens_cargo, estado)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'activo')`
    )
    .run(cama, nombre, rut || '', edad || null, fecha_ingreso, medico_tratante || '', enfermero_cargo || '', tens_cargo || '');

  db.prepare('UPDATE camas SET paciente_id = ? WHERE id = ?').run(result.lastInsertRowid, camaRow.id);

  const camaActualizada = emitirCamaActualizada(camaRow.id);
  return reply.code(201).send(camaActualizada);
});

// Editar los datos del paciente activo de una cama (puede incluir mover de cama).
fastify.put('/api/pacientes/:id', async (request, reply) => {
  const id = Number(request.params.id);
  const existente = db.prepare('SELECT * FROM pacientes WHERE id = ?').get(id);
  if (!existente) return reply.code(404).send({ error: 'Paciente no encontrado' });

  const datos = { ...existente, ...request.body };
  const camaActual = getCamaPorPacienteId(id);

  if (datos.cama !== existente.cama) {
    let nuevaCama = db.prepare('SELECT * FROM camas WHERE nombre = ?').get(datos.cama);
    if (!nuevaCama) {
      const resultCama = db.prepare('INSERT INTO camas (nombre) VALUES (?)').run(datos.cama);
      nuevaCama = { id: resultCama.lastInsertRowid, nombre: datos.cama, paciente_id: null };
    }
    if (nuevaCama.paciente_id && nuevaCama.paciente_id !== id) {
      return reply.code(409).send({ error: `La cama ${datos.cama} ya esta ocupada.` });
    }
    if (camaActual) db.prepare('UPDATE camas SET paciente_id = NULL WHERE id = ?').run(camaActual.id);
    db.prepare('UPDATE camas SET paciente_id = ? WHERE id = ?').run(id, nuevaCama.id);
  }

  db.prepare(
    `UPDATE pacientes SET cama = ?, nombre = ?, rut = ?, edad = ?, fecha_ingreso = ?, medico_tratante = ?, enfermero_cargo = ?, tens_cargo = ?
     WHERE id = ?`
  ).run(
    datos.cama,
    datos.nombre,
    datos.rut || '',
    datos.edad || null,
    datos.fecha_ingreso,
    datos.medico_tratante || '',
    datos.enfermero_cargo || '',
    datos.tens_cargo || '',
    id
  );

  const camaFinal = getCamaPorPacienteId(id);
  const camaActualizada = emitirCamaActualizada(camaFinal.id);
  if (camaActual && camaActual.id !== camaFinal.id) emitirCamaActualizada(camaActual.id);
  return camaActualizada;
});

// Cambiar de cama: traslada al paciente activo (con sus notas) a otra cama existente y libre.
fastify.post('/api/pacientes/:id/cambiar-cama', async (request, reply) => {
  const id = Number(request.params.id);
  const paciente = db.prepare('SELECT * FROM pacientes WHERE id = ?').get(id);
  if (!paciente || paciente.estado !== 'activo') return reply.code(404).send({ error: 'Paciente no encontrado' });

  const camaDestinoId = Number(request.body?.cama_id);
  const camaDestino = db.prepare('SELECT * FROM camas WHERE id = ?').get(camaDestinoId);
  if (!camaDestino) return reply.code(404).send({ error: 'Cama de destino no encontrada' });

  const camaOrigen = getCamaPorPacienteId(id);
  if (camaOrigen && camaOrigen.id === camaDestino.id) return getCamaPorId(camaDestino.id);
  if (camaDestino.paciente_id) {
    return reply.code(409).send({ error: `La cama ${camaDestino.nombre} ya esta ocupada.` });
  }

  db.transaction(() => {
    if (camaOrigen) db.prepare('UPDATE camas SET paciente_id = NULL WHERE id = ?').run(camaOrigen.id);
    db.prepare('UPDATE camas SET paciente_id = ? WHERE id = ?').run(id, camaDestino.id);
    db.prepare('UPDATE pacientes SET cama = ? WHERE id = ?').run(camaDestino.nombre, id);
  })();

  if (camaOrigen) emitirCamaActualizada(camaOrigen.id);
  return emitirCamaActualizada(camaDestino.id);
});

// Dar de alta: el paciente pasa al historial y la cama queda disponible y lista para otro ingreso.
fastify.post('/api/pacientes/:id/alta', async (request, reply) => {
  const id = Number(request.params.id);
  const existente = db.prepare('SELECT * FROM pacientes WHERE id = ?').get(id);
  if (!existente) return reply.code(404).send({ error: 'Paciente no encontrado' });

  const cama = getCamaPorPacienteId(id);

  db.prepare(
    `UPDATE pacientes SET estado = 'alta', fecha_alta = datetime('now', 'localtime') WHERE id = ?`
  ).run(id);

  if (cama) db.prepare('UPDATE camas SET paciente_id = NULL WHERE id = ?').run(cama.id);

  const camaActualizada = cama ? emitirCamaActualizada(cama.id) : null;
  return { id, estado: 'alta', cama: camaActualizada };
});

fastify.post('/api/pacientes/:id/notas', async (request, reply) => {
  const pacienteId = Number(request.params.id);
  const { texto, categoria_id } = request.body || {};

  if (!texto) return reply.code(400).send({ error: 'texto es obligatorio' });

  const paciente = db.prepare('SELECT id FROM pacientes WHERE id = ?').get(pacienteId);
  if (!paciente) return reply.code(404).send({ error: 'Paciente no encontrado' });

  let categoria = categoria_id ? db.prepare('SELECT * FROM categorias_nota WHERE id = ?').get(categoria_id) : null;
  if (!categoria) categoria = getCategorias()[0] || null;

  const result = db
    .prepare('INSERT INTO notas (paciente_id, categoria_id, texto, color) VALUES (?, ?, ?, ?)')
    .run(pacienteId, categoria ? categoria.id : null, texto, categoria ? categoria.color : 'azul');

  const nota = getNotasDePaciente(pacienteId).find((n) => n.id === result.lastInsertRowid);
  const cama = getCamaPorPacienteId(pacienteId);
  if (cama) emitirCamaActualizada(cama.id);
  return reply.code(201).send(nota);
});

fastify.put('/api/notas/:id', async (request, reply) => {
  const id = Number(request.params.id);
  const existente = db.prepare('SELECT * FROM notas WHERE id = ?').get(id);
  if (!existente) return reply.code(404).send({ error: 'Nota no encontrada' });

  const texto = request.body.texto ?? existente.texto;
  const categoriaId = request.body.categoria_id ?? existente.categoria_id;
  const categoria = categoriaId ? db.prepare('SELECT * FROM categorias_nota WHERE id = ?').get(categoriaId) : null;
  const realizado = request.body.realizado ?? existente.realizado;
  const comentario = request.body.comentario ?? existente.comentario;

  db.prepare('UPDATE notas SET texto = ?, categoria_id = ?, color = ?, realizado = ?, comentario = ? WHERE id = ?').run(
    texto,
    categoria ? categoria.id : null,
    categoria ? categoria.color : existente.color,
    realizado ? 1 : 0,
    comentario,
    id
  );
  const nota = getNotasDePaciente(existente.paciente_id).find((n) => n.id === id);
  const cama = getCamaPorPacienteId(existente.paciente_id);
  if (cama) emitirCamaActualizada(cama.id);
  return nota;
});

// Archivar: la nota deja de mostrarse en la tarjeta pero queda guardada en el
// historial archivado de la cama (con su comentario) para revisarla despues.
fastify.post('/api/notas/:id/archivar', async (request, reply) => {
  const id = Number(request.params.id);
  const existente = db.prepare('SELECT * FROM notas WHERE id = ?').get(id);
  if (!existente) return reply.code(404).send({ error: 'Nota no encontrada' });

  db.prepare(
    `UPDATE notas SET archivada = 1, fecha_archivado = datetime('now', 'localtime') WHERE id = ?`
  ).run(id);

  const nota = getNotasDePaciente(existente.paciente_id).find((n) => n.id === id);
  const cama = getCamaPorPacienteId(existente.paciente_id);
  if (cama) emitirCamaActualizada(cama.id);
  return nota;
});

fastify.delete('/api/notas/:id', async (request, reply) => {
  const id = Number(request.params.id);
  const existente = db.prepare('SELECT * FROM notas WHERE id = ?').get(id);
  if (!existente) return reply.code(404).send({ error: 'Nota no encontrada' });

  db.prepare('DELETE FROM notas WHERE id = ?').run(id);
  const cama = getCamaPorPacienteId(existente.paciente_id);
  if (cama) emitirCamaActualizada(cama.id);
  return { id };
});

// ---------- Red local ----------

function obtenerIpLocal() {
  const interfaces = os.networkInterfaces();
  let direccionLinkLocal = null;

  for (const nombre of Object.keys(interfaces)) {
    for (const red of interfaces[nombre]) {
      if (red.family !== 'IPv4' || red.internal) continue;
      // 169.254.x.x (APIPA) suele venir de adaptadores virtuales sin red real; se usa solo como ultimo recurso.
      if (red.address.startsWith('169.254.')) {
        direccionLinkLocal = direccionLinkLocal || red.address;
        continue;
      }
      return red.address;
    }
  }
  return direccionLinkLocal || '127.0.0.1';
}

// ---------- Arranque ----------

async function start() {
  await fastify.ready();
  // serveClient: false porque el cliente se sirve como archivo estatico propio
  // (public/socket.io.min.js) - el servicio interno de socket.io falla al
  // empaquetar la app con pkg.
  fastify.io = new Server(fastify.server, { cors: { origin: '*' }, serveClient: false });

  fastify.io.on('connection', (socket) => {
    socket.on('disconnect', () => {});
  });

  await fastify.listen({ port: PORT, host: HOST });

  const ipLocal = obtenerIpLocal();
  console.log('========================================');
  console.log(' E-turno - Sistema de entrega de turno de enfermeria');
  console.log('========================================');
  console.log(` Local:    http://localhost:${PORT}`);
  console.log(` Red local: http://${ipLocal}:${PORT}`);
  console.log(' Comparte la direccion de "Red local" con otras computadoras de la misma red.');
  console.log(' Icono en la bandeja del sistema: clic derecho para abrir o cerrar el servidor.');
  console.log('========================================');

  iniciarBackupsAutomaticos(db);

  let cerrando = false;
  async function cerrarServidor() {
    if (cerrando) return;
    cerrando = true;
    try {
      await hacerBackup(db);
    } catch (error) {
      console.error('No se pudo crear el respaldo de cierre:', error.message);
    }
    await fastify.close();
    process.exit(0);
  }

  iniciarBandeja({
    url: `http://localhost:${PORT}`,
    alCerrar: async () => {
      console.log('Cerrando servidor desde la bandeja del sistema...');
      await cerrarServidor();
    },
  });

  // Respaldo de ultimo momento si el proceso recibe una señal de cierre (Ctrl+C,
  // taskkill sin /F, cierre de sesion o apagado de Windows) en vez de usar el
  // icono de la bandeja. En Windows, cerrar la consola o apagar el equipo llega
  // a Node como SIGHUP.
  process.on('SIGINT', cerrarServidor);
  process.on('SIGTERM', cerrarServidor);
  process.on('SIGHUP', cerrarServidor);
}

start().catch((err) => {
  console.error('Error al iniciar el servidor:', err);
  process.exit(1);
});
