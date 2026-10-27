(() => {
  const socket = io();

  const camasPorId = new Map();
  const seleccionados = new Set();
  let filtroMedico = '';
  let filtroEnfermero = '';
  let filtroTens = '';
  let textoBusqueda = '';

  const COLOR_CLASES = {
    rojo: 'bg-red-50 border-red-300 text-red-800',
    amarillo: 'bg-amber-50 border-amber-300 text-amber-800',
    verde: 'bg-emerald-50 border-emerald-300 text-emerald-800',
    azul: 'bg-blue-50 border-blue-300 text-blue-800',
  };

  const gridEl = document.getElementById('grid-pacientes');
  const mensajeVacioEl = document.getElementById('mensaje-vacio');
  const tplTarjeta = document.getElementById('tpl-tarjeta-paciente');
  const tplNota = document.getElementById('tpl-nota');
  const tplCamaVacia = document.getElementById('tpl-cama-vacia');
  const selectMedico = document.getElementById('filtro-medico');
  const selectEnfermero = document.getElementById('filtro-enfermero');
  const selectTens = document.getElementById('filtro-tens');
  const buscadorEl = document.getElementById('buscador');
  const contadorSeleccionEl = document.getElementById('contador-seleccion');
  const estadoConexionEl = document.getElementById('conexion-estado');

  const modalEl = document.getElementById('modal-paciente');
  const formPacienteEl = document.getElementById('form-paciente');
  const modalTituloEl = document.getElementById('modal-titulo');
  const inputCamaEl = document.getElementById('f-cama');
  const datalistCamasEl = document.getElementById('datalist-camas-disponibles');

  const overlayLicenciaEl = document.getElementById('overlay-licencia');
  const formRenovarLicenciaEl = document.getElementById('form-renovar-licencia');
  const inputClaveRenovacionEl = document.getElementById('f-clave-renovacion');
  const errorRenovacionEl = document.getElementById('error-renovacion');

  const modalHistorialEl = document.getElementById('modal-historial');
  const listaHistorialEl = document.getElementById('lista-historial');
  const historialVacioEl = document.getElementById('historial-vacio');
  const buscadorHistorialEl = document.getElementById('buscador-historial');
  const tplItemHistorial = document.getElementById('tpl-item-historial');

  const modalArchivoNotasEl = document.getElementById('modal-archivo-notas');
  const listaArchivoNotasEl = document.getElementById('lista-archivo-notas');
  const archivoNotasVacioEl = document.getElementById('archivo-notas-vacio');
  const archivoNotasTituloEl = document.getElementById('archivo-notas-titulo');

  const modalConfiguracionEl = document.getElementById('modal-configuracion');
  const listaCategoriasEl = document.getElementById('lista-categorias');
  const tplFilaCategoria = document.getElementById('tpl-fila-categoria');

  const configLicenciaEstadoEl = document.getElementById('config-licencia-estado');
  const formRenovarLicenciaConfigEl = document.getElementById('form-renovar-licencia-config');
  const inputClaveRenovacionConfigEl = document.getElementById('f-clave-renovacion-config');
  const configErrorRenovacionEl = document.getElementById('config-error-renovacion');
  const configExitoRenovacionEl = document.getElementById('config-exito-renovacion');

  const listaCamasConfigEl = document.getElementById('lista-camas-config');
  const tplFilaCamaConfig = document.getElementById('tpl-fila-cama-config');
  const formAgregarCamaEl = document.getElementById('form-agregar-cama');
  const inputNombreCamaEl = document.getElementById('f-nombre-cama');
  const inputCantidadCamaEl = document.getElementById('f-cantidad-cama');
  const configErrorCamaEl = document.getElementById('config-error-cama');

  let categoriasCache = [];

  // ---------- Utilidades ----------

  function diasEntre(fechaInicioISO, fechaFinISO) {
    const [y1, m1, d1] = fechaInicioISO.split('-').map(Number);
    const [y2, m2, d2] = fechaFinISO.split('-').map(Number);
    const inicio = new Date(y1, m1 - 1, d1);
    const fin = new Date(y2, m2 - 1, d2);
    return Math.max(Math.floor((fin - inicio) / 86400000), 0);
  }

  function hoyISO() {
    const hoy = new Date();
    return `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`;
  }

  function diasHospitalizado(fechaIngresoISO) {
    return diasEntre(fechaIngresoISO, hoyISO());
  }

  function formatearFecha(fechaIngresoISO) {
    const [y, m, d] = fechaIngresoISO.split('-');
    return `${d}-${m}-${y}`;
  }

  function formatearFechaHora(fechaSqlite) {
    if (!fechaSqlite) return '';
    return fechaSqlite.replace('T', ' ').slice(0, 16);
  }

  function escapeHTML(texto) {
    const div = document.createElement('div');
    div.textContent = texto ?? '';
    return div.innerHTML;
  }

  // Convencion: si el texto guardado tiene un titulo, va en la primera linea,
  // separado del cuerpo por un salto de linea.
  function partirNota(texto) {
    const idx = (texto || '').indexOf('\n');
    if (idx === -1) return { titulo: '', cuerpo: texto || '' };
    return { titulo: texto.slice(0, idx), cuerpo: texto.slice(idx + 1) };
  }

  function combinarNota(titulo, cuerpo) {
    const t = titulo.trim();
    return t ? `${t}\n${cuerpo}` : cuerpo;
  }

  const CLAVE_POSICION_FLOTANTE = 'eturnos:pip:posicion';

  async function abrirVentanaFlotante(tituloHTML, cuerpoHTML) {
    if (!('documentPictureInPicture' in window)) {
      alert('Tu navegador no soporta ventanas flotantes (usa Chrome o Edge recientes).');
      return;
    }

    let posicionGuardada = null;
    try {
      posicionGuardada = JSON.parse(localStorage.getItem(CLAVE_POSICION_FLOTANTE) || 'null');
    } catch (e) {
      posicionGuardada = null;
    }

    const ancho = posicionGuardada?.width || 300;
    const alto = posicionGuardada?.height || 200;

    const pipWindow = await window.documentPictureInPicture.requestWindow({ width: ancho, height: alto });

    const link = pipWindow.document.createElement('link');
    link.rel = 'stylesheet';
    link.href = window.location.origin + '/styles.css';
    pipWindow.document.head.appendChild(link);

    pipWindow.document.title = 'E-turno';
    pipWindow.document.body.className = 'p-3 bg-white text-slate-800 text-sm overflow-auto h-screen';
    pipWindow.document.body.innerHTML = `
      <h3 class="font-bold text-sky-700 mb-2 text-base">${tituloHTML}</h3>
      <div class="space-y-1">${cuerpoHTML}</div>
    `;

    if (posicionGuardada && posicionGuardada.x != null) {
      try {
        pipWindow.moveTo(posicionGuardada.x, posicionGuardada.y);
      } catch (e) {
        /* algunos navegadores restringen el reposicionamiento */
      }
    }

    const guardarPosicion = () => {
      try {
        localStorage.setItem(
          CLAVE_POSICION_FLOTANTE,
          JSON.stringify({
            width: pipWindow.innerWidth,
            height: pipWindow.innerHeight,
            x: pipWindow.screenX,
            y: pipWindow.screenY,
          })
        );
      } catch (e) {
        /* almacenamiento no disponible */
      }
    };

    pipWindow.addEventListener('resize', guardarPosicion);
    pipWindow.addEventListener('pagehide', guardarPosicion);
  }

  async function peticion(url, opciones = {}) {
    // Solo se declara Content-Type: application/json cuando realmente hay body:
    // Fastify responde 400 (FST_ERR_CTP_EMPTY_JSON_BODY) si el header va sin cuerpo.
    const headers = opciones.body ? { 'Content-Type': 'application/json' } : {};
    const respuesta = await fetch(url, { ...opciones, headers });
    if (!respuesta.ok) {
      const cuerpo = await respuesta.json().catch(() => ({}));
      if (cuerpo.vencida) mostrarOverlayLicencia();
      const error = new Error(cuerpo.error || 'Error de solicitud');
      error.vencida = Boolean(cuerpo.vencida);
      throw error;
    }
    if (respuesta.status === 204) return null;
    return respuesta.json();
  }

  // ---------- Licencia ----------

  function mostrarOverlayLicencia() {
    overlayLicenciaEl.classList.remove('hidden');
  }

  function ocultarOverlayLicencia() {
    overlayLicenciaEl.classList.add('hidden');
  }

  // Sin indicador visual de dias restantes en la barra: el overlay de bloqueo
  // (mostrarOverlayLicencia) ya avisa cuando la clave vencio. El estado completo
  // se puede consultar en Configuracion (actualizarEstadoLicenciaConfig).
  function actualizarBadgeLicencia() {}

  function actualizarEstadoLicenciaConfig(estado) {
    if (!estado) return;
    if (estado.vencida) {
      configLicenciaEstadoEl.textContent = 'Vencida';
      configLicenciaEstadoEl.className = 'font-semibold text-red-600';
      return;
    }
    configLicenciaEstadoEl.textContent = `Vigente — ${estado.dias_restantes} días restantes (vence ${formatearFecha(estado.fecha_expiracion.slice(0, 10))})`;
    configLicenciaEstadoEl.className =
      estado.dias_restantes <= 15 ? 'font-semibold text-amber-600' : 'font-semibold text-emerald-700';
  }

  async function verificarLicencia() {
    try {
      const estado = await fetch('/api/licencia').then((r) => r.json());
      actualizarBadgeLicencia(estado);
      actualizarEstadoLicenciaConfig(estado);
      if (estado.vencida) mostrarOverlayLicencia();
      else ocultarOverlayLicencia();
      return estado;
    } catch (error) {
      return null;
    }
  }

  async function peticionDirecta(url, opciones = {}) {
    const headers = opciones.body ? { 'Content-Type': 'application/json' } : {};
    const respuesta = await fetch(url, { ...opciones, headers });
    const cuerpo = await respuesta.json().catch(() => ({}));
    if (!respuesta.ok) throw new Error(cuerpo.error || 'Error de solicitud');
    return cuerpo;
  }

  async function renovarClave(clave) {
    const estado = await peticionDirecta('/api/licencia/renovar', {
      method: 'POST',
      body: JSON.stringify({ clave }),
    });
    actualizarBadgeLicencia(estado);
    actualizarEstadoLicenciaConfig(estado);
    ocultarOverlayLicencia();
    await cargarCategorias();
    await cargarCamas();
    return estado;
  }

  formRenovarLicenciaEl.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    errorRenovacionEl.classList.add('hidden');
    try {
      await renovarClave(inputClaveRenovacionEl.value.trim());
      inputClaveRenovacionEl.value = '';
    } catch (error) {
      errorRenovacionEl.textContent = error.message;
      errorRenovacionEl.classList.remove('hidden');
    }
  });

  formRenovarLicenciaConfigEl.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    configErrorRenovacionEl.classList.add('hidden');
    configExitoRenovacionEl.classList.add('hidden');
    try {
      const estado = await renovarClave(inputClaveRenovacionConfigEl.value.trim());
      inputClaveRenovacionConfigEl.value = '';
      configExitoRenovacionEl.textContent = `Clave activada: ${estado.dias_restantes} días restantes.`;
      configExitoRenovacionEl.classList.remove('hidden');
    } catch (error) {
      configErrorRenovacionEl.textContent = error.message;
      configErrorRenovacionEl.classList.remove('hidden');
    }
  });

  socket.on('licencia:renovada', (estado) => {
    actualizarBadgeLicencia(estado);
    actualizarEstadoLicenciaConfig(estado);
    ocultarOverlayLicencia();
  });

  setInterval(verificarLicencia, 5 * 60 * 1000);

  // ---------- Render tablero de camas ----------

  function actualizarOpcionesFiltro() {
    const medicos = new Set();
    const enfermeros = new Set();
    const tensList = new Set();
    for (const cama of camasPorId.values()) {
      if (!cama.paciente) continue;
      if (cama.paciente.medico_tratante) medicos.add(cama.paciente.medico_tratante);
      if (cama.paciente.enfermero_cargo) enfermeros.add(cama.paciente.enfermero_cargo);
      if (cama.paciente.tens_cargo) tensList.add(cama.paciente.tens_cargo);
    }

    const llenarSelect = (select, valores, valorActual, etiquetaTodos) => {
      const previo = select.value;
      select.innerHTML = '';
      const opcionTodos = document.createElement('option');
      opcionTodos.value = '';
      opcionTodos.textContent = etiquetaTodos;
      select.appendChild(opcionTodos);
      for (const v of [...valores].sort()) {
        const opt = document.createElement('option');
        opt.value = v;
        opt.textContent = v;
        select.appendChild(opt);
      }
      select.value = valorActual || previo || '';
    };

    llenarSelect(selectMedico, medicos, filtroMedico, 'Médico: todos');
    llenarSelect(selectEnfermero, enfermeros, filtroEnfermero, 'Enfermero/a: todos');
    llenarSelect(selectTens, tensList, filtroTens, 'TENS: todos');
  }

  function camasFiltradas() {
    const busqueda = textoBusqueda.trim().toLowerCase();
    const hayFiltroActivo = Boolean(filtroMedico || filtroEnfermero || filtroTens || busqueda);

    return [...camasPorId.values()]
      .filter((cama) => {
        if (!cama.paciente) return !hayFiltroActivo;
        const p = cama.paciente;
        if (filtroMedico && p.medico_tratante !== filtroMedico) return false;
        if (filtroEnfermero && p.enfermero_cargo !== filtroEnfermero) return false;
        if (filtroTens && p.tens_cargo !== filtroTens) return false;
        if (busqueda && !p.nombre.toLowerCase().includes(busqueda) && !cama.nombre.toLowerCase().includes(busqueda)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { numeric: true }));
  }

  function crearNotaDOM(nota, paciente) {
    const frag = tplNota.content.cloneNode(true);
    const el = frag.querySelector('.post-it');
    const claseColor = COLOR_CLASES[nota.color] || COLOR_CLASES.azul;
    el.className = `post-it rounded-lg p-2 shadow border text-sm relative group ${claseColor}`;
    el.dataset.notaId = nota.id;

    const textoEl = el.querySelector('.texto-nota');
    const fechaEl = el.querySelector('.fecha-nota');
    const tituloEl = el.querySelector('.titulo-nota');
    const { titulo, cuerpo } = partirNota(nota.texto);
    textoEl.textContent = cuerpo;
    fechaEl.textContent = formatearFechaHora(nota.fecha_creacion);
    if (titulo) {
      tituloEl.textContent = titulo;
      tituloEl.classList.remove('hidden');
    }

    el.querySelector('.btn-eliminar-nota').addEventListener('click', async () => {
      if (!confirm('¿Eliminar esta nota?')) return;
      try {
        await peticion(`/api/notas/${nota.id}`, { method: 'DELETE' });
      } catch (error) {
        alert(error.message);
      }
    });

    el.querySelector('.btn-editar-nota').addEventListener('click', () => {
      iniciarEdicionNota(el, nota);
    });

    // Realizado + comentario: una nota marcada como realizada muestra un bloque
    // mas pequeño con un comentario opcional y el boton para enviarla al archivo.
    const bloqueComentario = el.querySelector('.bloque-comentario');
    const textoComentarioEl = el.querySelector('.texto-comentario');
    const btnRealizado = el.querySelector('.btn-realizado-nota');

    bloqueComentario.classList.toggle('hidden', !nota.realizado);
    btnRealizado.textContent = nota.realizado ? '✅' : '⬜';
    btnRealizado.title = nota.realizado ? 'Marcar como pendiente' : 'Marcar como realizado';
    if (nota.comentario) {
      textoComentarioEl.textContent = nota.comentario;
      textoComentarioEl.classList.remove('hidden');
    }

    btnRealizado.addEventListener('click', async () => {
      try {
        await peticion(`/api/notas/${nota.id}`, {
          method: 'PUT',
          body: JSON.stringify({ realizado: !nota.realizado }),
        });
      } catch (error) {
        alert(error.message);
      }
    });

    el.querySelector('.btn-editar-comentario').addEventListener('click', () => {
      bloqueComentario.innerHTML = '';

      const textarea = document.createElement('textarea');
      textarea.className = 'w-full text-xs border border-slate-400 rounded px-1.5 py-1 bg-white resize-none';
      textarea.rows = 2;
      textarea.placeholder = 'Comentario (opcional)';
      textarea.value = nota.comentario || '';

      const botones = document.createElement('div');
      botones.className = 'flex justify-end gap-2 mt-1';
      const btnCancelar = document.createElement('button');
      btnCancelar.type = 'button';
      btnCancelar.textContent = 'Cancelar';
      btnCancelar.className = 'text-[11px] text-slate-500 px-1';
      btnCancelar.addEventListener('click', () => renderAll());

      const btnGuardar = document.createElement('button');
      btnGuardar.type = 'button';
      btnGuardar.textContent = 'Guardar';
      btnGuardar.className = 'text-[11px] bg-blue-700 text-white font-semibold px-2 py-0.5 rounded';
      btnGuardar.addEventListener('click', async () => {
        try {
          await peticion(`/api/notas/${nota.id}`, {
            method: 'PUT',
            body: JSON.stringify({ comentario: textarea.value.trim() }),
          });
        } catch (error) {
          alert(error.message);
        }
      });

      botones.append(btnCancelar, btnGuardar);
      bloqueComentario.append(textarea, botones);
      textarea.focus();
    });

    el.querySelector('.btn-archivar-nota').addEventListener('click', async () => {
      if (!confirm('¿Enviar esta nota al archivo? Dejara de mostrarse en la tarjeta, pero queda guardada en el historial archivado de la cama.')) return;
      try {
        await peticion(`/api/notas/${nota.id}/archivar`, { method: 'POST' });
      } catch (error) {
        alert(error.message);
      }
    });

    el.querySelector('.btn-flotar-nota').addEventListener('click', () => {
      const claseBadge = claseColor.split(' ').slice(0, 2).join(' ');
      abrirVentanaFlotante(
        `Cama ${escapeHTML(paciente.cama)} · ${escapeHTML(paciente.nombre)}`,
        `
          <p class="text-slate-500">RUT: <b>${escapeHTML(paciente.rut || '—')}</b></p>
          <span class="inline-block text-xs px-2 py-0.5 rounded-full border ${claseBadge}">${escapeHTML(nota.categoria_nombre || 'Sin sección')}</span>
          ${titulo ? `<p class="font-bold mt-2">${escapeHTML(titulo)}</p>` : ''}
          <p class="whitespace-pre-wrap break-words mt-1">${escapeHTML(cuerpo)}</p>
          <p class="text-[11px] text-slate-400 mt-2">${escapeHTML(fechaEl.textContent)}</p>
        `
      );
    });

    return el;
  }

  function iniciarEdicionNota(elNota, nota) {
    elNota.innerHTML = '';
    const { titulo, cuerpo } = partirNota(nota.texto);

    const inputTitulo = document.createElement('input');
    inputTitulo.type = 'text';
    inputTitulo.className = 'w-full text-sm font-semibold border border-slate-400 rounded-lg px-2 py-1.5 bg-white';
    inputTitulo.placeholder = 'Título (opcional)';
    inputTitulo.value = titulo;

    const textarea = document.createElement('textarea');
    textarea.className = 'w-full text-sm border border-slate-400 rounded-lg p-2 bg-white resize-none mt-1';
    textarea.rows = 3;
    textarea.value = cuerpo;

    const selectCategoria = document.createElement('select');
    selectCategoria.className = 'w-full border border-slate-300 rounded-lg px-2 py-1.5 text-xs mt-2';
    for (const cat of categoriasCache) {
      const opt = document.createElement('option');
      opt.value = cat.id;
      opt.textContent = cat.nombre;
      if (cat.id === nota.categoria_id) opt.selected = true;
      selectCategoria.appendChild(opt);
    }

    const botones = document.createElement('div');
    botones.className = 'flex justify-end gap-2 mt-2';
    const btnCancelar = document.createElement('button');
    btnCancelar.type = 'button';
    btnCancelar.textContent = 'Cancelar';
    btnCancelar.className = 'text-xs text-slate-500 px-2 py-1';
    btnCancelar.addEventListener('click', () => renderAll());

    const btnGuardar = document.createElement('button');
    btnGuardar.type = 'button';
    btnGuardar.textContent = 'Guardar';
    btnGuardar.className = 'text-xs bg-blue-700 text-white font-semibold px-3 py-1 rounded-lg';
    btnGuardar.addEventListener('click', async () => {
      try {
        await peticion(`/api/notas/${nota.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            texto: combinarNota(inputTitulo.value, textarea.value.trim()),
            categoria_id: Number(selectCategoria.value) || null,
          }),
        });
      } catch (error) {
        alert(error.message);
      }
    });

    botones.append(btnCancelar, btnGuardar);
    elNota.append(inputTitulo, textarea, selectCategoria, botones);
    textarea.focus();
  }

  function valoresDistintos(campo) {
    const valores = new Set();
    for (const cama of camasPorId.values()) {
      if (cama.paciente && cama.paciente[campo]) valores.add(cama.paciente[campo]);
    }
    return [...valores].sort((a, b) => a.localeCompare(b, 'es'));
  }

  function habilitarEdicionInline(spanEl, paciente, campo) {
    spanEl.addEventListener('dblclick', () => {
      const valorActual = paciente[campo] || '';
      const datalistId = `dl-${campo}-${paciente.id}`;

      const datalist = document.createElement('datalist');
      datalist.id = datalistId;
      for (const v of valoresDistintos(campo)) {
        if (v === valorActual) continue;
        const opt = document.createElement('option');
        opt.value = v;
        datalist.appendChild(opt);
      }

      const input = document.createElement('input');
      input.type = 'text';
      input.value = valorActual;
      input.setAttribute('list', datalistId);
      input.className = 'w-full text-center text-xs font-semibold border border-blue-300 rounded px-1 py-0.5 bg-white';

      let guardado = false;
      const guardar = async () => {
        if (guardado) return;
        guardado = true;
        const nuevoValor = input.value.trim();
        if (nuevoValor === valorActual) {
          renderAll();
          return;
        }
        try {
          await peticion(`/api/pacientes/${paciente.id}`, {
            method: 'PUT',
            body: JSON.stringify({ [campo]: nuevoValor }),
          });
        } catch (error) {
          alert(error.message);
          renderAll();
        }
      };

      input.addEventListener('blur', guardar);
      input.addEventListener('keydown', (evento) => {
        if (evento.key === 'Enter') input.blur();
        if (evento.key === 'Escape') {
          guardado = true;
          renderAll();
        }
      });

      spanEl.replaceWith(input, datalist);
      input.focus();
      input.select();
    });
  }

  function crearTarjetaDOM(paciente) {
    const frag = tplTarjeta.content.cloneNode(true);
    const el = frag.querySelector('.tarjeta-paciente');
    el.dataset.id = paciente.id;

    el.querySelector('.dato-cama').textContent = paciente.cama;
    el.querySelector('.dato-nombre').textContent = paciente.nombre;
    el.querySelector('.dato-rut').textContent = paciente.rut || '—';
    el.querySelector('.dato-edad').textContent = paciente.edad ?? '—';
    el.querySelector('.dato-ingreso').textContent = formatearFecha(paciente.fecha_ingreso);
    el.querySelector('.dato-dias').textContent = diasHospitalizado(paciente.fecha_ingreso);
    el.querySelector('.dato-medico').textContent = paciente.medico_tratante || '—';
    el.querySelector('.dato-enfermero').textContent = paciente.enfermero_cargo || '—';
    el.querySelector('.dato-tens').textContent = paciente.tens_cargo || '—';

    habilitarEdicionInline(el.querySelector('.dato-medico'), paciente, 'medico_tratante');
    habilitarEdicionInline(el.querySelector('.dato-enfermero'), paciente, 'enfermero_cargo');
    habilitarEdicionInline(el.querySelector('.dato-tens'), paciente, 'tens_cargo');

    const chk = el.querySelector('.chk-seleccionar');
    chk.checked = seleccionados.has(paciente.id);
    chk.addEventListener('change', () => {
      if (chk.checked) seleccionados.add(paciente.id);
      else seleccionados.delete(paciente.id);
      actualizarContadorSeleccion();
    });

    el.querySelector('.btn-editar').addEventListener('click', () => abrirModalEditar(paciente));

    el.querySelector('.btn-flotar-tarjeta').addEventListener('click', () => {
      abrirVentanaFlotante(
        `Cama ${escapeHTML(paciente.cama)} · ${escapeHTML(paciente.nombre)}`,
        `
          <p>RUT: <b>${escapeHTML(paciente.rut || '—')}</b></p>
          <p>Edad: <b>${escapeHTML(String(paciente.edad ?? '—'))}</b></p>
          <p>Ingreso: <b>${escapeHTML(formatearFecha(paciente.fecha_ingreso))}</b> (${diasHospitalizado(paciente.fecha_ingreso)} dias)</p>
          <p class="mt-2">Medico: <b>${escapeHTML(paciente.medico_tratante || '—')}</b></p>
          <p>Enfermero/a: <b>${escapeHTML(paciente.enfermero_cargo || '—')}</b></p>
          <p>TENS: <b>${escapeHTML(paciente.tens_cargo || '—')}</b></p>
        `
      );
    });

    const archivadasCount = (paciente.notas || []).filter((n) => n.archivada).length;
    const btnArchivo = el.querySelector('.btn-archivo-tarjeta');
    btnArchivo.textContent = archivadasCount > 0 ? `📂 ${archivadasCount}` : '📂';
    btnArchivo.addEventListener('click', () => abrirArchivoNotas(paciente));

    el.querySelector('.btn-alta').addEventListener('click', async () => {
      if (!confirm(`¿Dar de alta a ${paciente.nombre} (cama ${paciente.cama})? La cama quedara disponible y el paciente pasara al historial.`)) return;
      if (!confirm(`Confirma nuevamente: ¿dar de alta a ${paciente.nombre}? Esta accion no se puede deshacer desde la app.`)) return;
      try {
        await peticion(`/api/pacientes/${paciente.id}/alta`, { method: 'POST' });
      } catch (error) {
        alert(error.message);
      }
    });

    const listaNotas = el.querySelector('.lista-notas');
    const notas = paciente.notas || [];

    for (const categoria of categoriasCache) {
      const notasCategoria = notas
        .filter((n) => n.categoria_id === categoria.id && !n.archivada)
        .sort((a, b) => b.id - a.id);

      const seccion = document.createElement('div');
      seccion.className = 'seccion-notas';
      const titulo = document.createElement('h4');
      titulo.className = 'text-[11px] font-bold uppercase tracking-wide text-slate-400 mb-1';
      titulo.textContent = categoria.nombre;
      seccion.appendChild(titulo);

      if (notasCategoria.length === 0) {
        const vacio = document.createElement('p');
        vacio.className = 'text-xs text-slate-300 italic pb-2';
        vacio.textContent = 'Sin notas en esta sección.';
        seccion.appendChild(vacio);
      } else {
        const contenedor = document.createElement('div');
        contenedor.className = 'space-y-2 pb-2';
        for (const nota of notasCategoria) contenedor.appendChild(crearNotaDOM(nota, paciente));
        seccion.appendChild(contenedor);
      }
      listaNotas.appendChild(seccion);
    }

    const idsCategorias = new Set(categoriasCache.map((c) => c.id));
    const notasSinCategoria = notas
      .filter((n) => !idsCategorias.has(n.categoria_id) && !n.archivada)
      .sort((a, b) => b.id - a.id);
    if (notasSinCategoria.length > 0) {
      const seccion = document.createElement('div');
      seccion.className = 'seccion-notas';
      const titulo = document.createElement('h4');
      titulo.className = 'text-[11px] font-bold uppercase tracking-wide text-slate-400 mb-1';
      titulo.textContent = 'Sin sección';
      seccion.appendChild(titulo);
      const contenedor = document.createElement('div');
      contenedor.className = 'space-y-2 pb-2';
      for (const nota of notasSinCategoria) contenedor.appendChild(crearNotaDOM(nota, paciente));
      seccion.appendChild(contenedor);
      listaNotas.appendChild(seccion);
    }

    const formNota = el.querySelector('.form-nueva-nota');
    const btnMostrarForm = el.querySelector('.btn-mostrar-form-nota');
    const inputTituloNota = el.querySelector('.input-titulo-nota');
    const inputTextoNota = el.querySelector('.input-texto-nota');
    const selectCategoriaNota = el.querySelector('.select-categoria-nota');
    const categoriaPorDefecto = categoriasCache.find((c) => /pendiente/i.test(c.nombre)) || categoriasCache[0];
    for (const cat of categoriasCache) {
      const opt = document.createElement('option');
      opt.value = cat.id;
      opt.textContent = cat.nombre;
      if (categoriaPorDefecto && cat.id === categoriaPorDefecto.id) opt.selected = true;
      selectCategoriaNota.appendChild(opt);
    }

    btnMostrarForm.addEventListener('click', () => {
      formNota.classList.remove('hidden');
      btnMostrarForm.classList.add('hidden');
      inputTextoNota.focus();
    });

    el.querySelector('.btn-cancelar-nota').addEventListener('click', () => {
      formNota.classList.add('hidden');
      btnMostrarForm.classList.remove('hidden');
      inputTituloNota.value = '';
      inputTextoNota.value = '';
    });

    el.querySelector('.btn-guardar-nota').addEventListener('click', async () => {
      const cuerpo = inputTextoNota.value.trim();
      if (!cuerpo) {
        inputTextoNota.focus();
        return;
      }
      try {
        await peticion(`/api/pacientes/${paciente.id}/notas`, {
          method: 'POST',
          body: JSON.stringify({
            texto: combinarNota(inputTituloNota.value, cuerpo),
            categoria_id: Number(selectCategoriaNota.value) || null,
          }),
        });
        inputTituloNota.value = '';
        inputTextoNota.value = '';
        formNota.classList.add('hidden');
        btnMostrarForm.classList.remove('hidden');
      } catch (error) {
        alert(error.message);
      }
    });

    return el;
  }

  function crearTarjetaCamaVacia(cama) {
    const frag = tplCamaVacia.content.cloneNode(true);
    const el = frag.querySelector('.tarjeta-cama-vacia');
    el.querySelector('.dato-cama').textContent = cama.nombre;
    el.querySelector('.btn-ingresar').addEventListener('click', () => abrirModalNuevo(cama.nombre));
    return el;
  }

  function actualizarContadorSeleccion() {
    contadorSeleccionEl.textContent = seleccionados.size;
  }

  function renderAll() {
    actualizarOpcionesFiltro();
    const lista = camasFiltradas();

    gridEl.innerHTML = '';
    for (const cama of lista) {
      gridEl.appendChild(cama.paciente ? crearTarjetaDOM(cama.paciente) : crearTarjetaCamaVacia(cama));
    }
    mensajeVacioEl.classList.toggle('hidden', lista.length > 0);
    actualizarContadorSeleccion();
  }

  // ---------- Modal paciente (ingresar / editar) ----------

  function actualizarDatalistCamasDisponibles() {
    datalistCamasEl.innerHTML = '';
    const disponibles = [...camasPorId.values()]
      .filter((cama) => !cama.paciente)
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { numeric: true }));
    for (const cama of disponibles) {
      const opt = document.createElement('option');
      opt.value = cama.nombre;
      datalistCamasEl.appendChild(opt);
    }
  }

  function abrirModalNuevo(camaFija) {
    formPacienteEl.reset();
    document.getElementById('f-id').value = '';
    actualizarDatalistCamasDisponibles();
    if (camaFija) {
      inputCamaEl.value = camaFija;
      inputCamaEl.readOnly = true;
      inputCamaEl.classList.add('bg-slate-100');
      modalTituloEl.textContent = `Ingresar paciente - cama ${camaFija}`;
    } else {
      inputCamaEl.readOnly = false;
      inputCamaEl.classList.remove('bg-slate-100');
      modalTituloEl.textContent = 'Nuevo paciente';
    }
    modalEl.classList.remove('hidden');
  }

  function abrirModalEditar(paciente) {
    actualizarDatalistCamasDisponibles();
    document.getElementById('f-id').value = paciente.id;
    inputCamaEl.value = paciente.cama;
    inputCamaEl.readOnly = false;
    inputCamaEl.classList.remove('bg-slate-100');
    document.getElementById('f-nombre').value = paciente.nombre;
    document.getElementById('f-rut').value = paciente.rut || '';
    document.getElementById('f-edad').value = paciente.edad || '';
    document.getElementById('f-fecha-ingreso').value = paciente.fecha_ingreso;
    document.getElementById('f-medico').value = paciente.medico_tratante || '';
    document.getElementById('f-enfermero').value = paciente.enfermero_cargo || '';
    document.getElementById('f-tens').value = paciente.tens_cargo || '';
    modalTituloEl.textContent = `Editar paciente - cama ${paciente.cama}`;
    modalEl.classList.remove('hidden');
  }

  function cerrarModal() {
    modalEl.classList.add('hidden');
  }

  formPacienteEl.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    const id = document.getElementById('f-id').value;
    const payload = {
      cama: inputCamaEl.value.trim(),
      nombre: document.getElementById('f-nombre').value.trim(),
      rut: document.getElementById('f-rut').value.trim(),
      edad: Number(document.getElementById('f-edad').value) || null,
      fecha_ingreso: document.getElementById('f-fecha-ingreso').value,
      medico_tratante: document.getElementById('f-medico').value.trim(),
      enfermero_cargo: document.getElementById('f-enfermero').value.trim(),
      tens_cargo: document.getElementById('f-tens').value.trim(),
    };

    try {
      if (id) {
        await peticion(`/api/pacientes/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
      } else {
        await peticion('/api/pacientes', { method: 'POST', body: JSON.stringify(payload) });
      }
      cerrarModal();
    } catch (error) {
      alert(error.message);
    }
  });

  document.getElementById('btn-nuevo-paciente').addEventListener('click', () => abrirModalNuevo());
  document.getElementById('btn-cancelar-modal').addEventListener('click', cerrarModal);
  modalEl.addEventListener('click', (evento) => {
    if (evento.target === modalEl) cerrarModal();
  });

  // ---------- Historial de altas ----------

  let historialCache = [];

  function crearNotaHistorialDOM(nota) {
    const claseColor = COLOR_CLASES[nota.color] || COLOR_CLASES.azul;
    const div = document.createElement('div');
    div.className = `post-it rounded-lg p-2 shadow border text-xs ${claseColor}`;
    const etiqueta = document.createElement('span');
    etiqueta.className = 'block text-[10px] font-bold uppercase tracking-wide mb-1';
    etiqueta.textContent = nota.categoria_nombre || 'Sin sección';
    const { titulo, cuerpo } = partirNota(nota.texto);
    const p = document.createElement('p');
    p.className = 'whitespace-pre-wrap break-words';
    p.textContent = cuerpo;
    const fecha = document.createElement('span');
    fecha.className = 'block text-[10px] opacity-60 mt-1';
    fecha.textContent = nota.archivada
      ? `Creada: ${formatearFechaHora(nota.fecha_creacion)} · Archivada: ${formatearFechaHora(nota.fecha_archivado)}`
      : formatearFechaHora(nota.fecha_creacion);
    div.append(etiqueta);
    if (titulo) {
      const tituloEl = document.createElement('p');
      tituloEl.className = 'font-bold';
      tituloEl.textContent = titulo;
      div.append(tituloEl);
    }
    div.append(p);
    if (nota.realizado) {
      const badge = document.createElement('span');
      badge.className = 'inline-block text-[10px] font-semibold mt-1';
      badge.textContent = '✅ Realizado';
      div.append(badge);
    }
    if (nota.comentario) {
      const comentarioEl = document.createElement('p');
      comentarioEl.className = 'text-[11px] italic opacity-80 whitespace-pre-wrap break-words mt-1';
      comentarioEl.textContent = nota.comentario;
      div.append(comentarioEl);
    }
    div.append(fecha);
    return div;
  }

  function crearItemHistorialDOM(paciente) {
    const frag = tplItemHistorial.content.cloneNode(true);
    const el = frag.querySelector('.item-historial');
    el.querySelector('.dato-cama').textContent = paciente.cama;
    el.querySelector('.dato-nombre').textContent = paciente.nombre;
    el.querySelector('.dato-rut').textContent = paciente.rut || '—';
    el.querySelector('.dato-edad').textContent = paciente.edad ? `${paciente.edad} años` : '';
    el.querySelector('.dato-ingreso').textContent = formatearFecha(paciente.fecha_ingreso);
    el.querySelector('.dato-alta').textContent = formatearFechaHora(paciente.fecha_alta);
    el.querySelector('.dato-dias').textContent = diasEntre(
      paciente.fecha_ingreso,
      (paciente.fecha_alta || hoyISO()).slice(0, 10)
    );
    el.querySelector('.dato-medico').textContent = paciente.medico_tratante || '—';
    el.querySelector('.dato-enfermero').textContent = paciente.enfermero_cargo || '—';
    el.querySelector('.dato-tens').textContent = paciente.tens_cargo || '—';

    const listaNotas = el.querySelector('.lista-notas-historial');
    for (const nota of paciente.notas || []) {
      listaNotas.appendChild(crearNotaHistorialDOM(nota));
    }

    el.querySelector('.btn-reingresar').addEventListener('click', () => {
      modalHistorialEl.classList.add('hidden');
      abrirModalNuevo();
      document.getElementById('f-nombre').value = paciente.nombre;
      document.getElementById('f-rut').value = paciente.rut || '';
      document.getElementById('f-edad').value = paciente.edad || '';
      document.getElementById('f-fecha-ingreso').value = hoyISO();
      document.getElementById('f-medico').value = paciente.medico_tratante || '';
      document.getElementById('f-enfermero').value = paciente.enfermero_cargo || '';
      document.getElementById('f-tens').value = paciente.tens_cargo || '';
      modalTituloEl.textContent = `Reingresar paciente - ${paciente.nombre}`;
      document.getElementById('f-cama').focus();
    });

    return el;
  }

  function renderHistorial() {
    const busqueda = buscadorHistorialEl.value.trim().toLowerCase();
    const lista = historialCache.filter(
      (p) => !busqueda || p.nombre.toLowerCase().includes(busqueda) || p.cama.toLowerCase().includes(busqueda)
    );

    listaHistorialEl.innerHTML = '';
    for (const paciente of lista) {
      listaHistorialEl.appendChild(crearItemHistorialDOM(paciente));
    }
    historialVacioEl.classList.toggle('hidden', lista.length > 0);
  }

  async function abrirHistorial() {
    modalHistorialEl.classList.remove('hidden');
    try {
      historialCache = await peticion('/api/pacientes?estado=alta');
      renderHistorial();
    } catch (error) {
      alert(error.message);
    }
  }

  // ---------- Notas archivadas de una cama ----------

  function abrirArchivoNotas(paciente) {
    archivoNotasTituloEl.textContent = `📂 Notas archivadas — Cama ${paciente.cama} · ${paciente.nombre}`;
    const archivadas = (paciente.notas || [])
      .filter((n) => n.archivada)
      .sort((a, b) => (b.fecha_archivado || '').localeCompare(a.fecha_archivado || ''));

    listaArchivoNotasEl.innerHTML = '';
    for (const nota of archivadas) listaArchivoNotasEl.appendChild(crearNotaHistorialDOM(nota));
    archivoNotasVacioEl.classList.toggle('hidden', archivadas.length > 0);
    modalArchivoNotasEl.classList.remove('hidden');
  }

  document.getElementById('btn-cerrar-archivo-notas').addEventListener('click', () => {
    modalArchivoNotasEl.classList.add('hidden');
  });
  modalArchivoNotasEl.addEventListener('click', (evento) => {
    if (evento.target === modalArchivoNotasEl) modalArchivoNotasEl.classList.add('hidden');
  });

  document.getElementById('btn-historial').addEventListener('click', abrirHistorial);
  document.getElementById('btn-cerrar-historial').addEventListener('click', () => {
    modalHistorialEl.classList.add('hidden');
  });
  modalHistorialEl.addEventListener('click', (evento) => {
    if (evento.target === modalHistorialEl) modalHistorialEl.classList.add('hidden');
  });
  buscadorHistorialEl.addEventListener('input', renderHistorial);

  // ---------- Configuracion de categorias de notas ----------

  async function cargarCategorias() {
    categoriasCache = await peticion('/api/categorias');
  }

  // ---------- Configuracion de camas ----------

  function renderCamasConfig() {
    listaCamasConfigEl.innerHTML = '';
    const camas = [...camasPorId.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { numeric: true }));
    for (const cama of camas) {
      const frag = tplFilaCamaConfig.content.cloneNode(true);
      const fila = frag.querySelector('.fila-cama-config');
      const inputNombre = fila.querySelector('.input-nombre-cama');
      const badge = fila.querySelector('.badge-estado-cama');
      const btnEliminar = fila.querySelector('.btn-eliminar-cama');

      inputNombre.value = cama.nombre;

      if (cama.paciente) {
        badge.textContent = 'Ocupada';
        badge.className = 'badge-estado-cama text-[10px] px-1.5 py-0.5 rounded-full flex-shrink-0 whitespace-nowrap bg-amber-100 text-amber-700';
        btnEliminar.disabled = true;
        btnEliminar.title = 'No se puede eliminar: la cama esta ocupada';
        btnEliminar.classList.add('opacity-30', 'cursor-not-allowed');
      } else {
        badge.textContent = 'Libre';
        badge.className = 'badge-estado-cama text-[10px] px-1.5 py-0.5 rounded-full flex-shrink-0 whitespace-nowrap bg-emerald-100 text-emerald-700';
      }

      inputNombre.addEventListener('change', async () => {
        const nombre = inputNombre.value.trim();
        if (!nombre || nombre === cama.nombre) {
          inputNombre.value = cama.nombre;
          return;
        }
        try {
          await peticion(`/api/camas/${cama.id}`, { method: 'PUT', body: JSON.stringify({ nombre }) });
        } catch (error) {
          alert(error.message);
          inputNombre.value = cama.nombre;
        }
      });

      btnEliminar.addEventListener('click', async () => {
        if (cama.paciente) return;
        if (!confirm(`¿Eliminar la cama "${cama.nombre}"?`)) return;
        try {
          await peticion(`/api/camas/${cama.id}`, { method: 'DELETE' });
        } catch (error) {
          alert(error.message);
        }
      });

      listaCamasConfigEl.appendChild(fila);
    }
  }

  formAgregarCamaEl.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    configErrorCamaEl.classList.add('hidden');
    const prefijo = inputNombreCamaEl.value.trim();
    const cantidad = Math.max(1, Math.min(50, Number(inputCantidadCamaEl.value) || 1));
    if (!prefijo) return;

    try {
      if (cantidad === 1) {
        await peticion('/api/camas', { method: 'POST', body: JSON.stringify({ nombre: prefijo }) });
      } else {
        for (let i = 1; i <= cantidad; i += 1) {
          await peticion('/api/camas', { method: 'POST', body: JSON.stringify({ nombre: `${prefijo}-${i}` }) });
        }
      }
      inputNombreCamaEl.value = '';
      inputCantidadCamaEl.value = '1';
    } catch (error) {
      configErrorCamaEl.textContent = error.message;
      configErrorCamaEl.classList.remove('hidden');
    }
  });

  function renderCategorias() {
    listaCategoriasEl.innerHTML = '';
    categoriasCache.forEach((categoria, indice) => {
      const frag = tplFilaCategoria.content.cloneNode(true);
      const fila = frag.querySelector('.fila-categoria');
      const inputNombre = fila.querySelector('.input-nombre-categoria');
      const selectColor = fila.querySelector('.select-color-categoria');
      const btnArriba = fila.querySelector('.btn-mover-arriba');
      const btnAbajo = fila.querySelector('.btn-mover-abajo');

      inputNombre.value = categoria.nombre;
      selectColor.value = categoria.color;
      btnArriba.disabled = indice === 0;
      btnArriba.classList.toggle('opacity-30', indice === 0);
      btnAbajo.disabled = indice === categoriasCache.length - 1;
      btnAbajo.classList.toggle('opacity-30', indice === categoriasCache.length - 1);

      inputNombre.addEventListener('change', async () => {
        const nombre = inputNombre.value.trim();
        if (!nombre) {
          inputNombre.value = categoria.nombre;
          return;
        }
        try {
          await peticion(`/api/categorias/${categoria.id}`, {
            method: 'PUT',
            body: JSON.stringify({ nombre }),
          });
        } catch (error) {
          alert(error.message);
          inputNombre.value = categoria.nombre;
        }
      });

      selectColor.addEventListener('change', async () => {
        await peticion(`/api/categorias/${categoria.id}`, {
          method: 'PUT',
          body: JSON.stringify({ color: selectColor.value }),
        });
      });

      btnArriba.addEventListener('click', () => {
        peticion(`/api/categorias/${categoria.id}/mover`, {
          method: 'POST',
          body: JSON.stringify({ direccion: 'arriba' }),
        });
      });

      btnAbajo.addEventListener('click', () => {
        peticion(`/api/categorias/${categoria.id}/mover`, {
          method: 'POST',
          body: JSON.stringify({ direccion: 'abajo' }),
        });
      });

      fila.querySelector('.btn-eliminar-categoria').addEventListener('click', async () => {
        if (!confirm(`¿Eliminar la sección "${categoria.nombre}"? Sus notas quedaran sin sección.`)) return;
        await peticion(`/api/categorias/${categoria.id}`, { method: 'DELETE' });
      });

      listaCategoriasEl.appendChild(fila);
    });
  }

  document.getElementById('btn-configuracion').addEventListener('click', () => {
    modalConfiguracionEl.classList.remove('hidden');
    renderCategorias();
    renderCamasConfig();
    configErrorRenovacionEl.classList.add('hidden');
    configExitoRenovacionEl.classList.add('hidden');
    configErrorCamaEl.classList.add('hidden');
    verificarLicencia();
  });
  document.getElementById('btn-cerrar-configuracion').addEventListener('click', () => {
    modalConfiguracionEl.classList.add('hidden');
  });
  modalConfiguracionEl.addEventListener('click', (evento) => {
    if (evento.target === modalConfiguracionEl) modalConfiguracionEl.classList.add('hidden');
  });
  document.getElementById('btn-agregar-categoria').addEventListener('click', async () => {
    try {
      await peticion('/api/categorias', {
        method: 'POST',
        body: JSON.stringify({ nombre: 'Nueva sección', color: 'azul' }),
      });
    } catch (error) {
      alert(error.message);
    }
  });

  socket.on('categorias:actualizadas', (categorias) => {
    categoriasCache = categorias;
    if (!modalConfiguracionEl.classList.contains('hidden')) renderCategorias();
    renderAll();
  });

  // ---------- Filtros ----------

  selectMedico.addEventListener('change', () => {
    filtroMedico = selectMedico.value;
    renderAll();
  });
  selectEnfermero.addEventListener('change', () => {
    filtroEnfermero = selectEnfermero.value;
    renderAll();
  });
  selectTens.addEventListener('change', () => {
    filtroTens = selectTens.value;
    renderAll();
  });
  let temporizadorBusqueda;
  buscadorEl.addEventListener('input', () => {
    clearTimeout(temporizadorBusqueda);
    temporizadorBusqueda = setTimeout(() => {
      textoBusqueda = buscadorEl.value;
      renderAll();
    }, 150);
  });

  // ---------- Impresion ----------

  document.getElementById('btn-imprimir').addEventListener('click', () => {
    if (seleccionados.size === 0) {
      alert('Selecciona al menos un paciente para imprimir.');
      return;
    }
    document.getElementById('print-date').textContent =
      'Generado: ' + new Date().toLocaleString('es-CL');

    document.querySelectorAll('.tarjeta-paciente').forEach((tarjeta) => {
      const id = Number(tarjeta.dataset.id);
      tarjeta.classList.toggle('a-imprimir', seleccionados.has(id));
    });

    const conEspacioParaAnotar = document.getElementById('chk-espacio-notas').checked;
    document.body.classList.toggle('imprimir-con-lineas', conEspacioParaAnotar);

    window.print();
  });

  window.addEventListener('afterprint', () => {
    document.querySelectorAll('.tarjeta-paciente.a-imprimir').forEach((tarjeta) => {
      tarjeta.classList.remove('a-imprimir');
    });
    document.body.classList.remove('imprimir-con-lineas');
  });

  // ---------- Carga inicial y Socket.IO ----------

  async function cargarCamas() {
    const lista = await peticion('/api/camas');
    camasPorId.clear();
    for (const cama of lista) camasPorId.set(cama.id, cama);
    renderAll();
  }

  socket.on('connect', () => {
    estadoConexionEl.textContent = 'en linea';
    estadoConexionEl.className = 'text-xs px-2 py-1 rounded-full bg-green-100 text-green-700';
  });

  socket.on('disconnect', () => {
    estadoConexionEl.textContent = 'sin conexion';
    estadoConexionEl.className = 'text-xs px-2 py-1 rounded-full bg-red-100 text-red-700';
  });

  socket.on('cama:actualizada', (cama) => {
    const anterior = camasPorId.get(cama.id);
    if (anterior?.paciente && (!cama.paciente || cama.paciente.id !== anterior.paciente.id)) {
      seleccionados.delete(anterior.paciente.id);
    }
    camasPorId.set(cama.id, cama);
    renderAll();
    if (!modalConfiguracionEl.classList.contains('hidden')) renderCamasConfig();
  });

  socket.on('cama:eliminada', ({ id }) => {
    camasPorId.delete(id);
    renderAll();
    if (!modalConfiguracionEl.classList.contains('hidden')) renderCamasConfig();
  });

  // Recalcula "dias hospitalizado" cada minuto sin esperar un evento.
  setInterval(renderAll, 60000);

  verificarLicencia().then(async (estado) => {
    if (!estado || !estado.vencida) {
      await cargarCategorias();
      await cargarCamas();
    }
  });
})();
