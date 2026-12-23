// Comprobación de la base SEO + GEO (Tanda 1, PR 1): robots, sitemap, /llms.txt,
// noindex de comunidad, hreflang del blog y tipos de JSON-LD. 21 comprobaciones.
// Sirve contra un build local (`npm run build` y `npx next start -p 3111`) o contra producción:
//   node scripts/seo/comprobar-base.mjs http://localhost:3111
//   node scripts/seo/comprobar-base.mjs https://omarhernandezrey.com
// Solo hace peticiones GET. Sale con código 1 si alguna comprobación falla.
// Tres filas del sitemap son informativas y nunca fallan: imprimen el conteo. Lo medido
// el 22 dic 2026 fue 329 URLs, 25 con fecha y 8 posts de comunidad.
// Es la foto de ese día: la sección 7 exige que el post
// `cuanto-cuesta-sitio-web-colombia-2026` tenga `dateModified` 2026-12-22. Si ese post
// se vuelve a editar, esa fila falla y hay que poner aquí la fecha nueva.
const BASE = process.argv[2] ?? 'http://localhost:3111';
const filas = [];
const ok = (nombre, pasa, detalle = '') => filas.push(`${pasa ? '✔' : '✘'} ${nombre}${detalle ? ' — ' + detalle : ''}`);

async function traer(ruta) {
  const r = await fetch(BASE + ruta, { redirect: 'manual' });
  return { status: r.status, tipo: r.headers.get('content-type') ?? '', cache: r.headers.get('cache-control') ?? '', texto: await r.text() };
}
const jsonLd = (html) =>
  [...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].flatMap((m) => {
    try { const d = JSON.parse(m[1]); return Array.isArray(d) ? d : d['@graph'] ?? [d]; } catch { return [{ '@type': 'JSON INVÁLIDO' }]; }
  });
const tipos = (html) => jsonLd(html).map((n) => [n['@type']].flat().join('+'));
const robotsMeta = (html) => (html.match(/<meta name="robots" content="([^"]*)"/) ?? [])[1] ?? '(sin meta robots)';

// 1. robots
const robots = await traer('/robots.txt');
const iAllow = robots.texto.indexOf('Allow: /api/og');
const iDis = robots.texto.indexOf('Disallow: /api/');
ok('robots: Allow /api/og antes de Disallow /api/', robots.status === 200 && iAllow !== -1 && iAllow < iDis);

// 2. llms
for (const ruta of ['/llms.txt', '/llms-full.txt']) {
  const r = await traer(ruta);
  ok(`${ruta}`, r.status === 200 && r.tipo.startsWith('text/plain') && r.texto.startsWith('# '),
    `${r.status} · ${r.tipo} · ${r.texto.split('\n').length} líneas · ${r.texto.length} caracteres · cache «${r.cache}»`);
}

