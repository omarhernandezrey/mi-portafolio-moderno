#!/usr/bin/env node
/**
 * Falla 4 (cara cortada): regenera `__tests__/fixtures/robot/ojos-cara.json` a partir del GLB real.
 *
 * Sirve `banco.html` con three (de node_modules), el decodificador Draco (de public/draco) y el GLB, lo abre con
 * Playwright en Chrome con GPU y exporta tres instantes (0,15 · 0,5 · 0,85 de la duración) de cada clip de
 * conversación. Después imprime los px del banco con todos los vértices en las tres disposiciones que contrasta
 * `__tests__/unit/robot/asomar.test.ts` («el fixture reproduce el banco»): si el GLB cambia, se copian ahí.
 *
 * Requisitos (no son dependencias del proyecto):
 *   - Playwright. Por defecto se resuelve `playwright`; si no está instalado, --playwright=/ruta/a/playwright.
 *   - Chrome o Chromium con WebGL. --chrome=/usr/bin/google-chrome si no se usa el de Playwright.
 *
 * Uso: node scripts/robot/ojos-cara/exportar.mjs [--playwright=ruta] [--chrome=ruta] [destino]
 */
import { createServer } from 'node:http';
import { createReadStream, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const aqui = dirname(fileURLToPath(import.meta.url));
const raiz = resolve(aqui, '../../..');
const GLB = 'public/models/robotcito/robotcito_v13.glb';
const argumentos = process.argv.slice(2);
const opcion = (nombre) => argumentos.find((a) => a.startsWith(`--${nombre}=`))?.slice(nombre.length + 3) || undefined;
const posicional = argumentos.find((a) => !a.startsWith('--'));
const destino = resolve(posicional ?? join(raiz, '__tests__/fixtures/robot/ojos-cara.json'));
const CLIPS = ['Tablet_Conversar', 'Tablet_Conversar_Vertical'];
const INSTANTES = [0.15, 0.5, 0.85];
// Mismas tres disposiciones que el contraste de asomar.test.ts (instante central del clip).
const CONTRASTE = [
  { clip: 'Tablet_Conversar', ancho: 1440, alto: 900, y: 0.5824, distancia: 1.4819, cabeceo: 56 },
  { clip: 'Tablet_Conversar', ancho: 1366, alto: 768, y: 0.4491, distancia: 1.3159, cabeceo: 0 },
  { clip: 'Tablet_Conversar_Vertical', ancho: 375, alto: 812, y: 0.4877, distancia: 2.1027, cabeceo: 41 },
];

const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary' };
// Prefijo de URL → carpeta servida. Nada fuera de estas carpetas se sirve.
const RUTAS = [
  ['/three/', join(raiz, 'node_modules/three')],
  ['/draco/', join(raiz, 'public/draco')],
];

function archivoDe(url) {
  const ruta = decodeURIComponent(new URL(url, 'http://local').pathname);
  if (ruta === '/' || ruta === '/banco.html') return join(aqui, 'banco.html');
  if (ruta === '/robot.glb') return join(raiz, GLB);
  for (const [prefijo, carpeta] of RUTAS) {
    if (!ruta.startsWith(prefijo)) continue;
    const archivo = normalize(join(carpeta, ruta.slice(prefijo.length)));
    return archivo.startsWith(carpeta + sep) ? archivo : null;
  }
  return null;
}

const servidor = createServer((req, res) => {
  const archivo = archivoDe(req.url ?? '/');
  let ok = false;
  try { ok = archivo !== null && statSync(archivo).isFile(); } catch { ok = false; }
  if (!ok) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'Content-Type': TIPOS[extname(archivo)] ?? 'application/octet-stream' });
  createReadStream(archivo).pipe(res);
});

function cargarPlaywright() {
  const requerir = createRequire(import.meta.url);
  try {
    return requerir(opcion('playwright') ?? 'playwright');
  } catch {
    throw new Error('No se encontró Playwright. Instálalo fuera del proyecto y pasa --playwright=/ruta/a/node_modules/playwright');
  }
}

async function main() {
  const { chromium } = cargarPlaywright();
  await new Promise((ok) => servidor.listen(0, '127.0.0.1', ok));
  const { port } = servidor.address();
  const navegador = await chromium.launch({
    headless: true,
    ...(opcion('chrome') ? { executablePath: opcion('chrome') } : {}),
    args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=vulkan', '--enable-features=Vulkan'],
  });
  try {
    const pagina = await navegador.newPage();
    pagina.on('pageerror', (e) => console.error('banco:', e.message));
    await pagina.goto(`http://127.0.0.1:${port}/banco.html`);
    await pagina.waitForFunction(() => window.bancoListo === true, null, { timeout: 60_000 });
    const duracion = (clip) => pagina.evaluate((n) => window.banco.duracion(n), clip);

    const poses = [];
    for (const clip of CLIPS) {
      const dur = await duracion(clip);
      if (!dur) throw new Error(`El GLB no tiene el clip ${clip}`);
      for (const f of INSTANTES) poses.push(await pagina.evaluate((op) => window.banco.exportar(op), { clip, t: f * dur }));
    }
    mkdirSync(dirname(destino), { recursive: true });
    const fixture = { fuente: GLB, generado: 'scripts/robot/ojos-cara/exportar.mjs (three + skinning)', poses };
    writeFileSync(destino, JSON.stringify(fixture) + '\n');
    console.log(`Fixture: ${destino} (${poses.length} poses)`);

    for (const c of CONTRASTE) {
      const t = 0.5 * (await duracion(c.clip));
      const [m] = await pagina.evaluate(([op, cam]) => window.banco.medir(op, [cam]), [{ clip: c.clip, t, cabeceo: c.cabeceo }, c]);
      console.log(`Contraste ${c.clip} ${c.ancho}×${c.alto} a ${c.cabeceo}°: ${JSON.stringify(m)}`);
    }
  } finally {
    await navegador.close();
    servidor.close();
  }
}

main().catch((e) => {
  console.error(`ERROR ${e instanceof Error ? e.message : String(e)}`);
  servidor.close();
  process.exit(1);
});
