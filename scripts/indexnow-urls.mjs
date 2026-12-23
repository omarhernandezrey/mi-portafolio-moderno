#!/usr/bin/env node
/**
 * Convierte archivos de content/blog/*.mdx (o una lista manual de URLs) en el
 * cuerpo `{ "urls": [...] }` de POST /api/indexnow. Solo módulos nativos de
 * Node: se ejecuta en CI sin `npm ci`.
 *
 * Uso:
 *   node scripts/indexnow-urls.mjs <urlBase> <archivo.mdx> [...]
 *   printf '%s' "$LISTA" | node scripts/indexnow-urls.mjs <urlBase> --manual   (URLs por stdin)
 *
 * Sale con código 1 y mensaje en stderr si algo no es válido.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const MAX_URLS = 100;
const SLUG_VALIDO = /^[a-z0-9][a-z0-9-]*$/i;

/** Valor de una clave en el frontmatter (entre las dos primeras líneas `---`). */
function leerClave(contenido, clave) {
  const m = contenido.replace(/^﻿/, '').match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!m) return undefined;
  const linea = m[1].split(/\r?\n/).find((l) => l.startsWith(`${clave}:`));
  if (!linea) return undefined;
  return linea.slice(clave.length + 1).trim().replace(/^["']|["']$/g, '');
}

/**
 * @param {string} base URL base sin barra final
 * @param {{ruta: string, contenido: string}[]} archivos
 * @returns {string[]} URLs de los posts + los dos índices si hay al menos un post
 */
export function urlsDesdeArchivos(base, archivos) {
  const origen = base.replace(/\/+$/, '');
  const urls = [];
  for (const { ruta, contenido } of archivos) {
    if (!/^content\/blog\/[^/]+\.mdx$/.test(ruta)) continue;
    const slug = leerClave(contenido, 'slug');
    if (!slug || !SLUG_VALIDO.test(slug)) continue;
    const lang = leerClave(contenido, 'lang') === 'en' ? 'en' : 'es';
    urls.push(lang === 'en' ? `${origen}/en/blog/${slug}` : `${origen}/blog/${slug}`);
  }
  if (urls.length > 0) urls.push(`${origen}/blog`, `${origen}/en/blog`);
  return [...new Set(urls)];
}

/**
 * Valida y normaliza URLs escritas a mano (separadas por espacios o saltos).
 * @throws si alguna no pertenece al origen base o si son más de 100.
 */
export function urlsManuales(base, texto) {
  const origen = new URL(base).origin;
  const crudas = (texto ?? '').split(/\s+/).filter(Boolean);
  const urls = new Set();
  for (const cruda of crudas) {
    let u;
    try {
      u = new URL(cruda);
    } catch {
      throw new Error(`URL inválida: ${cruda.slice(0, 80)}`);
    }
    if (u.origin !== origen || u.username || u.password) {
      throw new Error(`La URL no pertenece a ${origen}: ${cruda.slice(0, 80)}`);
    }
    urls.add(u.toString());
  }
  if (urls.size > MAX_URLS) throw new Error(`Máximo ${MAX_URLS} URLs; hay ${urls.size}`);
  return [...urls];
}

function main(argv) {
  const [base, ...resto] = argv;
  if (!base) throw new Error('Falta la URL base');
  let urls;
  if (resto[0] === '--manual') {
    urls = urlsManuales(base, readFileSync(0, 'utf8'));
  } else {
    const archivos = resto.map((ruta) => ({ ruta, contenido: readFileSync(ruta, 'utf8') }));
    urls = urlsDesdeArchivos(base, archivos);
    if (urls.length > MAX_URLS) throw new Error(`Máximo ${MAX_URLS} URLs; hay ${urls.length}`);
  }
  process.stdout.write(`${JSON.stringify({ urls })}\n`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    main(process.argv.slice(2));
  } catch (e) {
    console.error(`::error::${e instanceof Error ? e.message : String(e)}`);
    process.exit(1);
  }
}
