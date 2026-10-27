// Genera assets/tray-icon.ico: una cruz medica azul sobre fondo transparente,
// construida a mano en bytes crudos (formato ICO) porque no hay forma de
// descargar un icono ya hecho en este entorno.

const fs = require('node:fs');
const path = require('node:path');

const TAMANO = 32;
const AZUL = [0x1d, 0x4e, 0xd8]; // R,G,B de un azul clinico (~#1d4ed8)

function esCruz(x, y) {
  const centro = TAMANO / 2;
  const grosor = 7;
  const margen = 4;
  const enBrazoVertical = Math.abs(x - centro) <= grosor / 2 && y >= margen && y <= TAMANO - margen;
  const enBrazoHorizontal = Math.abs(y - centro) <= grosor / 2 && x >= margen && x <= TAMANO - margen;
  return enBrazoVertical || enBrazoHorizontal;
}

function construirIco() {
  const bitsPorPixel = 32;
  const tamanoPixeles = TAMANO * TAMANO * 4;
  const tamanoMascara = ((TAMANO + 31) >> 5) * 4 * TAMANO;
  const tamanoDib = 40 + tamanoPixeles + tamanoMascara;

  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reservado
  header.writeUInt16LE(1, 2); // tipo: icono
  header.writeUInt16LE(1, 4); // cantidad de imagenes

  const entrada = Buffer.alloc(16);
  entrada.writeUInt8(TAMANO, 0); // ancho
  entrada.writeUInt8(TAMANO, 1); // alto
  entrada.writeUInt8(0, 2); // paleta de colores
  entrada.writeUInt8(0, 3); // reservado
  entrada.writeUInt16LE(1, 4); // planos
  entrada.writeUInt16LE(bitsPorPixel, 6);
  entrada.writeUInt32LE(tamanoDib, 8);
  entrada.writeUInt32LE(header.length + entrada.length, 12); // offset de la imagen

  const dib = Buffer.alloc(tamanoDib);
  let offset = 0;
  dib.writeUInt32LE(40, offset); offset += 4; // tamano del header
  dib.writeInt32LE(TAMANO, offset); offset += 4; // ancho
  dib.writeInt32LE(TAMANO * 2, offset); offset += 4; // alto (x2: incluye mascara AND)
  dib.writeUInt16LE(1, offset); offset += 2; // planos
  dib.writeUInt16LE(bitsPorPixel, offset); offset += 2; // bits por pixel
  dib.writeUInt32LE(0, offset); offset += 4; // sin compresion
  dib.writeUInt32LE(tamanoPixeles, offset); offset += 4;
  dib.writeInt32LE(0, offset); offset += 4;
  dib.writeInt32LE(0, offset); offset += 4;
  dib.writeUInt32LE(0, offset); offset += 4;
  dib.writeUInt32LE(0, offset); offset += 4;

  // Pixeles BGRA, de abajo hacia arriba (bottom-up), como exige el formato BMP/ICO.
  let posicionPixel = 40;
  for (let y = TAMANO - 1; y >= 0; y -= 1) {
    for (let x = 0; x < TAMANO; x += 1) {
      const dentro = esCruz(x, y);
      dib.writeUInt8(dentro ? AZUL[2] : 0, posicionPixel); // B
      dib.writeUInt8(dentro ? AZUL[1] : 0, posicionPixel + 1); // G
      dib.writeUInt8(dentro ? AZUL[0] : 0, posicionPixel + 2); // R
      dib.writeUInt8(dentro ? 255 : 0, posicionPixel + 3); // A
      posicionPixel += 4;
    }
  }
  // Mascara AND: queda en cero (ya se maneja la transparencia via canal alfa).

  return Buffer.concat([header, entrada, dib]);
}

const destino = path.join(__dirname, '..', 'assets', 'tray-icon.ico');
fs.mkdirSync(path.dirname(destino), { recursive: true });
fs.writeFileSync(destino, construirIco());
console.log('Icono generado en', destino);