// 3. sitemap
const sm = await traer('/sitemap.xml');
const locs = [...sm.texto.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
const lastmods = [...sm.texto.matchAll(/<lastmod>([^<]+)<\/lastmod>/g)].map((m) => m[1].slice(0, 10));
const hoy = new Date().toISOString().slice(0, 10);
const comunidadEnSitemap = locs.filter((u) => /\/comunidad\/[0-9a-f-]{36}$/.test(u));
ok('sitemap: número de URLs', locs.length > 0, `${locs.length} URLs (plan: 422 → 329)`);
ok('sitemap: posts de comunidad', true, `${comunidadEnSitemap.length} (esperado: 8 en español + sus pares si los hay)`);
ok('sitemap: lastmod', true, `${lastmods.length} con fecha, ${lastmods.filter((d) => d === hoy).length} con la fecha de hoy`);
ok('sitemap: x-default', sm.texto.includes('hreflang="x-default"'), `${(sm.texto.match(/hreflang="x-default"/g) ?? []).length} entradas`);

// 4. comunidad: un post fuera del sitemap debe ser noindex; uno dentro, indexable
const feed = await traer('/comunidad');
const ids = [...new Set([...feed.texto.matchAll(/\/comunidad\/([0-9a-f-]{36})/g)].map((m) => m[1]))];
const dentro = new Set(comunidadEnSitemap.map((u) => u.split('/').pop()));
const corto = ids.find((id) => !dentro.has(id));
const largo = ids.find((id) => dentro.has(id)) ?? [...dentro][0];
if (corto) {
  const r = await traer(`/comunidad/${corto}`);
  ok('comunidad: post fuera del sitemap', r.status === 200 && /noindex/.test(robotsMeta(r.texto)), `${r.status} · robots «${robotsMeta(r.texto)}»`);
} else ok('comunidad: post fuera del sitemap', false, `no encontré ninguno entre ${ids.length} ids de /comunidad`);
if (largo) {
  const r = await traer(`/comunidad/${largo}`);
  ok('comunidad: post dentro del sitemap', r.status === 200 && !/noindex/.test(robotsMeta(r.texto)), `${r.status} · robots «${robotsMeta(r.texto)}»`);
}

// 5. hreflang del par de ecommerce
for (const [ruta, propia] of [['/blog/cuanto-cuesta-ecommerce-colombia', 'es'], ['/en/blog/how-much-ecommerce-colombia', 'en']]) {
  const r = await traer(ruta);
  const alt = Object.fromEntries([...r.texto.matchAll(/<link rel="alternate" hrefLang="([^"]+)" href="([^"]+)"/gi)].map((m) => [m[1], m[2].replace(/^https?:\/\/[^/]+/, '')]));
  const bien = alt.es === '/blog/cuanto-cuesta-ecommerce-colombia' && alt.en === '/en/blog/how-much-ecommerce-colombia' && alt['x-default'] === alt.es;
  ok(`hreflang ${ruta} (${propia})`, r.status === 200 && bien, JSON.stringify(alt));
}

// 6. JSON-LD de cuatro URLs
const ciudad = locs.map((u) => u.replace(/^https?:\/\/[^/]+/, '')).find((p) => /^\/servicios\/[^/]+\/[^/]+$/.test(p));
const servicio = ciudad?.split('/').slice(0, 3).join('/');
for (const ruta of ['/', servicio, ciudad, '/blog/cuanto-cuesta-sitio-web-colombia-2026'].filter(Boolean)) {
  const r = await traer(ruta);
  const t = tipos(r.texto);
  ok(`JSON-LD ${ruta}`, r.status === 200 && t.length > 0 && !t.includes('JSON INVÁLIDO'), `${r.status} · ${t.join(', ')}`);
  if (ruta === ciudad) ok('ciudad: sin LocalBusiness y con Service', !t.some((x) => /LocalBusiness/.test(x)) && t.includes('Service'));
}

// 7. post restaurado
const post = await traer('/blog/cuanto-cuesta-sitio-web-colombia-2026');
const h2 = (post.texto.match(/<h2[\s>]/g) ?? []).length;
const faq = jsonLd(post.texto).find((n) => n['@type'] === 'FAQPage');
const nodoPost = jsonLd(post.texto).find((n) => /BlogPosting|Article/.test(String(n['@type'])));
ok('post restaurado: 200', post.status === 200, `${post.texto.length} caracteres de HTML`);
ok('post restaurado: secciones', h2 >= 11, `${h2} <h2>`);
ok('post restaurado: FAQPage con 6 preguntas', faq?.mainEntity?.length === 6, `${faq?.mainEntity?.length ?? 0} preguntas`);
ok('post restaurado: fechas', nodoPost?.dateModified?.startsWith('2026-12-22') && nodoPost?.datePublished?.startsWith('2026-05-15'), `publicado ${nodoPost?.datePublished} · modificado ${nodoPost?.dateModified}`);
ok('post restaurado: precio', post.texto.includes('$990,000 COP (ambas plataformas)'));

console.log(filas.join('\n'));
const hayFallos = filas.some((f) => f.startsWith('✘'));
console.log(hayFallos ? '\nHAY FALLOS' : '\nTODO CORRECTO');
if (hayFallos) process.exitCode = 1;
