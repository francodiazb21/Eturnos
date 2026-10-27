module.exports = {
  // Secreto usado para firmar y validar claves de licencia (HMAC).
  // Debe ser el mismo en el keygen.js del vendedor y en el servidor instalado en el cliente.
  SECRETO_LICENCIA: process.env.SECRETO_LICENCIA || 'eturnos-secreto-de-firma-cambiame',
  MESES_VIGENCIA_PRUEBA: 6,
};
