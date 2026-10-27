// Herramienta del VENDEDOR para generar claves de licencia para vender a clientes.
// No se expone por HTTP: se ejecuta a mano en la maquina del vendedor.
//
// Uso:
//   node keygen.js                  -> 1 clave de 6 meses
//   node keygen.js 12                -> 1 clave de 12 meses
//   node keygen.js 6 5                -> 5 claves de 6 meses

const { generarClave } = require('./licencia-util');
const { SECRETO_LICENCIA } = require('./config');

const duracionMeses = Number(process.argv[2]) || 6;
const cantidad = Number(process.argv[3]) || 1;

if (SECRETO_LICENCIA === 'eturnos-secreto-de-firma-cambiame') {
  console.warn(
    '\n  ADVERTENCIA: estas usando el SECRETO_LICENCIA de ejemplo.\n' +
      '  Cambialo en config.js (o variable de entorno SECRETO_LICENCIA) antes de vender claves reales,\n' +
      '  y usa el MISMO secreto en los servidores que instales en los clientes.\n'
  );
}

console.log(`\nGenerando ${cantidad} clave(s) de licencia por ${duracionMeses} mes(es):\n`);

for (let i = 0; i < cantidad; i += 1) {
  const clave = generarClave(SECRETO_LICENCIA, duracionMeses);
  console.log(`  ${clave}`);
}

console.log('\nCada clave es de un solo uso: una vez activada o usada para renovar, no sirve de nuevo.\n');
