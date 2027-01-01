# Scripts de Operación y DevOps

Este directorio contiene herramientas para facilitar la gestión del portafolio y su chatbot.

## Sincronización de Variables de Entorno

### Vercel (Hoy)
Para subir tus claves locales a Vercel de forma masiva:
```bash
./scripts/sync-vercel-env.sh
```
*Requiere:* Vercel CLI (`npm i -g vercel`) y haber iniciado sesión (`vercel login`).

### Google Cloud (Futuro)
Si decides migrar a Google Cloud Run o similar:
```bash
./scripts/sync-gcp-env.sh <tu-id-de-proyecto>
```
*Requiere:* gcloud CLI instalado y configurado.

## Seguridad
Nunca subas el archivo `.env.local` a Git. Estos scripts te ayudan a mantener tus claves en la nube de forma segura sin tener que escribirlas una por una en los dashboards.

## Comprobaciones de SEO + GEO

`scripts/seo/` guarda las comprobaciones de la Tanda 1 de SEO + GEO. Solo hacen
peticiones GET, valen contra un build local (`npx next start -p 3111`) o contra
producción, y salen con código 1 si algo falla.

```bash
# Base: robots, sitemap, /llms.txt, comunidad, hreflang y JSON-LD (21 comprobaciones)
node scripts/seo/comprobar-base.mjs https://omarhernandezrey.com

# Identidad «Ingeniero de Software» (31 con carpeta de salida para las imágenes OG).
# Contra producción falla hasta que la rama feat/seo-identidad-ingeniero esté mergeada.
node scripts/seo/comprobar-identidad.mjs http://localhost:3111 /ruta/a/una/carpeta
```

El plan de la tanda está en `docs/specs/seo-geo.md` y su estado en `PROGRESO.md`.

## Banco de la falla 4 (ojos sobre la tablet)

`scripts/robot/ojos-cara/` regenera `__tests__/fixtures/robot/ojos-cara.json`, el
fixture con el que `__tests__/unit/robot/asomar.test.ts` comprueba que los ojos
del robot se ven enteros sobre la tablet con el chat abierto. Sirve
`banco.html` con el three de `node_modules` y el GLB de `public/`, lo abre en
Chrome con Playwright y exporta tres instantes de cada clip de conversación.
Hay que regenerarlo cuando cambie el GLB o sus clips `Tablet_Conversar*`.

```bash
# Playwright no es dependencia del proyecto: se indica dónde está.
PLAYWRIGHT_MODULE=/ruta/a/node_modules/playwright CHROME_PATH=/usr/bin/google-chrome \
  node scripts/robot/ojos-cara/exportar.mjs
```

Al final imprime los px del banco en las tres disposiciones del bloque «el
fixture reproduce el banco» del test; si el GLB cambió, se copian ahí.
