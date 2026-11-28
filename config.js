// Secreto usado para firmar y validar claves de licencia (HMAC).
// Debe ser el mismo en el keygen.js del vendedor y en el servidor instalado en el cliente.
// Orden: variable de entorno SECRETO_LICENCIA > archivo secreto.local.js (ignorado por git) > valor de ejemplo.
function leerSecretoLocal() {
  try {
    return require('./secreto.local.js');
  } catch {
    return null;
  }
}

module.exports = {
  SECRETO_LICENCIA: process.env.SECRETO_LICENCIA || leerSecretoLocal() || 'eturnos-secreto-de-firma-cambiame',
  MESES_VIGENCIA_PRUEBA: 6,
};
