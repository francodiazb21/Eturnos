// Genera los iconos de E-turno a partir de assets/logo.svg:
//   assets/tray-icon.ico  (16-256 px, icono de bandeja y accesos directos)
//   docs/img/logo-256.png (para el README / release)
// Renderiza el SVG con Microsoft Edge en modo headless (protocolo DevTools), sin dependencias npm.
// Uso: node scripts/generar-icono.js
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

async function lanzar(puerto = 9333) {
  const perfil = fs.mkdtempSync(path.join(os.tmpdir(), 'edge-cdp-'));
  const proc = spawn(EDGE, [
    '--headless=new', `--remote-debugging-port=${puerto}`, `--user-data-dir=${perfil}`,
    '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', '--force-device-scale-factor=1',
    'about:blank',
  ], { stdio: 'ignore' });
  let info;
  for (let i = 0; i < 50; i++) {
    try { info = await (await fetch(`http://127.0.0.1:${puerto}/json/list`)).json(); if (info.length) break; } catch {}
    await espera(200);
  }
  const pagina = info.find((t) => t.type === 'page');
  const ws = new WebSocket(pagina.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0;
  const pendientes = new Map();
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pendientes.has(m.id)) {
      const { r, j } = pendientes.get(m.id); pendientes.delete(m.id);
      m.error ? j(new Error(JSON.stringify(m.error))) : r(m.result);
    }
  };
  const send = (method, params = {}) => new Promise((r, j) => { const i = ++id; pendientes.set(i, { r, j }); ws.send(JSON.stringify({ id: i, method, params })); });
  await send('Page.enable');
  await send('Runtime.enable');

  const api = {
    send,
    async tamano(width, height, scale = 1) {
      await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile: false });
    },
    async ir(url, ms = 1500) { await send('Page.navigate', { url }); await espera(ms); },
    async eval(expr) {
      const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails));
      return r.result.value;
    },
    async captura(archivo, opciones = {}) {
      if (opciones.transparente) await send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
      const params = { format: 'png', captureBeyondViewport: !!opciones.completa };
      if (opciones.clip) params.clip = { ...opciones.clip, scale: 1 };
      const r = await send('Page.captureScreenshot', params);
      fs.writeFileSync(archivo, Buffer.from(r.data, 'base64'));
    },
    espera,
    async cerrar() { try { await send('Browser.close'); } catch {} ws.close(); setTimeout(() => { try { proc.kill(); } catch {} }, 500); },
  };
  return api;
}

const raiz = path.join(__dirname, '..');
const svg = fs.readFileSync(path.join(raiz, 'assets', 'logo.svg'), 'utf8');
const salida = fs.mkdtempSync(path.join(os.tmpdir(), 'eturno-icono-'));
const tamanos = [16, 24, 32, 48, 64, 256];

(async () => {
  const b = await lanzar();

  const pngs = {};
  for (const t of tamanos) {
    await b.tamano(t, t);
    const html = `<!doctype html><html><body style="margin:0;background:transparent">${svg.replace('width="256" height="256"', `width="${t}" height="${t}" style="display:block"`)}</body></html>`;
    await b.ir('data:text/html;base64,' + Buffer.from(html).toString('base64'), 400);
    const archivo = path.join(salida, `logo-${t}.png`);
    await b.captura(archivo, { transparente: true, clip: { x: 0, y: 0, width: t, height: t } });
    pngs[t] = fs.readFileSync(archivo);
  }
  await b.cerrar();

  // ICO con entradas PNG (Windows Vista+): 16, 24, 32, 48, 64, 256.
  const enIco = [16, 24, 32, 48, 64, 256];
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); header.writeUInt16LE(1, 2); header.writeUInt16LE(enIco.length, 4);
  let offset = 6 + 16 * enIco.length;
  const entradas = []; const datos = [];
  for (const t of enIco) {
    const e = Buffer.alloc(16);
    e.writeUInt8(t >= 256 ? 0 : t, 0); e.writeUInt8(t >= 256 ? 0 : t, 1);
    e.writeUInt16LE(1, 4); e.writeUInt16LE(32, 6);
    e.writeUInt32LE(pngs[t].length, 8); e.writeUInt32LE(offset, 12);
    offset += pngs[t].length; entradas.push(e); datos.push(pngs[t]);
  }
  fs.writeFileSync(path.join(raiz, 'assets', 'tray-icon.ico'), Buffer.concat([header, ...entradas, ...datos]));
  fs.copyFileSync(path.join(salida, 'logo-256.png'), path.join(raiz, 'docs', 'img', 'logo-256.png'));
  console.log('Generados assets/tray-icon.ico y docs/img/logo-256.png');
})().catch((e) => { console.error(e); process.exit(1); });
