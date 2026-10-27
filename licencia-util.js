const crypto = require('node:crypto');

// Alfabeto de 32 caracteres (5 bits exactos) sin los mas ambiguos: 0/O y 1/I.
const ALFABETO = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

function base32Encode(buffer) {
  let bits = 0;
  let valor = 0;
  let salida = '';
  for (const byte of buffer) {
    valor = (valor << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      salida += ALFABETO[(valor >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    salida += ALFABETO[(valor << (5 - bits)) & 31];
  }
  return salida;
}

function base32Decode(texto) {
  let bits = 0;
  let valor = 0;
  const bytes = [];
  for (const char of texto) {
    const indice = ALFABETO.indexOf(char);
    if (indice === -1) continue;
    valor = (valor << 5) | indice;
    bits += 5;
    if (bits >= 8) {
      bytes.push((valor >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

function formatearClave(cadena) {
  return cadena.match(/.{1,4}/g).join('-');
}

function limpiarClave(clave) {
  return clave.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/**
 * Genera una clave de licencia firmada con HMAC-SHA256.
 * Payload: 5 bytes de id aleatorio + 1 byte de duracion en meses.
 * Firma: primeros 4 bytes del HMAC del payload.
 */
function generarClave(secreto, duracionMeses) {
  if (duracionMeses < 1 || duracionMeses > 255) {
    throw new Error('duracionMeses debe estar entre 1 y 255');
  }
  const id = crypto.randomBytes(5);
  const payload = Buffer.concat([id, Buffer.from([duracionMeses])]);
  const firma = crypto.createHmac('sha256', secreto).update(payload).digest().subarray(0, 4);
  const datos = Buffer.concat([payload, firma]);
  return formatearClave(base32Encode(datos));
}

/**
 * Valida una clave y devuelve su id unico y duracion si la firma es correcta.
 */
function validarClave(secreto, claveIngresada) {
  const limpia = limpiarClave(claveIngresada || '');
  const datos = base32Decode(limpia);
  if (datos.length !== 10) {
    return { valida: false, motivo: 'formato' };
  }

  const payload = datos.subarray(0, 6);
  const firmaRecibida = datos.subarray(6, 10);
  const firmaEsperada = crypto.createHmac('sha256', secreto).update(payload).digest().subarray(0, 4);

  if (!crypto.timingSafeEqual(firmaRecibida, firmaEsperada)) {
    return { valida: false, motivo: 'firma' };
  }

  return {
    valida: true,
    idClave: payload.subarray(0, 5).toString('hex'),
    duracionMeses: payload[5],
  };
}

module.exports = { generarClave, validarClave, limpiarClave };
