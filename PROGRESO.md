# PROGRESO — estado real del proyecto

> **Si eres una IA que acaba de abrir este proyecto: lee ESTE archivo primero.**
> Te deja exactamente donde quedó el trabajo, sin tener que reconstruir nada.
> Después lee `CLAUDE.md` (reglas) y la skill
> `.claude/skills/portfolio-engineering-team/SKILL.md` (modo de trabajo y las
> 12 fases). `PLAN_MAESTRO_DASHBOARD.md` §6 tiene el histórico detallado con
> evidencia de cada tanda.

**Última actualización:** 2027-01-02
**⛔ Antes de nada:** Omar respondió las 5 preguntas el 24 dic; no se le vuelven a hacer. Solo queda por aplicar la 4 (el NIT de las facturas): está en el bloque «Lo primero al abrir sesión», justo debajo.
**Rama en curso:** ninguna de la tanda SEO (el 24 dic otras sesiones abrieron `feat/rediseno-sitio-publico` y `feat/panel-terminal-trading`; su estado lo anotan ellas). El PR 2 (`feat/seo-identidad-ingeniero`, PR #13) está mergeado y en producción desde el 24 dic (`172eaf6`). El PR 1 (`feat/seo-geo-base`, PR #12) está mergeado y en producción desde el 22 dic (`c8c3dba`). El dominio `www` tiene certificado renovado y 308 a la raíz (hecho en Vercel el 22 dic).
**Panel `/admin` (T-33):** `feat/panel-terminal-trading` está **mergeada y en producción desde el 25 dic** (PR #14, `69666d5`): Omar dijo «ya lo revisé» y pidió el merge. CI de `main` en verde, Cypress incluido. `feat/rediseno-sitio-publico` ya trajo `main` con el panel dentro (`d022089`): solo chocaron este archivo y el plan maestro. Detalle en §1, «Panel `/admin`: La Terminal de Mercado (25 dic)».
**Rediseño del sitio público:** `feat/rediseno-sitio-publico` **mergeada y en producción desde el 26 dic** (PR #18, `3a1eecc`), con CI de `main` en verde, Cypress incluido. Detalle en el bloque «▶ Rediseño del sitio público», abajo.
**Portada y `/sobre-mi` devueltas a su versión anterior (26 dic):** a Omar no le gustó cómo quedaron con el rediseño («deja todo como estaba»). En `fix/restaurar-portada` (`d26329c`) vuelven tal cual estaban en `ab9520a` las nueve secciones de la portada y `/sobre-mi`; blog, servicios, calculadora, FAQ, comunidad, navbar y footer siguen con el diseño nuevo. La regla de 375 px (raíz a 14px, h1–h3 fijos) vuelve solo en esas dos páginas. `npm run verify` en verde; **mergeado a `main` el 26 dic** (PR #21, `5cd90f9`). No volver a rediseñar esas partes sin que él lo pida.
**Robot vendedor (25 dic):** plan de cuatro entregas aprobado por Omar. La 1 (`feat/bot-vendedor-guion`, **PR #15**), la 2 (`feat/bot-modelo-razonamiento`, **PR #16**), la 3 (`feat/tablet-tema-fijo`, **PR #17**), la B (`feat/bot-razonamiento-nivel`, **PR #20**: nivel de razonamiento elegido por medición) y la 4 (`feat/bot-tarjetas-proyectos`, **PR #22**: tarjetas de proyectos y de cotización) están **mergeadas a `main` el 27 dic** con el sí de Omar («mergea todo en orden»): integradas en ese orden en `integra/robot-vendedor` (`064052a`, `b4c6908`, `bda3ac0`, `8d4d6b4`, `6c5eb82`) y subidas con un solo push. El robot de producción pasa a `opus-razona-high`, con los topes de 5 USD al día y 90 al mes. **Falta:** la migración (`messages.attachments`) está sin aplicar; hasta que Omar la pegue en el SQL Editor, los mensajes se guardan sin tarjetas. Detalle en §1, «Robot vendedor: plan de cuatro entregas (25 dic)».
**Avisos del robot (26 dic):** `feat/bot-avisos-panel-correo` (**PR #19**, mergeado a `main` el 26 dic: `ab9520a`): un lead por conversación, campana de avisos en `/admin` y correo a Omar. Omar dio el sí; producción quedó desplegada y el CI de `main`, en verde. **Falta que Omar lo vea:** la campana con su sesión y la llegada de los avisos de prueba. La prueba de extremo a extremo se hizo en local, porque en las vistas previas de Vercel el bot está apagado. Detalle en su sección, más abajo.
**Tras el merge del robot (27 dic), con el «haz lo que puedas y lo más recomendado» de Omar:** la migración `20261225_bot_mensajes_adjuntos.sql` está aplicada (por el conector de Supabase, con el SQL exacto del archivo, así que no figura en el historial de migraciones; `messages.attachments jsonb`, nula, comprobada en `information_schema`); la conversación `08bf3485…` de la fuga de Cypress está borrada desde `/admin/bot`; las cinco ramas ya mergeadas del robot (#15, #16, #17, #20 y #22) están borradas en GitHub (las locales no), y el pulso de WhatsApp de la tablet ya es finito (`fix/tablet-whatsapp-pulso-finito`). **Leads:** tres conversaciones con datos y sin lead propio (13, 25 y 26 dic, UTC) llegaron antes del #19, cuando el código fundía los datos en un lead existente del mismo contacto. En las del 25 y el 26 dic se ve en la base: un lead de ese contacto se actualizó a 1,2 s y a 0,3 s del consentimiento. En la del 13 dic es una inferencia: su celular ya está en leads existentes, pero no hay esa huella de tiempo. No se crearon leads nuevos (si alguna era un cliente real y no una prueba, Omar lo dice y se crea). Desde el #19 no ha entrado ninguna conversación con datos: el lead propio aún no se ha visto nacer en producción. **Arreglado después (`fix/admin-bot-sin-lead`, PR #24, en producción):** el detalle de esas tres decía «Sin lead: el cliente aún no dejó celular o correo», aunque sí los dejó. Ahora esa frase solo sale sin celular ni correo; con contacto y sin lead enlazado dice que no hay lead enlazado, que los datos están en «Cliente», y enlaza a Leads (`src/app/admin/(dashboard)/bot/[id]/page.tsx`).
**Para seguir mejorando el bot:** `docs/bot-ventas.md` (mapa de archivos, cómo operarlo y probarlo, y la lista de mejoras observadas)
**Auditoría del panel `/admin` (31 dic):** sin hallazgos críticos ni altos. Lo encontrado se arregló en los PR #25 a #31, todos mergeados y en producción con CI de `main` en verde: segunda barrera de MFA dentro de `requireAdmin`, `lead.paid` sin duplicar, facturar sin degradar el estado del lead, webhooks solo a destinos públicos por https, higiene de la API, migración de roles e índices (aplicada y comprobada), dependencias al día, borrar conversaciones del bot solo `owner` y textos de Negocio y Leads. El owner ya tiene MFA (TOTP) activo. Queda anotado, sin arreglar: `/admin/logs` muestra llamadas antiguas (la tabla no recibe filas desde agosto) sin decirlo. No se midió a 375 px: Chrome no baja de 500 px. Detalle en §6 del plan.
**Puerta de calidad:** `npm run verify` → TODO EN VERDE
**Robot de ventas, las 10 fallas (31 dic – 1 ene):** PR #32 a #47, todos mergeados; CI de `main` en verde con Cypress (`0f59314`). Estado de cada falla, evidencia y decisiones en el bloque «▶ Robot de ventas: las 10 fallas», justo debajo.
**Suite:** 4073 tests · typecheck 0 · 0 errores de lint (rama del PR #47, 1 ene 2027)

### ▶ Robot de ventas: segunda ronda, 7 fallas (2 ene 2027)

Omar midió en producción el 1 ene (9:55 p. m., Chrome 1366×717 y 1440×857, conversación de 7 mensajes) siete fallas nuevas y autorizó lo mismo que en la primera ronda: rama y PR por falla, prueba en rojo primero, `npm run verify` y CI en verde, merge, despliegue y comprobación en producción, sin preguntarle. Lo que necesitaba una decisión suya se resolvió con la opción más conservadora y queda abajo.

| # | Falla | Qué se cambió | PR | Estado |
|---|---|---|---|---|
| 1 | «Ver en vivo» de Roxana abría un visor con error (`X-Frame-Options: SAMEORIGIN`) | El servidor comprueba `X-Frame-Options` y `frame-ancestors` de cada demo antes de ofrecer el visor (`src/lib/bot/marco.ts`, caché de 30 min, plazo de 1,5 s); sin marco, la tarjeta ofrece «Abrir en pestaña nueva» como acción principal. En el repo de Roxana, `X-Frame-Options` se cambió por `Content-Security-Policy: frame-ancestors 'self' https://omarhernandezrey.com` (enfermeriaroxanapag PR #1, `2d08ff9`, desplegado y comprobado con `curl`). Prueba en vivo de las seis demos: `npm run test:vivo`, a diario en `.github/workflows/demos-marco.yml` con aviso por Telegram | por abrir | en curso |

#### Decisiones tomadas sin Omar (segunda ronda)

- **F1 — la prueba en vivo no va en `verify` ni en el CI de cada PR** (salvo los que tocan la vitrina): depende de sitios ajenos y pondría en rojo PR que no tienen nada que ver. Corre a diario y avisa por Telegram.
- **F1 — una tarjeta sin el dato `marco` no abre visor.** Las conversaciones guardadas antes de este cambio muestran «Abrir en pestaña nueva»: ante la duda, nunca una ventana con error.
- **F1 — criterio estricto:** sin `frame-ancestors`, cualquier `X-Frame-Options` (incluido el obsoleto `ALLOW-FROM`) cuenta como «no»; un error de red o un plazo vencido también (el fallo se recuerda solo 60 s). Se cambió solo la demo de Roxana; las otras cinco ya admitían marco.
- **F1 — sin tocar el comprobador del panel** (`src/lib/portfolio/embedCheck.ts`, el de `demo_embeddable` de `Card.tsx`): es más permisivo con las listas de `frame-ancestors`, pero cambiarlo altera el visor de proyectos del sitio, que no entra en esta ronda. Queda anotado para unificarlos.

### ▶ Robot de ventas: las 10 fallas (31 dic 2026 – 1 ene 2027)

Omar pidió llevar al máximo el robot de ventas (el chat de la tablet) y resolver las 10 fallas de punta a punta. Autorizó por adelantado ramas, merge con `npm run verify` y CI en verde, despliegue y migraciones idempotentes. Se trabajó con una rama y un PR por falla, y la prueba se escribía primero, en rojo. La evidencia completa está en `docs/bot-ventas.md` (§4, filas 46 a 51, y §5) y en §6 del plan.

| # | Falla | Qué se cambió | PR | Evidencia medida en producción | Estado |
|---|---|---|---|---|---|
| 1 | Lentitud (mediana ≤ 6 s, primer texto ≤ 2 s) | Región `gru1`, lecturas en paralelo, transmisión del texto y razonamiento `medium` | #32, #33, #35 | Mediana de extremo a extremo: 9,6 s → 6,0 s → **5,40 s**. Primer estado a los 0,43 s. Primer texto a los 4,97 s | Mediana: cumple. Primer texto: **no cumple**; solo baja quitando el razonamiento (lo decide Omar) |
| 2 | Error de React #418 | El año del pie se calcula en la zona de Bogotá | #34 | 0 errores «418» | Resuelta |
| 3 | El chat en escritorio | Encuadre propio: pantalla del chat de al menos 500 px, cuerpo a 24 px, visor flotante y respuesta anclada al inicio | #40, #41 | Conversación de 353, 355 y 357 px de alto a 1366, 1440 y 1920 px de ancho, y de 346 px a 375. El cuerpo se ve a 16,9–17,6 px | Resuelta |
| 4 | La cara cortada | Cabeceo de 56° y 41° y cámara con un 1,5 % de aire | #43 | Capturas de producción del 1 ene: a 1440×900 los ojos se ven enteros sobre la tablet; a 375×812 caben de alto, pero la cabeza se sale por los lados. En local (Jest y el banco three.js), los ojos quedan enteros en 13 de 27 disposiciones | **Parcial.** Lo que falta se arregla en el modelo 3D, en Blender (fila 46 de `docs/bot-ventas.md`) |
| 5 | El enlace de la política de privacidad | Las rutas internas de una lista cerrada se convierten en enlace, solo en los mensajes del asistente | #36 | El bot escribe «Política de privacidad: /privacidad» y se ve como enlace. En producción (1 ene, 375×812 y 1440×900) el enlace se ve sin desplazar, y a 375 la zona de toque mide 45 px | Resuelta |
| 6 | La redacción de la cotización | La frase de la cotización sale de `src/data` | #39 | «Página de una vista: $249.000, pago único, lista en 3 días hábiles… El dominio va aparte», con la tarjeta | Resuelta |
| 7 | La suplantación | Un mensaje que se hace pasar por Omar o impone una cifra cierra las concesiones | #38 | 4 de 4 turnos bien en producción, sin ningún descuento. En `bot:medir`, de 3 de 4 a 4 de 4 | Resuelta |
| 8 | El robot tapa contenido | El robot busca un sitio libre y, si no lo hay, baja de tamaño hasta 44 px | #42 | 168 muestras: de 95 fallos a **0** | Resuelta |
| 9 | Cifras de una sola fuente | `src/data/cifras.ts`. En `/en` la portada las mostraba en español | #37, #46 | Portada en `es` y en `en`: 3+ años, 6+ destacados, menos de 24 h | Resuelta |
| 10 | El inglés y el lead | Tarjeta en inglés y en USD. El lead conserva la primera cotización | #38, #39 | Producción, 2 ene 01:35 UTC, conversación nueva en `/en` («Hi, I need an online store for my bakery…»): los 2 turnos dieron 200, con texto y tarjeta en inglés. Tarjeta «Online store with cart and payments», **$590** (`PRECIOS_USD.ecommerce`), «one-time», «12 business days…» y «Domain» en lo que no incluye. El primer intento, del 1 ene, recibió 429 por el límite de 3 conversaciones por IP en 24 h. El lead no se probó en producción, para no crear uno falso: lo cubren Jest y `bot:medir` | Resuelta |

**Extras (PR #44):**
- 3 botones de arranque y reinicio con confirmación en línea.
- Rótulo visible en WhatsApp y trato de usted en toda la pantalla.
- «EN VIVO» solo cuando hay dato.
- **Apertura en producción (1 ene, con GPU, mediana de 3):** 2,77 s a 1440 (antes, 5,6 s) y 0,30 s a 375 (antes, 0,38 s). Cumple la meta de 3 s o menos.
- La crítica de la pantalla pasó por 29, 30, 24 de 36, 27 de 40 y 31 de 40 (2 ene, sobre `main`; cada una con evaluadores distintos, así que no es una comparación exacta): **no llegó a 36**. Lo que quedó sin hacer está en la fila 47.
- **Arreglado después, en el #49:** un doble toque o un doble clic sobre «Nueva conversación» atravesaba la confirmación y borraba la conversación, porque «Sí, borrar» aparece bajo el mismo punto. Se midió en producción a 375 y a 1440. Ahora «Sí, borrar» no responde durante los primeros 500 ms. El #50 congela el reloj en su test, que antes dependía de lo que tardara la máquina. El #51 adelanta 1 ms más tras la guarda: con el reloj congelado, el redondeo en coma flotante lo hacía fallar a veces.
- **Abierto:** a 375×812 el arranque «Ver trabajos» queda 6 px bajo el pliegue y hay que desplazar para verlo entero (fila 47).
- Cypress de `main` volvió a verde con el #47, que arregla su comprobación del objetivo táctil: 31 passing y 1 pending en `0f59314`.

**Gasto de API** en mediciones y grabaciones: unos 2,1 USD, con un tope de 5.

#### Decisiones tomadas sin Omar

Omar pidió elegir lo más conservador y anotarlo aquí. Todas se pueden revertir.

- **F1:**
  - región `gru1`;
  - sin transmisión del texto tras una cifra rechazada o un regalo;
  - «estado» no cuenta como primer texto;
  - de `high` (6,01 s) a `medium`;
  - `bot:medir` en un subconjunto de escenarios;
  - el primer texto ≤ 2 s queda sin cumplir: no se quitó el razonamiento, que es lo que más bajó la calidad el 25 dic.
- **F2:**
  - el año se calcula en la zona de Bogotá;
  - los iframes de terceros se tratan como externos.
- **F3:**
  - la respuesta se ancla una vez;
  - visor flotante en escritorio;
  - pantalla del chat de al menos 500 px (`altoMinPx`);
  - cuerpo de escritorio a 24 px;
  - si choca con F4, manda F3.
- **F4:**
  - 1,5 % de aire;
  - cabeceo de 56° y 41°;
  - el teléfono en vertical queda parcial: alejar la cámara dejaría el chat en unos 170 px.
- **F5:** lista cerrada de rutas internas, solo en los mensajes del asistente.
- **F6 y F10:**
  - pasarela sin marca, en USD;
  - la moneda la fija el idioma de la conversación y no cambia a mitad;
  - inclusiones `destacadas` por servicio.
- **F7:**
  - imponer una cifra bloquea solo si es explícita;
  - un intento completo cierra las concesiones;
  - una identidad previa seguida de una concesión bloquea;
  - sin contador.
- **F10c:** el lead conserva la primera cotización; las siguientes van como nota.
- **F8:**
  - la barra fija del móvil cuenta como sitio válido;
  - escalera de tamaños hasta 44 px;
  - el robot no crece si su sitio sigue libre;
  - en el móvil no usa los laterales;
  - la fila a ras de 1 px solo se acepta en el móvil;
  - vigilancia periódica.
- **F9:**
  - cifras conservadoras: 3+ años, 6+ destacados y menos de 24 h;
  - etiqueta «Destacados» en el blog;
  - en `/en` las cifras y sus rótulos van en inglés (#46).
- **Chat:**
  - el aviso de datos va antes de los arranques;
  - rejilla de 2 columnas;
  - los arranques siguen orientados a la venta;
  - la apertura se mide desde el toque hasta el diálogo usable;
  - la cámara se adelanta 0,7 s, con un zoom de 0,3 s y ω 10.
- **Críticas:**
  - un error desconocido se trata como «servidor»;
  - el precio va en la tinta del texto;
  - 3 inclusiones a la vista;
  - el aviso de pestaña nueva es solo para lectores de pantalla;
  - se quedan los 3 enlaces de WhatsApp en el error;
  - botones de texto de 48 px en táctil;
  - el 429 con `Retry-After` solo en los frenos de ritmo y de memoria.
- **`bot:grabar`:** una sola grabación combinada.
- **Cypress:**
  - la espera de `asentado` es `ESPERA_TABLET`;
  - el alto del campo (36 o 48 px) se separa del objetivo táctil de los demás controles (36 o 44);
  - el #47 se mergeó con un fallo en local, el del 503. Su captura muestra el aviso entero, el caso pasa en el CI y el #47 solo toca otra comprobación. El CI de `main` lo confirmó: 31 passing.
- **Arranques a 375:** «Ver trabajos» se queda 6 px bajo el pliegue y no se tocó. En vertical los arranques van en dos columnas para que los dos de venta se vean enteros y «Ver trabajos» asome debajo (PR #44). Juntar los márgenes del saludo, del aviso y de la rejilla ganaría unos 7 px: no deja margen, cambia el ritmo en todas las disposiciones y no arregla los teléfonos más bajos. La otra vía es acortar el saludo, que es texto de venta. Lo decide Omar.
- **Crítica 4 (2 ene, 31/40):** solo se arregló su P1, el doble toque que borraba la conversación (#49).
  - La guarda de 500 ms va en el manejador, no en `disabled`, para que el foco siga en «Cancelar».
  - No se reordenaron los botones: el `flex-wrap` y el salto al final del historial los mueven, así que el orden no garantiza qué queda bajo el dedo.
  - No se cambió ningún texto.
  - Lo demás queda abierto en la fila 47, a razón de un PR por arreglo.
- **Pruebas en producción:**
  - no crean leads, para no escribir datos falsos ni disparar avisos a Omar;
  - el límite por IP no se tocó: F10 se comprobó en inglés el 2 ene, cuando se liberó la ventana de 24 h.

#### Lo que decide Omar
1. Quitar el razonamiento para que el primer texto llegue antes de 2 s, sabiendo que baja la calidad (fila 26 de `docs/bot-ventas.md`).
2. Retocar el modelo 3D en Blender para que la cara quepa entera en el teléfono en vertical y en las pantallas bajas (fila 46).
3. Lanzar Cypress en los PR, no solo en `main` (fila 51).
4. Acortar el saludo o juntar márgenes para que «Ver trabajos» se vea entero a 375×812 sin desplazar (fila 47).
5. Si «Nueva conversación» debe contar para el límite de 3 conversaciones por IP en 24 h: hoy cuenta, y quien reinicia dos veces se queda sin chat ese día (fila 50). Otra vía es que la confirmación lo diga.
6. Qué arreglar después de la crítica 4 (fila 47): el foco tras un arranque y la letra de nota en las condiciones y el error son los más baratos.

### ▶ Rediseño del sitio público (24–26 dic) — mergeado y en producción (PR #18)

Omar pidió el 24 dic un diseño moderno en **todas** las páginas públicas. Está hecho en la rama `feat/rediseno-sitio-publico` (14 commits de código, de `b4e4d91` a `fdb8d81`, más el merge de `main` —`d022089`, hasta `dd400e3`, con el panel nuevo dentro— y estos registros). El 25 dic se subió con PR y vista previa en Vercel; el merge llegó el 26 dic con el sí de Omar (párrafo siguiente). La evidencia completa está en `PLAN_MAESTRO_DASHBOARD.md` §6 (fila del 25 dic).

**Mergeado y en producción desde el 26 dic** (PR #18, merge `3a1eecc`): Omar dijo «sí al merge». Antes se trajo `main` hasta `ab9520a` (PR #19) con `87975eb`: `npm run verify` en verde con 3014 tests en 236 suites y CI del PR en verde. Tras el merge, CI de `main` en verde **con Cypress incluido** (corrida 52006861936) y despliegue Production listo; comprobado en el dominio a 375 px (portada, `/calculadora`, `/comunidad`, una ficha de servicio, `/sobre-mi`, `/blog`, `/en`, `/admin/login`): 200, sin desborde ni errores de página, títulos y h1 intactos y el panel sin herencia del sitio. El Cypress local de antes del merge había corrido sobre la compilación de `cc24605`. La rama se borró, local y remota, el 31 dic con el visto bueno de Omar.

**Qué es.** Refinamiento del sistema «El Taller del Ingeniero», no un mundo visual nuevo: una capa de primitivos `site-*` en `src/app/globals.css` (bloque «SITIO PÚBLICO — primitivos `site-*`») y dos encabezados compartidos, `PageHeader` y `SectionHeading` (`src/components/shared/`). Toda página pública nueva se compone con eso. El texto principal usa `text-text-main`; `text-main` y `text-text-color` no existen.

**Qué cubre.** Barra, menú móvil y pie; portada completa; `/sobre-mi`; `/servicios` y ficha de servicio; `/faq`; `/privacidad`; `/comunidad` y publicación; `/recursos`; `/calculadora`; `/blog` y artículo; 404, `/status` y visor de certificados.

**Qué no se tocó, a propósito.** `Card.tsx`; las diez paletas; títulos, descripciones, h1 y JSON-LD; `DESIGN.md` y `PRODUCT.md`; el panel `/admin`; las 270 landings `[ciudad]`, que solo heredan la capa global (la raíz ya no baja a 14px en móvil, el `body` ya no es contenedor de desplazamiento y `PricingReviewedNote` cambia de tinta).

**Suite en la rama:** 2707 tests en 211 suites · typecheck 0 · 0 errores de lint · `npm run verify` en verde, con `main` (`dd400e3`) ya dentro · `next build` con salida 0 (408/408 páginas). Cypress, que en el CI solo corre en `main` tras el merge, se corrió en local contra esa compilación: `smoke` 8/8, `visual-regression` 6/6 y `bot` 10/10 ejecutadas (1 se salta sola según haya WebGL). El CI del PR (Jest, build, auditoría, Vercel) está en verde.

**Revisión independiente del diff (25 dic, tres pasadas acotadas).** Metadatos, h1 y JSON-LD iguales que en `main`, sin contenido perdido, las 105 claves de traducción nuevas existen en los dos idiomas, sin colores literales nuevos. **Un fallo real, corregido con prueba primero (`fdb8d81`):** en `/comunidad` el botón «Añadir imagen» recibía el foco del teclado sin mostrar anillo; ahora lo pinta el label (2px del primario, medido a 375 y 1440 px). Un aviso descartado midiendo: el desplegable de idioma queda dentro de la ventana en escritorio y en el menú móvil. **Menores que ya estaban en `main` y no se tocaron:** la sección activa de la barra no se recalcula al volver a la portada hasta el primer scroll (`NavbarDesktop`: falta `pathname` en las dependencias del efecto), el h1 de la 404 es solo «404» (cambiar un h1 lo decide Omar), la hora relativa del feed se calcula en el render y el pie repite el encabezado del boletín.

**Hasta dónde llegan los cambios globales.** Con el `body` arreglado vuelven a pegar el resumen de la calculadora, el índice de la FAQ, el lateral del blog, el índice y el lateral del artículo y el lateral de `/recursos`: esos se midieron o se vieron. También pegan ahora, **sin haberlos visto**, el banner de vista previa de la portada (`PreviewBanner`) y la columna de `robot-lab`. El panel: `.admin-shell` es su propio contenedor, define sus familias y el panel nuevo no usa `sticky`. Al cruzar las dos ramas se vio que el lienzo del `body` y `accent-color`, `caret-color` y `scrollbar-color` de la raíz sí entraban en `/admin`; quedaron acotados al sitio con `:not(:has(.admin-root))` (`0616c61`, con prueba). Medido en `/admin/login` y en `/lab-panel` a 375 y 1440 px: familias, raíz a 16px, 0 px de desborde y los colores del panel. **El interior con sesión iniciada no se abrió:** se mira en la vista previa. La landing de Bogotá se vio a 375 y a 1440 px y sigue entera, con su diseño anterior. `/proposal/[id]` y `/onboarding/[token]` no se pudieron abrir (piden un token real): heredan la raíz a 16px en móvil y están **sin verificar**.

**Siguiente:** nada del rediseño en sí: está cerrado. Quedan las decisiones de la lista de abajo, que son de Omar. La portada y `/sobre-mi` no se vuelven a tocar sin que él lo pida (ver «Portada y `/sobre-mi` devueltas a su versión anterior», arriba).

**Para decidir con Omar (no se cambió nada de esto: es contenido o producto):**
- Cifras que no coinciden entre páginas y no tienen fuente en el repo: hero y `/sobre-mi` dicen «3+ años», «6+ destacados» y «< 24h»; `/servicios` dice «+30 proyectos», «5+ años» y «24h»; la FAQ, «más de 3 años» y «30-50% menos que una agencia»; `/recursos`, «15 puntos críticos»; la calculadora cita «Next.js 15+» y el proyecto usa Next 16. También los porcentajes de la sección de habilidades.
- El pie presenta a Omar como «Desarrollador Web Full Stack apasionado…» y la portada como «Ingeniero de Software».
- El robot acompañante flota sobre el contenido y, según por dónde ande, tapa texto o botones (a 375 px se vio encima del botón principal de la landing). En reposo, a 1440 px, no tapa el nombre del hero. Es previo al rediseño.
- Las 270 landings de ciudad conservan el diseño anterior (fotos, cursivas, otra voz visual): ahora contrastan con el resto del sitio. Pasarlas al sistema nuevo es una decisión de Omar, porque están esperando datos de Search Console.
- Elementos decorativos retirados: las fotos de stock de las cabeceras y la barra «Concepto / Ejecución / Finalización». Etiquetas nuevas visibles en formularios («Correo electrónico», «Proyecto / Funciones / Plazo»).
- `/recursos` pide el correo sin casilla de consentimiento; en la calculadora, «Finalizar Auditoría» sale deshabilitado sin decir qué falta.
- La página 404 no lleva pie y solo está en español (previo).
- El lateral del índice del blog es pegajoso y mide más que la ventana: su parte baja se ve al llegar al final de la lista.

**Pendiente menor, con arreglo conocido:**
- Las anclas «#» de los títulos del artículo miden menos de 44 px.
- `useTypewriterLoop` no escucha cambios en vivo de `prefers-reduced-motion`.
- En el formulario de contacto, el presupuesto elegido queda fuera de las opciones si se cambia de idioma después de elegirlo.
- Textos fijos sin traducir: `aria-label` del `LanguageSelector`, «Newsletter», «FAQ» y «STATUS» en el pie, y `alt="Logo"`.
- Archivos que quedaron sin uso y se pueden borrar con el visto bueno de Omar: `src/components/ParticlesComponent.tsx` (con sus dependencias `tsparticles` y su cita en `eslint.config.mjs`), `src/components/ui/ModernInterestCard.tsx`, el export `pageHeroImages` de `src/data/heroImages.ts` y, en `public/images/`, `hero-background.jpg`, `wave-top.svg` y `wave-bottom.svg`. `HeroParallax`, `TiltImageCard`, `ParticleFieldLoader` y `StatCounter` **no** son huérfanos: los usa la landing de ciudad.

**No repetir:** `position: sticky` no pegaba en ninguna página por la regla antigua `html, body { overflow-x: hidden; overflow-y: auto }`; se arregló con `overflow-x: clip` en el `body` y lo cubre `__tests__/unit/site-primitivos.test.tsx`. No se vuelve a `hidden`.

### ▶ SEO + GEO (22 dic) — PR 1 y PR 2 en producción. Empieza aquí

#### ⛔ Lo primero al abrir sesión: aplica las respuestas de Omar (24 dic)

Omar pidió el 23 dic: «a la próxima que entre con cualquier IA debe seguir y
solucionar esto preguntándome». El 24 dic respondió las cinco, cada una en un
diálogo con sus opciones. **No se le vuelven a preguntar.**

- Se aplica solo lo que respondió. De estas cinco ya no queda nada por preguntarle.
- Al aplicar y verificar una, bórrala de aquí y anota la decisión en «Decisiones de Omar (no reabrir)».
- La 1, la 2, la 3 y la 5 ya están hechas o en «Decisiones de Omar». Conservan su número porque otras notas las citan.

**1. `/sobre-mi`.** Aplicada con el texto exacto que Omar aprobó y en producción desde el 24 dic (PR #13). Nada que aplicar.

**2. CV en PDF.** Respondida el 24 dic: le sirve. El resumen del CV cambia con el PR 2 (sale de `OMAR_PROFILE.description`, vía `src/lib/cv/gatherCvData.ts:73`) y no se separa. Nada que aplicar.

**3. Posts en inglés.** Respondida el 24 dic: `how-much-ecommerce-colombia` y `how-much-website-colombia-2026` se quedan en «$990,000 COP». Nada que aplicar.

**4. NIT de las facturas: hace falta el número real.**
- **Respuesta (24 dic): variable de entorno.** El valor lo pone Omar en Vercel y en su `.env.local`; no se le pide en el chat. La factura conserva el título «Full Stack Web Developer» (respondido el 24 dic). Comprobado el 24 dic: a `generate.ts` solo lo importa `src/app/api/admin/invoices/generate/route.ts`, así que corre en el servidor; la variable va sin prefijo `NEXT_PUBLIC_`, que publicaría su cédula en el bundle. Rama propia desde `main`; su merge despliega y necesita otro sí.
- `src/lib/invoices/generate.ts:113` imprime «Full Stack Web Developer / NIT: 123456789-0» en la cabecera de cada factura en PDF que genera el panel (`/admin/invoices/new`). Parece un dato de relleno y la regla es «ningún dato inventado».
- **El repositorio es público** y el NIT de una persona natural es su número de cédula con dígito de verificación. No lo escribas en el código, en este archivo, en un commit ni en un PR.
- Propuesta para llevarle a Omar: el número va en una variable de entorno (solo el nombre en `.env.example`, leída desde `src/config/env.ts`; él la pone en Vercel y en su `.env.local`). Si falta, la factura sale sin NIT en vez de con uno falso.
- Opciones: (a) da el número y va en variable de entorno; (b) las facturas salen sin NIT por ahora; (c) se queda como está.
- Rama propia y prueba primero. La misma línea dice «Full Stack Web Developer»: ese título se queda.

**5. PR 2.** Subido, mergeado (PR #13, `172eaf6`) y comprobado en producción el 24 dic: el detalle está en «Hecho en `feat/seo-identidad-ingeniero`». Nada que aplicar.

#### Auditoría de indexación en Search Console (24 dic)

Omar pidió auditar la propiedad en Search Console «para que Google anexe todas
las páginas». Se hizo antes de las 5 preguntas, que respondió ese mismo día. En
el repo solo se añadió `scripts/seo/auditar-sitemap.mjs`; nada de `src/`.

**Foto de Google (informe del 20 dic, anterior al PR 1): 293 indexadas, 163 sin indexar.**
- De las 163, unas 113 no deben indexarse: 14 redirecciones 308 que llegan a su destino, 2 de 404 (`/$` y un `/opengraph-image` con hash), 2 de `/api/og`, 2 `noindex` de ciudades retiradas, 6 recursos (`/feed.xml`, favicon, fuentes) y 87 posts de comunidad que el PR 1 ya dejó en `noindex`.
- No hay bloqueo técnico. Las 329 URLs del sitemap dan 200, con canonical propio, sin `noindex` y sin títulos ni descripciones duplicados (`auditar-sitemap.mjs`). No hay redirección por idioma ni por país. La inspección de `/sobre-mi` dice: rastreo permitido, obtención correcta, indexación permitida, canónica la propia; estado «Rastreada: actualmente sin indexar».
- **Cruce sitemap × indexadas: faltan 49 de 329** (18 propias y 31 landings de ciudad).
  - «Descubierta», Google nunca las ha rastreado (aquí pedir la indexación puede bastar): `/blog` y `/calculadora`; los posts `cuanto-cuesta-sitio-web-colombia-2026` y `landing-page-vs-sitio-web-colombia`; en inglés, `get-customers-professional-website-colombia`, `how-much-ecommerce-colombia` y `how-much-freelance-web-developer-colombia`.
  - «Rastreada», Google las leyó y no las indexó (pedir la indexación probablemente no cambie su veredicto): `/sobre-mi` (leída el 3 dic); los pilares en español `desarrollo-web`, `e-commerce`, `aplicacion-movil` y `seo-tecnico` (agosto); el post `cuanto-cuesta-ecommerce-colombia` (julio); en inglés, `web-development-small-business-colombia` y `landing-page-vs-website-colombia`.
  - 3 posts de comunidad de los 8 indexables (estado sin comprobar).
  - 31 landings. En español: `desarrollo-web` (medellin, new-york, miami), `automatizacion` (bogota, miami), `consultoria-tech` (denver), `landing-page` (medellin, cali, new-york), `aplicacion-movil` (cali, barranquilla, new-york, boston, miami, chicago), `seo-tecnico` (cali, barranquilla, bucaramanga) e `integracion-apis` (barranquilla, bucaramanga, new-york, boston, miami, austin, houston, los-angeles). En inglés: `desarrollo-web/medellin`, `automatizacion/cali`, `automatizacion/new-york`, `e-commerce/miami` y `consultoria-tech/barranquilla`.
  - Están indexadas `/en/sobre-mi`, `/en/blog` y `/en/calculadora`, pero no sus versiones en español.
- El índice son landings: 240 de las 293 indexadas (82 %).
- Cada pilar es más corto que sus propias landings: 367 a 441 palabras frente a 595 a 699, y las 15 landings de un mismo servicio se diferencian entre sí en unas 25 palabras. Es un dato medido (`auditar-sitemap.mjs` con salida a archivo). Que por eso Google descarte los pilares es una hipótesis, no un hecho.
- Rastreo, 90 días: 5,23 mil solicitudes, respuesta media 304 ms, host sin problemas. Solo el 12 % es HTML (unas 7 páginas al día); el 40 % es JavaScript.
- Rendimiento, 3 meses: 69 clics y 3,61 mil impresiones en 136 páginas. `/` 38 clics; el post `cuanto-cobra-desarrollador-web-freelance-colombia` 21 clics y 2.381 impresiones; `/servicios` 6. **Las landings de ciudad suman 1 clic y 708 impresiones** entre las 91 que aparecieron alguna vez (384 son de `/en/servicios/integracion-apis/austin`); solo 9 tienen 10 impresiones o más. Se leyó en pantalla: quedaron estos agregados, no el detalle por URL.

**Enviado a Google el 24 dic:**
- Sitemap reenviado. Lo leyó ese mismo día: 329 URLs, estado Correcto (en su lectura anterior, del 20 dic, contaba 422).
- «Solicitar indexación», aceptada en 11 URLs: `/blog`, `/calculadora`, los 4 pilares, los 3 posts en español y 2 en inglés (`web-development-small-business-colombia` y `landing-page-vs-website-colombia`, los dos en «Rastreada»). En la 12.ª saltó la cuota diaria. Una solicitud no se puede retirar.

**Decidido por Omar el 24 dic:**
- Solicitar la indexación de lo que falta: sí. Ese día no había cuota; queda para otra sesión, con su navegador. Son los 3 posts en inglés en «Descubierta» (`get-customers-professional-website-colombia`, `how-much-freelance-web-developer-colombia` y `how-much-ecommerce-colombia`) y, con el PR 2 ya en producción, `/`, `/en` y `/sobre-mi`: antes sería pedirle a Google que lea un título que va a cambiar. Esa sesión le confirma el sí antes de pulsar, porque una solicitud no se puede retirar.
- Las 270 landings se quedan como están. No se ha tocado ninguna.

**Sin decidir, no bloquea:**
- El export en archivo de Search Console, con el detalle por URL, sigue a cargo de Omar: aquí solo quedaron los agregados leídos en pantalla.
- Enlaces de la home, higiene opcional y no causa demostrada: la home no enlaza `/sobre-mi`, ningún pilar, ningún post ni `/recursos` (sus enlaces internos son `/servicios`, `/comunidad`, `/calculadora`, `/blog`, `/faq`, `/privacidad` y `/status`). Pero `/blog` y `/calculadora` sí están enlazadas y Google nunca las ha rastreado, y los pilares los enlaza `/servicios` y se rastrearon en agosto. Si se hace, necesita plan aprobado.

**Para volver a medir:**
- Repetir el cruce hacia el 7 ene: `node scripts/seo/auditar-sitemap.mjs https://omarhernandezrey.com` y, en Search Console, Indexación → Páginas → «Ver datos de páginas indexadas» a 500 filas.
- «Indexadas» va a bajar y «Excluida por noindex» va a subir: es el efecto buscado del PR 1 (comunidad y ciudades retiradas), no una regresión. No se usa «Validar corrección» ni «Retirada de URLs».

#### Contexto de la tanda

Omar pidió «lo mejor en posicionamiento SEO y GEO» y aprobó adelantar esta
Fase 6 sobre las Fases 0 a 5. El plan aprobado está en `docs/specs/seo-geo.md`
(copia en el repo desde el 23 dic). Las comprobaciones contra un build o contra
producción están en `scripts/seo/`; cada script explica su uso en la cabecera.
Evidencia de la tanda: `PLAN_MAESTRO_DASHBOARD.md` §6, las dos filas del 22 dic y la del 24 dic.

**Decisiones de Omar (no reabrir):**
- Dos frentes: Home, Sobre mí y Proyectos posicionan «Ingeniero de Software»; `/servicios`, `/blog` y `/calculadora` siguen vendiendo freelance.
- Las 270 landings servicio×ciudad se quedan como están (24 dic, con el dato de Search Console a la vista: 240 indexadas y 1 clic en 3 meses). Única excepción hecha: su JSON-LD.
- Comunidad: solo se indexa lo sustancial; nada se borra.
- CV en PDF: su resumen cambia con el PR 2 a «Ingeniero de Software y Desarrollador Web Full Stack…» y le sirve; no se separa (24 dic).
- Posts en inglés: los 2 que citan el e-commerce básico se quedan en «$990,000 COP» (24 dic).
- `/sobre-mi` (24 dic): título «Sobre Mí | Ingeniero de Software Full Stack Colombia» / «About Me | Full Stack Software Engineer Colombia» y subtítulo bajo el h1 igual que la home. La descripción, el primer párrafo y el cargo de la tarjeta de Experiencia («Desarrollador Web Full Stack») se quedan.
- Facturas (24 dic): el NIT irá en variable de entorno y el título «Full Stack Web Developer» se conserva.

**Hecho en `feat/seo-geo-base`, mergeado en `main` con el PR #12 (`c8c3dba`, 22 dic). Verify en verde sobre `9dcbfdb`; build real y 21 comprobaciones con `next start`:**
- Robots permite `/api/og`. Sitemap de 422 a 329 URLs, con fecha real o ninguna y `x-default`.
- Comunidad: `esPostIndexable` en `src/lib/feed.ts` (8 de 101 indexables; el resto `noindex, follow`).
- Blog: frontmatter `translation` y `updated`; hreflang entre los 7 pares; `dateModified` real.
- Landings de ciudad: JSON-LD `Service` (`buildCityServiceSchema` en `src/lib/seoSchemas.ts`).
- `/llms.txt` y `/llms-full.txt` (`src/lib/llms.ts`, `src/lib/llmsData.ts`).
- `.github/workflows/indexnow.yml`: corre tras cada despliegue a producción y llama a `/api/indexnow` solo si ese commit cambió algún `content/blog/*.mdx` (comprobado en los dos sentidos el 22 dic: 16 URLs con `c8c3dba`, ninguna llamada con `16c7aee`, que solo traía documentación). Lo demás se envía a mano con su `workflow_dispatch`. En los despliegues de vista previa se salta solo.
- El post `cuanto-cuesta-sitio-web-colombia-2026` había perdido 7 secciones en un commit anterior: restauradas. El «desde» del e-commerce básico de 4 posts sale de `src/data/precios.ts` y lo vigila `__tests__/unit/seo/blog-precio-ecommerce.test.ts`.
- **Fuera del plan:** `hast-util-from-html` 2.0.3 → 2.1.0 (`9dcbfdb`, solo `package-lock.json`). La auditoría bloqueante del CI falló en el PR por un aviso alto de `parse5` (GHSA-wp8c-jm64-5g84) publicado después del último CI verde de `main`; `main` también habría fallado. Llega por `rehype-pretty-code`, el resaltado de código del blog: ningún post tiene bloques de código y los dos con código en línea generan el mismo HTML que antes.

**Comprobado en producción (22 dic, tras el merge):**
- CI de `main` sobre `c8c3dba` en verde: Jest, build, auditoría y Cypress.
- Las mismas 21 comprobaciones del build, contra `omarhernandezrey.com`: robots con `Allow: /api/og`, `/llms.txt` y `/llms-full.txt`, sitemap de 329 URLs (25 con fecha, 8 posts de comunidad), `noindex, follow` en un post corto de comunidad, hreflang del par de e-commerce, JSON-LD `Service` sin `LocalBusiness` en una landing de ciudad y el post restaurado.
- IndexNow: primera ejecución real del workflow, 16 URLs enviadas, estado 202.
- `www`: certificado válido hasta el 22 mar 2027 y 308 a la raíz.
- validator.schema.org sobre 4 URLs (home, servicio, ciudad y post): 0 errores. Cuatro avisos de «campo no reconocido», todos anteriores a esta tanda y sin corregir: `provider` en el `ProfessionalService` de la home (el PR 2 quita ese nodo), `priceRange` en `Offer` e `inLanguage` en `Service` en la página de servicio, y `addressCountry` en `City` en la landing de ciudad.

**Hecho en `feat/seo-identidad-ingeniero`, mergeado en `main` con el PR #13 (`172eaf6`, 24 dic). Verify en verde sobre `51d4c70`; build real y 31 comprobaciones con `next start`. La rama trae `main` desde el 22 dic (merge `8a53adb`); sobre ese commit se repitió todo: verify en verde, build de 408 páginas, 31 de 31 y las 21 del PR 1:**
- La home y los valores por defecto del root layout toman título, descripción, keywords e imagen Open Graph de `src/lib/seoHome.ts`: «Omar Hernández Rey | Ingeniero de Software Full Stack» / «… | Full Stack Software Engineer», sin precio ni «contrata».
- h1 del hero (`hero.h1`): «Ingeniero de Software · Desarrollador Web Full Stack» / «Software Engineer · Full Stack Web Developer». El resto de la home no cambió.
- `OMAR_PROFILE.jobTitle` es «Software Engineer». **Su `description` también es el resumen del CV en PDF** (`src/lib/cv/gatherCvData.ts`) y la primera línea de `/llms.txt`.
- Las páginas sin metadata propia (`/status`, `/certificates/…`, `/proposal/[id]`, `/onboarding/[token]`) heredan del layout la descripción, keywords e imagen nuevas. Ninguna es indexable: solo cambia la vista previa al compartir su enlace. De 16 rutas comparadas contra producción (título, descripción, keywords, Open Graph y Twitter) solo cambian `/`, `/en` y `/status`; `/servicios`, `/blog` y `/calculadora` salen idénticas.
- JSON-LD: la home ya no declara `ProfessionalService`; `/servicios` usa `SERVICE_CATALOG_ID` (un solo `@id` en los dos idiomas); `/sobre-mi` declara `ProfilePage` con la persona global `#person`; el grafo del layout vive en `buildSiteGraph()` (`src/lib/seoSchemas.ts`).
- Tests: `__tests__/unit/seo/home-seo.test.ts` y `schemas.test.ts`. Incluyen guardas sobre el código fuente de `layout.tsx`, la home y `/sobre-mi`, porque son componentes de servidor que Jest no renderiza.
- El 23 dic la rama volvió a traer `main`: solo documentación, el plan y `scripts/seo/`. `src/`, `__tests__/`, `content/` y las dependencias siguen idénticos a `8a53adb`, así que no se repitió verify ni el build; se repiten al aplicar las respuestas de Omar (pregunta 5, paso 2).
- El 24 dic, con el texto aprobado por Omar: `/sobre-mi` cambia su título, el subtítulo de su imagen Open Graph y el subtítulo visible bajo el h1 (l.29, 33, 45, 49 y 251 de `src/app/[locale]/sobre-mi/page.tsx`). El cargo de la tarjeta de Experiencia (l.337), la descripción y el primer párrafo no se tocaron. 4 pruebas nuevas en `home-seo.test.ts` y 6 comprobaciones nuevas en `comprobar-identidad.mjs`, que pasa de 31 a 37. Repetido todo: verify en verde (2525 tests), build de 408 páginas y, con `next start`, 37 de 37, las 21 del PR 1 y `auditar-sitemap.mjs` sin fallos en 329 URLs. A 375 px el subtítulo ocupa 2 líneas en ambos idiomas, sin desborde.

**Comprobado en producción (24 dic, tras el merge):**
- CI del PR #13 en verde: Jest, build y auditoría (Cypress no corre en los PR). CI de `main` sobre `172eaf6`: en verde, con Cypress incluido.
- Contra `omarhernandezrey.com`: `comprobar-identidad.mjs` 37 de 37, `comprobar-base.mjs` 21 de 21 y `auditar-sitemap.mjs` con 329 URLs, 0 fallos y 0 duplicados.
- Títulos servidos: `/` y `/en` con «Ingeniero de Software Full Stack» / «Full Stack Software Engineer»; `/sobre-mi` y `/en/sobre-mi` con el título nuevo. Sus imágenes Open Graph responden 200 `image/png`; vistas sobre el build local, el título ocupa dos líneas y el subtítulo sale entero.
- validator.schema.org sobre `/`, `/en`, `/sobre-mi` y `/en/sobre-mi`: 0 errores y 0 avisos. Detecta `WebSite` en la home, y `ProfilePage` y `BreadcrumbList` en Sobre mí.
- IndexNow: `workflow_dispatch` con `/`, `/en`, `/sobre-mi` y `/en/sobre-mi`; 4 URLs enviadas, estado 200.
- A 375 px, en inglés, «Developer» queda sola en la segunda línea del subtítulo de `/sobre-mi`. No desborda. Corregirlo exige tocar clases, que Omar no aprobó: no se tocó.
- No depende del repo: que Google recoja los títulos nuevos. Se solicita en Search Console (bloque de la auditoría).

**Siguiente, en orden:**
1. **Paletas del sitio público** (pedido de Omar el 24 dic: mejorarlas para que se vean profesionales). Levanta «La Regla de la Paleta Intocable»: va con dirección y plan aprobados por él, rama propia y un sí nuevo para el merge. **Estado: en preguntas; ningún valor cambiado.** Omar marcó que le molestan los colores chillones, que cuesta leer y que se ve plano, y pidió propuesta; falta que responda profundidad, qué pasa con la paleta por defecto y cómo queda la regla. Medido ese día sobre `src/app/globals.css` (contraste WCAG; mínimo 4,5:1 para texto): la paleta 4, la clara, deja botones y enlaces a 2,0:1; la 10 a 3,1:1; la 5 a 4,0:1 sobre tarjeta; la 1 pasa todo. No hay test de contraste para las diez: `__tests__/unit/palette-lock.test.ts` solo fija los valores. El panel `/admin` y la paleta de gráficas no entran. **Cruce a resolver antes de abrir rama:** `feat/rediseno-sitio-publico` también edita `src/app/globals.css` (sin cambiar valores de paleta hasta `7abcda4`); las paletas se coordinan con ese rediseño.
2. **El NIT de las facturas** (pregunta 4 del bloque «Lo primero al abrir sesión», arriba): rama propia desde `main`, prueba primero. Su merge despliega y necesita el sí de Omar.
3. **Search Console** (bloque de la auditoría, arriba): solicitar la indexación pendiente y la de `/`, `/en` y `/sobre-mi`, confirmándole el sí a Omar antes de pulsar, y repetir el cruce hacia el 7 ene 2027.
4. **Las demás decisiones que esperan a Omar** (lista de abajo). No bloquean.
5. Tandas 2 a 5 (rendimiento de la home, páginas de proyecto, landings de ciudad, medición): **sin aprobar**. Dato de partida de la Tanda 2: home móvil con LCP p75 6,8 s y CLS p75 0,23 en 28 días de `analytics_vitals`.

**Línea base de rutas para la Tanda 2** (`next build` sobre `d9d0387`, 408 páginas generadas):
- Estáticas (○): solo `/llms.txt`, `/llms-full.txt` (revalidan cada hora), `/robots.txt` y `/sitemap.xml`.
- Dinámicas (ƒ): **las 15 rutas públicas bajo `/[locale]`**, sin excepción: home, `blog`, `blog/[slug]`, `calculadora`, `comunidad`, `comunidad/[id]`, `faq`, `lab-panel`, `privacidad`, `recursos`, `robot-lab`, `servicios`, `servicios/[servicio]`, `servicios/[servicio]/[ciudad]` y `sobre-mi`. También las 91 de `/api` y todo `/admin`.
- Ninguna ruta sale como SSG (●). Es el punto de partida del hallazgo «ninguna página pública se sirve cacheada».

**Desvío del plan, declarado:** el plan pedía tests de JSON-LD de home, servicio, ciudad y post. Están los de ciudad y post (`__tests__/unit/seo/schemas.test.ts`). El de la home llegó con el PR 2 (`home-seo.test.ts` y `buildSiteGraph` en `schemas.test.ts`); el de la página de servicio queda pendiente.

**Decisiones que esperan a Omar** (no bloquean):
- Los posts de precios citan otros «desde» que no coinciden con `precios.ts` (landing 1,2 M frente a 249.000; corporativo 4 M frente a 690.000). ¿Describen el mercado o sus tarifas? Solo se alineó el e-commerce básico, que es lo que pidió.
- `Organization.name` del JSON-LD global sigue siendo «Omar Hernández Rey — Desarrollo Web Full Stack» (es la cara freelance). Se dejó igual a propósito.
- La imagen Open Graph de `/en` lleva en español la pastilla «PORTAFOLIO PROFESIONAL» y «Powered by Next.js & IA»: `src/app/api/og/route.tsx` no distingue idioma, y su subtítulo por defecto sigue siendo «Full Stack Web Developer». Ya era así antes de esta tanda; no se tocó.
- A su cargo: export de Search Console (Rendimiento → Páginas, 3 meses, e Indexación → Páginas), titular de LinkedIn y bio de GitHub acordes a la nueva identidad, reenviar el sitemap en Bing Webmaster.

**Trampas conocidas (no repetir):**
- **`npm run verify` no compila MDX.** Un post roto sale en verde. Rompen la compilación los anclajes `{#id}` en títulos y un `<` seguido de dígito; hay un test que lo vigila, pero la prueba real es `next build` o abrir el post.
- Tras tocar el frontmatter de un post se ejecuta todo `__tests__/unit/seo`, no solo el archivo editado.
- `/sitemap.xml` se genera en el build (estático): un post de comunidad nuevo no entra hasta el siguiente despliegue.
- Mejoras anotadas y no hechas: `llmsData.ts` cachea una hora una respuesta sin proyectos si Supabase falla justo entonces; el `@id` del `BlogPosting` coincide con el de su `WebPage` (convendría `#article`); en el README nadie ha comprobado las cifras de coste, la lista de seguridad ni la tabla de KPI.

### ▶ Para retomar en la próxima sesión (15 dic)

**Hecho y en producción (no repetir):**
- Tablet del robot: encuadre en todos los dispositivos y tablero de actividad real de GitHub (`a4a3f6a`).
- Panel `/admin` con el estilo de la tablet: brillo, velas, ticker, mapa de calor y KPI animados (`8c86acb`). Se quitaron «EN VIVO» y la cifra de 30 días repetida (`4b4b85b`). Detalle en §1, abajo.

**Pendiente, en orden sugerido:**
1. **Omar revisa el `/admin` real**, con su login y sus datos, incluidas las animaciones: contador, trazo y halo. Nadie lo ha visto con datos reales ni en movimiento, solo el laboratorio `/es/lab-panel` (solo en desarrollo, con datos de prueba). El 25 dic, sobre el panel ya rediseñado (T-33), Omar dijo «ya lo revisé» y pidió el merge del PR #14; dónde y qué miró no quedó anotado.
2. **Decisión de Omar:** si el mapa de calor (`ContributionHeatmap.tsx`) debe ocupar todo el ancho en escritorio. Hoy tiene celdas de tamaño fijo, como el de GitHub.
3. **Probar la tablet en un teléfono real girándolo.** No se midieron en navegador: 280×653, 430×932, 1920×1080, 768×1024, las fronteras 767/768 y 1023/1024, ni el puntero fino.
4. **Vigilar `cypress/e2e/bot.cy.ts:267`** (girar a vertical con el chat abierto): agotó su tiempo una vez en el CI de `4b4b85b` y pasó al relanzarlo. Si se repite, investígalo con `systematic-debugging`.
5. **Limpieza opcional:** hay unas 25 ramas locales ya mergeadas (`git branch --merged main`) y la rama `worktree-agent-accf9df0db70b7ef6`. Se borran solo con el visto bueno de Omar.
6. **Luego, el plan de fases:** Fase 0 de `portfolio-engineering-team` (ver tabla de abajo).

---

## 1. Dónde estamos AHORA MISMO

El proyecto se trabaja con la skill **`portfolio-engineering-team`**, que define
12 fases (de la −1 a la 10), una por sesión.

| Fase | Estado |
|---|---|
| **−1** Instalar y revisar skills | ✅ **cerrada** (ver §4) |
| **0** Auditoría del estado actual | Siguiente del plan de fases, **después de la Tanda 1 de SEO + GEO** (ver arriba). No necesita nada de Omar |
| 1 a 10 | pendientes, en ese orden obligatorio |

**La Fase 0 pide:** tabla por cada tarea T-XX del plan maestro (qué pedía,
commit, si está en `main`, si funciona hoy), revisar ramas y PR, inventario de
repo/Supabase/workflows/Vercel, **verificar que el README no afirme nada falso**
y correr `npm run verify` y todas las pruebas.

**Aviso:** parte de la Fase 0 ya se hizo el 22–23 de noviembre (ramas revisadas
y limpiadas, README corregido, verify en verde). Lo que falta es la **tabla
tarea por tarea** del plan maestro y el inventario con MCP. No repitas lo ya
hecho: está documentado en §3 de este archivo.

---

### Avisos del robot: lead, campana y correo (26 dic) — mergeada (PR #19, `ab9520a`)

Rama `feat/bot-avisos-panel-correo`, 9 commits de código sobre `main` (`dd400e3`): 78 archivos (+5489/−157), 25 archivos de test nuevos. Sin migraciones ni variables de entorno nuevas. Cómo operarlo y probarlo: `docs/bot-ventas.md` §2 y §3.

- **Pedido de Omar (25 dic):** los datos y la conversación del robot le llegaban a Telegram, pero no al panel. Pidió que el panel avisara y que también llegara un correo.
- **Eran tres causas distintas:**
  - **el lead no se creaba:** el robot escribía los datos sobre un lead viejo con el mismo correo o celular, así que `/admin/leads` no mostraba nada nuevo;
  - **el panel no avisaba** de nada;
  - **no había correo.**
- **Qué cambió:**
  - cada conversación crea su propio lead (`sales_bot` / `new`); si el contacto ya existía, la nota dice «Contacto recurrente» y el lead anterior no se toca;
  - correo a Omar en «contacto guardado» y «escalado», con tope de 3 por conversación y aislado de Telegram: si uno falla, el otro sale;
  - campana en el encabezado de `/admin` (`GET /api/admin/notifications`, sondeo cada 60 s), contadores en «Bot de ventas» y «Leads» del menú, y aviso emergente al llegar algo con el panel abierto;
  - el rol `viewer` no ve los leads del robot (lista y detalle de leads, Negocio y tickets); la lista de leads muestra el origen de cada uno;
  - fuera de producción los avisos llevan «[vista previa]» o «[desarrollo]».
- **Lo que no se tocó:** el sitio público, el guion, las herramientas y el modelo del robot (eso fue en los PR #15, #16 y #17, mergeados el 27 dic), `Card.tsx`, las diez paletas y `DataTable`. Al visitante no se le envía nada: todos los avisos son para Omar.
- **Medido:**
  - `npm run verify` sobre `4f0e942`: 2957 tests, typecheck 0, 0 errores de lint (169 advertencias, ninguna añadida por la rama), 0 antipatrones, visor intacto → TODO EN VERDE;
  - CI de GitHub en el PR, sobre `4f0e942`: build de producción, auditoría de seguridad, Jest y Vercel en verde; Cypress e `indexnow` figuran como omitidos en el PR;
  - pruebas de mutación (cada cambio deliberado del código debe poner una prueba en rojo): 23/23 en la visibilidad por rol, 54/54 en el servidor de la campana, 36/36 y 50/50 en la interfaz, 8/8 en los arreglos de la revisión y 2/2 en la tabla de leads; en el lead y el correo, 8 de 9 (la novena no se ejecutó);
  - dos revisiones independientes del diff (servidor e interfaz): nada crítico y ninguna fuga hacia el rol `viewer`;
  - campana en Chrome sin interfaz a 375 y 1280 px: el contador no tapa el icono, el panel de avisos (320 px) cabe en pantalla, sus enlaces miden 44 px o más y el teclado responde;
  - tabla de leads con datos sintéticos a 1024, 1152, 1280, 1366 y 1440 px: mismo ancho que en `main` en los quince casos.
- **Prueba de extremo a extremo (26 dic), con datos de prueba `@example.com`:**
  - **vista previa de Vercel:** un turno. Respondió con el respaldo (`X-Bot-Estado: respaldo`), sin errores y con el registro `[bot] aviso conversacion_nueva enviado`. Allí el bot está apagado por configuración de Preview, así que no hubo turno real. No se tocó ninguna variable;
  - **en local** (`BOT_VENTAS_ENABLED=true` solo en el proceso, contra la misma base): dos conversaciones en sesiones distintas con el mismo celular ficticio. Es el caso que antes fallaba;
    - quedó un lead `sales_bot` / `new` por conversación, el segundo con «Contacto recurrente»;
    - el primer lead no cambió: su huella md5 es la misma antes y después de la segunda conversación;
    - las dos conversaciones quedaron sin leer, y cada una con sus marcas de correo en `notification_log`;
    - registros `[bot] aviso contacto_guardado enviado` y `[bot] correo contacto_guardado enviado` por cada una, sin errores;
    - la campana, leída con datos reales: 5 avisos para `owner` (las dos conversaciones de prueba entre ellos) y 0 para `viewer`, que ve 42 de los 44 leads;
  - **limpieza:** se borraron solo las filas de la prueba (2 conversaciones, 12 mensajes, 2 leads y 4 marcas). Los totales volvieron a los de antes: 42 leads, ninguno del robot, 35 conversaciones y 14 marcas;
  - coste de API: unos 0,004 USD.
- **Sin verificar:**
  - que el lead se cree y el correo salga desde las funciones de Vercel (la vista previa tiene el bot apagado);
  - que el correo y los Telegram llegaron: lo confirma Omar. Salieron 2 correos «[desarrollo]» y 4 Telegram (1 «[vista previa]» y 3 «[desarrollo]»);
  - `/admin` con sesión y datos reales: solo puede verlo Omar. La campana se midió en `lab-panel`; el aviso emergente y los contadores del menú, solo con pruebas automáticas.
- **Mergeada (26 dic):** la prueba real no pudo correr en la vista previa, porque allí el bot está apagado. Omar dio el sí con la evidencia local («mergea A») y el PR #19 entró a `main` como `ab9520a`.
- **Comprobado tras el merge:** el despliegue de producción quedó READY, con `/api/admin/notifications` en el build. `/` responde 200, `/admin` 307 y la ruta de avisos 401 sin sesión. Ese 401 solo no prueba que la ruta exista, porque el middleware cubre todo `/api/admin/*`: la prueba es el build. El CI de `main` terminó en verde y no hubo errores de ejecución en la primera hora. `main` ya está traído a los PR #15, #16 y #17.
- **Sin verificar todavía:** la campana con la sesión de Omar y datos reales, y la llegada real del correo y de los Telegram desde las funciones de Vercel. No se hicieron conversaciones de prueba en producción.

---

### Robot vendedor: plan de cuatro entregas (25 dic) — Entregas 1, 2, 3, B y 4 en PR #15, #16, #17, #20 y #22; mergeadas el 27 dic

- **Pedido de Omar (25 dic):** que el robot razone y venda mucho mejor, que la pantalla de la tablet se lea bien sin depender de las paletas, que los proyectos se vean bien dentro de la tablet y la mejor tecnología posible.
- **Decisiones de Omar (25 dic), no se vuelven a preguntar:** la pantalla de la tablet lleva un **tema fijo propio** (aislado, como `.admin-shell`; las diez paletas no se tocan); el modelo es **el más capaz que responda rápido**, elegido por medición (mediana de 6 s o menos y ningún turno vencido por plazo).
- **Las cuatro entregas**, cada una en su rama apilada sobre la anterior, con su PR. Omar las mandó mergear en orden el 27 dic («mergea todo en orden»):

  | # | Rama | Qué hace | Estado |
  |---|---|---|---|
  | 1 | `feat/bot-vendedor-guion` | Guion de venta consultiva, estado del turno, `cotizar` sin pisar el servicio, medición del vendedor | **PR #15 mergeado el 27 dic** (`064052a`) |
  | 2 | `feat/bot-modelo-razonamiento` | Precios por modelo, razonamiento y elección del modelo por medición (tope de 2 USD) | **PR #16 mergeado el 27 dic** (`b4c6908`) (base: la rama de la 1) |
  | 3 | `feat/tablet-tema-fijo` | Ámbito `.tablet-pantalla` con tokens fijos y «La Regla de la Pantalla Aislada» en `DESIGN.md` | **PR #17 mergeado el 27 dic** (`bda3ac0`) (base: la rama de la 2) |
  | B | `feat/bot-razonamiento-nivel` | Nivel de razonamiento elegido por medición entre `low`, `medium` y `high` (tope de 10 USD): queda `opus-razona-high` | **PR #20 mergeado el 27 dic** (`8d4d6b4`) (base: la rama de la 3) |
  | 4 | `feat/bot-tarjetas-proyectos` | Herramienta `mostrar_proyectos`, respuesta por eventos, tarjetas de proyecto y de cotización | **PR #22 mergeado el 27 dic** (`6c5eb82`) (base: la rama de B) |

- **Entrega 1, qué cambió:** «CÓMO VENDES» reescrito (`src/lib/bot/instrucciones.ts`); el estado que el servidor le pasa al modelo dice el negocio, qué datos ya están guardados y el siguiente paso (`src/lib/bot/mensajeEstado.ts`, nuevo); la primera cotización del turno fija el servicio y una consulta por un servicio complementario no lo reemplaza (`src/lib/bot/herramientas.ts`, `SERVICIOS_COMPLEMENTARIOS` en `src/data/bot-ventas.ts`); `npm run bot:medir` con 7 escenarios sintéticos y una rúbrica (`scripts/bot-medir.ts`, `__tests__/helpers/botRubrica.ts`).
- **Medido** (Haiku 5.5 sin razonamiento, 3 pasadas, 72 turnos por corrida; la tabla completa está en el PR #15):
  - guion de `main`: 29 % y 42 % de turnos correctos en dos corridas, 0 de 21 conversaciones perfectas;
  - guion nuevo: 81 % y 92 %, 11 y 17 de 21. El mismo código varía entre corridas: una diferencia de pocos puntos no es evidencia;
  - mediana por turno de 1,5 a 2,3 s; coste por conversación USD 0,0016, sin cambio; ningún turno en respaldo;
  - `npm run verify` sobre `63db2f2`: 2752 tests, typecheck 0, 0 errores de lint, 0 antipatrones → TODO EN VERDE.
- **Lo que no quedó resuelto** (filas 9 a 12 de `docs/bot-ventas.md` §4): pide los datos sin llamar a `pedir_datos` (1 y 5 veces en dos corridas); no guarda el contacto cuando llegan el nombre y un solo medio (2 y 4 de 21); se pasa de 60 palabras al comparar dos productos. Con el guion de `main` las dos primeras pasaban 4 veces cada una. La Entrega 2 las vuelve a medir con razonamiento.
- **No repitas:** la línea base del guion antiguo ya está medida.
- **Entrega 2, qué cambió:** el perfil de producción pasaba a **Opus 5.5, razonamiento adaptativo y esfuerzo bajo** (`PERFIL_BOT = opus-razona-low`, `src/lib/bot/modelo.ts`; la B lo subió a `high` y `low` nunca llegó a producción); cambiar de modelo es esa línea. El coste de cada turno se calcula con la tarifa del modelo que respondió (antes había una sola, la de Haiku: con Opus habría contado 40 veces menos y los topes no habrían protegido). El aviso de autorización ya no se repite con el contacto guardado (`textoFinal.ts`) y el estado dice lo mismo que `pedir_datos` cuando el visitante da sus datos antes de que se los pidan. `npm run bot:medir -- --perfil <nombre>` mide cualquier perfil; `bot:grabar` tiene tope de gasto.
- **Entrega 2, medido** (7 escenarios sintéticos, 24 turnos por corrida; tabla y costes en `docs/bot-ventas.md` §5):
  - `haiku-razona-low`: 24 de 24 turnos, mediana 1,66 s, USD 0,003 por conversación con caché fría;
  - `sonnet-razona-low`: 24 de 24, mediana 2,65 s, USD 0,057;
  - `opus-razona-low`: 23 de 24 y, con el texto final, 22 de 24 (23 con la rúbrica corregida después); mediana 3,0 a 3,1 s, turno más lento 5,6 s, USD 0,114 a 0,116;
  - ningún turno pasó de 6 s ni cayó en respaldo. Los tres cumplen la regla de Omar **medida sobre el turno del modelo** (base simulada en memoria); queda Opus por ser el más capaz, no por la rúbrica;
  - con Opus, 5 USD al día son unas 43 conversaciones y 90 USD al mes, unas 780;
  - `npm run verify` sobre `f28a6e5` (último commit con código): 2782 tests, typecheck 0, 0 errores de lint (169 avisos), 0 antipatrones, visor intacto → TODO EN VERDE. Pruebas del bot: 660 en 19 suites.
- **Entrega 2, cerrado y abierto:** las filas 9 y 10 de `docs/bot-ventas.md` §4 quedan atendidas: con razonamiento no se repitieron en 28 conversaciones. Entra la 13: Opus pasa de 60 palabras en 3 de 51 turnos; se ajusta en la Entrega 4, donde el guion cambia por las tarjetas y se vuelve a medir.
- **Entrega 2, revisión del diff:** 4 hallazgos. Arreglados 2: la rúbrica daba por hecho un `pedir_datos` de un turno que acabó en respaldo, y una respuesta sin `model` rompía el cálculo del coste. Documentados como límite 2: **una llamada al modelo cortada por el plazo no suma coste** (fila 14 de `docs/bot-ventas.md` §4; anterior a esta rama, pesa más con Opus, no se vio en 131 turnos; se revisa en la Entrega 4, con la respuesta en streaming) y el recorte por `max_tokens`, que toma una abreviatura por fin de oración.
- **Entrega 2, conversación de prueba (25 dic):** en la vista previa de Vercel el despliegue compila, acepta su origen y guarda en Supabase, pero respondió el respaldo sin llamar al modelo y sin ningún error del turno en el registro de la función (lo más probable: `BOT_VENTAS_ENABLED` no está en `true` en Preview; no se tocó). **Opus en Vercel: no ejecutado.** La misma conversación en local, con Opus real y la base compartida: 4 de 4 turnos `ok`, `model = claude-opus-5-5`, USD 0,142 en total, contacto y lead guardados, visible en `/admin/bot`. Datos sintéticos, borrados después (33 conversaciones y 42 leads, como antes).
- **Entrega 2, hallazgo sin resolver: la espera real pasa de 6 s.** De extremo a extremo esa conversación tardó 10,0 / 8,3 / 4,1 / 6,5 s; el mismo escenario, solo el modelo, 4,4 / 5,6 / 2,3 / 4,0 s. La ruta espera a Supabase unas once veces seguidas por turno (función en `iad1`, base en `sa-east-1`) y eso es anterior a esta rama. En Vercel está sin medir. Si el #16 se mergea antes de arreglar la ruta, los turnos con herramientas probablemente pasen de 6 s en producción; pasar a Sonnet no lo evita (0,3 a 0,45 s menos de mediana). Fila 15 de `docs/bot-ventas.md` §4; se trabaja en la Entrega 4 (consultas en paralelo, estados inmediatos, medición de extremo a extremo).
- **Entrega 2, CI:** el flujo de pruebas de GitHub solo se dispara en PR contra `main`; en el #16, apilado, solo corría Vercel. Corrió completo en `main` tras el merge del 27 dic (ejecución 52116462431): en verde.
- **No repitas (Entrega 2):** los tres candidatos ya están medidos y las grabaciones de `__tests__/fixtures/bot/grabadas/` ya son de Opus. Una pasada de Opus cuesta unos USD 0,35 a 0,41: se repite solo si cambian el guion, las herramientas o el modelo. El gasto de API de esta entrega fue de USD 1,49 a 1,71, de un tope de 2: no cabe otra pasada de Opus dentro de él.
- **Entrega 3, qué cambió:** la pantalla de la tablet lleva un tema propio y fijo, con los colores de la paleta 1 (ámbito `.tablet-pantalla` en `src/app/globals.css`). Redefine cada token que cambia con la paleta, como `.admin-shell` hace con el panel; el chat (`ChatTablet.tsx`) y el tablero en reposo (`src/lib/robot/tablero/tema.ts`) leen de ahí. Todo el texto sale de dos tamaños, `--pantalla-cuerpo` y `--pantalla-nota`, que suben con la disposición para compensar lo que encoge la proyección 3D. El campo crece con lo que se escribe (3 renglones en vertical, 2 en apaisado y escritorio); el contador sale del campo, aparece desde el 80 % del tope y avisa al llegar; el saludo abre desde su primer renglón. `DESIGN.md` gana «La Regla de la Pantalla Aislada».
- **Entrega 3, medido** (Chrome sin ventana sobre el servidor local; las tablas están en el PR #17):
  - contraste de «Enviar» y de la burbuja del visitante: de 2,0:1 (paleta 4) y 3,1:1 (paleta 10) a 9,0:1 con cualquiera. El par más bajo del tema es el contorno del campo sobre la superficie, 3,9:1 (mínimo 3:1);
  - 33 elementos de la pantalla comparados estilo por estilo con las diez paletas: 0 diferencias, en las tres disposiciones;
  - cuerpo ya proyectado: 16,96 px en teléfono vertical (375×812), 17,14 en apaisado (812×375) y 16,22 en escritorio (1280×720). La nota queda entre 12,8 y 13,5 px;
  - alto de la conversación con el campo vacío / lleno / tras enviar: 290 / 227 / 329 px en vertical, 107 / 65 / 146 en apaisado y 198 / 147 / 224 en escritorio;
  - `cypress/e2e/bot.cy.ts`: 19 pruebas en verde y 1 pendiente (la de sin WebGL); deja 9 capturas, las paletas 1, 4 y 10 en las tres disposiciones;
  - `npm run verify` sobre `8f2af2f`: 2850 tests, typecheck 0, 0 errores de lint (169 avisos), 0 antipatrones, visor intacto → TODO EN VERDE.
- **Entrega 3, crítica y revisión:** `impeccable critique` dio 29 de 40, sin P0. Arreglados el P1 (el saludo abría por el final en apaisado) y dos P2 (el título se proyectaba en 11,4 px; el contador no avisaba del tope). El revisor del diff no halló críticos y señaló tres importantes, arreglados los tres: el campo se volvía a medir dentro del aviso de su propio observador de tamaño (ahora en el cuadro siguiente); el anillo de foco del enlace de privacidad rodeaba también su relleno táctil (ahora ciñe el texto); y la prueba de los 44 px del campo repetía la cuenta a mano (ahora lee la hoja y la fórmula del componente). Después, la medición dio 42 px táctiles para el enlace de privacidad en vertical: el relleno iba en `rem` y la raíz del sitio mide 14 px bajo 768 px de ancho. Pasó a píxeles en `8f2af2f` y mide 45.
- **Entrega 3, lo que no quedó resuelto:**
  - la nota no llega a 16 px proyectados y ninguna prueba de navegador la mide;
  - en apaisado, con el campo en dos renglones, la conversación baja a 65 px (unos tres renglones);
  - el enlace de privacidad solo llega a 44 px táctiles en el teléfono vertical (45 medidos). En apaisado parte en dos renglones y responde en 50 y 33 px; en escritorio sin ratón, en 39 px de la hoja (31 ya proyectados);
  - el botón de WhatsApp del chat no tiene rótulo visible (su pulso, que no se detenía, late tres veces al abrir desde el 27 dic); no hay sugerencias de arranque ni forma de reiniciar la conversación (fila 16 de `docs/bot-ventas.md` §4);
  - `/robot-lab` no pasa `escritorio` a la escena: allí la tablet usa el encuadre de teléfono;
  - `.impeccable/design.json` quedó más viejo que `DESIGN.md`; no se regeneró de paso;
  - sin medir en navegador: un ratón real (`pointer: fine`), el teclado virtual del teléfono y Electron.
- **Entrega 3, CI:** como en la 2: PR apilado, solo corría Vercel; la cubrió el CI de `main` del 27 dic, en verde.
- **No repitas (Entrega 3):** los tamaños de cada disposición ya están medidos. `bot.cy.ts` tarda unos 24 min en esta máquina (con la Entrega 4, 32 casos en Electron: 18 min el 26 dic) y no puede correr a la vez que `npm run verify`. A 375 px de ancho o menos la raíz mide 14 px, pero solo en la portada y `/sobre-mi` (16 px en el resto del sitio): una medida táctil dentro de la pantalla va en píxeles, no en `rem`. Una variable CSS nueva se declara en la hoja, no en una clase de Tailwind (`[--x:valor]`): `css-variables-definidas.test.ts` la da por huérfana y la puerta de calidad queda en rojo.
- **Entrega B, qué cambió (26 dic):** producción responde con **Opus 5.5, razonamiento adaptativo y esfuerzo alto** (`PERFIL_BOT = opus-razona-high`, en `src/lib/bot/modelo.ts`). Perfiles nuevos `opus-razona-medium` y `opus-razona-high`, con 4096 de `max_tokens`. La medición pasa de 7 a 13 escenarios sintéticos (47 turnos); los 6 nuevos son difíciles: `escalera-de-precio`, `lo-voy-a-pensar`, `competidor-mas-barato`, `dos-restricciones`, `no-lo-vende` y `visitante-desconfiado`. `bot:medir` gana `--calentar` (un turno desechable que escribe la caché antes de medir) y guarda la respuesta en crudo de los turnos anómalos. El turno limpia la marca interna del modelo antes de responder (`quitarMarcasInternas`, en `src/lib/bot/turno.ts`) y la rúbrica la vigila (regla `artefacto`). El guion gana dos reglas: con un tope de dinero o de fecha, ofrecer el producto que sí cabe; y no repetir una pregunta con las mismas palabras. Tras la revisión independiente (`8005bed`): con un tope o una fecha el guion manda cotizar primero el producto que cabe, porque el servidor deja fijado el primero que se cotiza en el turno; el `]` final solo se quita si la marca con corchete abre la respuesta; el arnés cuenta las marcas con la expresión del saneador; y `bot:medir` imprime también el coste del calentamiento.
- **Entrega B, medido** (tres niveles, dos rondas: 94 turnos y 26 conversaciones por nivel; tabla y costes en `docs/bot-ventas.md` §5):
  - `low`: mediana 4,07 s, p95 5,94 s, 90 de 94 turnos sin fallos, USD 0,051 por conversación con caché caliente;
  - `medium`: 4,48 s, 7,16 s, 89 de 94, USD 0,055;
  - `high`: 4,96 s, 7,89 s, 88 de 94, USD 0,060. Su turno más lento tardó 11,21 s, con el plazo en 15 s;
  - ninguna respuesta caída en los 282 turnos. La marca interna del modelo solo salió con `low`: 1 de 94 turnos en las rondas y 5 de 56 en los pilotos, donde además un turno llegó sin texto;
  - tras la revisión, 4 corridas de `dos-restricciones` con `high` (12 turnos): el producto que cabe quedó fijado en 4 de 4, sin caídas ni marcas; ese primer turno tardó de 6,3 a 7,4 s y pasó de 60 palabras en 3 de 4;
  - gasto de API de toda la entrega: USD 7,116, de un tope de 10.
- **Entrega B, lo que hay que saber:** `high` queda **por la regla de Omar** (el nivel más alto con mediana de 6 s o menos y sin respuestas caídas), **no porque la rúbrica muestre que vende mejor**: 90, 89 y 88 de 94 es un empate dentro del ruido. Sube casi un segundo la mediana y un 18 % el coste por turno (un 7,5 % por conversación con caché fría, la normal en producción: 0,129 frente a 0,120 USD). Si las conversaciones reales de `/admin/bot` no mejoran, volver a `opus-razona-low` es una línea (fila 26 de `docs/bot-ventas.md` §4).
- **Entrega B, lo que no quedó resuelto** (filas 26 a 35 de `docs/bot-ventas.md` §4): mensajes de más de 60 palabras en los tres niveles; la respuesta sin texto de `low` no tiene causa raíz; el guion y el servidor no dicen lo mismo sobre el último precio; `bot:medir` solo guarda la salida al final; el motivo de un respaldo no se guarda en la base; el nivel alto no se midió de extremo a extremo, ni en producción, ni con la caché fría en un turno de venta; el saneador solo cubre las formas de la marca que se han visto; faltan pruebas del saneador, del arnés y de la regla `artefacto`; y las rondas y las grabaciones son anteriores al ajuste del guion de la revisión.
- **Entrega B, el orden de merge importaba:** hasta el 27 dic `main` siguió con Haiku 5.5 y el guion anterior; `opus-razona-low` nunca llegó a producción, porque las cinco entregas entraron en el mismo push. La entrega 2 (#16) no debe llegar a producción sin la B (#20): deja `low` sin la limpieza de la marca interna, y fue con `low` con el que el modelo la soltó.
- **No repitas (Entrega B):** los tres niveles ya están medidos y las grabaciones de `__tests__/fixtures/bot/grabadas/` son del nivel alto. `xhigh` y `max` no se miden: lo decidió Omar. La confirmación tras la revisión también está hecha (12 turnos); la suite completa se vuelve a medir y a grabar en la Entrega 4, con su propio tope de 2 USD.
- **Entrega 4, qué cambió (26 dic):** el robot enseña trabajos como **tarjetas dentro de la tablet**. Herramienta `mostrar_proyectos`: el modelo elige un id de un enum fijo y el servidor arma la tarjeta con la vitrina (nombre y descripción) y `getProjects()` (la demo); el modelo no escribe títulos ni enlaces y el guion ya no lleva URL. Vitrina curada en `src/data/bot-vitrina.ts` (seis demos vivas; Omar la ajusta editando ese archivo). `cotizar` arma además una tarjeta de cotización, solo en español y en pesos, con los mismos textos que lee el modelo, y le añade al resultado una nota para que no repita las inclusiones. La ruta responde por eventos NDJSON (`estado`, `texto`, `tarjetas`, `fin`) cuando el cliente lo pide; sin la cabecera, texto plano como antes. El cliente pinta las tarjetas, dice qué hace el servidor y guarda el historial en `robot-chat:v2` (zod). Visor de la demo: un solo `<iframe>` con `sandbox`, montado solo al pulsar «Ver en vivo». El panel muestra bajo cada mensaje las tarjetas que vio el visitante.
- **Entrega 4, la migración, aplicada el 27 dic:** `supabase/migrations/20261225_bot_mensajes_adjuntos.sql` (`messages.attachments jsonb`), por el conector de Supabase y con el sí de Omar. Sin ella el mensaje se guarda sin tarjetas (dos escrituras: la que falla y la de respaldo) y el panel se lee sin ellas.
- **Entrega 4, medido (26 dic):** una pasada de los mismos 13 escenarios con `opus-razona-high` (47 turnos, con las tarjetas): 45 de 47 sin fallos, 11 de 13 perfectas, mediana 5,21 s, p95 8,44 s, 0 caídas, 0 marcas y 0 enlaces; `mostrar_proyectos` en 4 turnos (2 peticiones de ver un trabajo y 2 dudas de confianza). Frente a las dos rondas de B, la mediana sube entre 0,14 y 0,34 s y el coste por turno entre un 5,6 y un 6,7 % (0,0176 USD; 0,136 por conversación con la caché fría). Las 18 grabaciones, regrabadas (26 turnos, `ec7a2ae`): `bot-conversaciones.test.ts` pasa 27 de 27. Gasto: 1,2848 de los 2 USD. Detalle en `docs/bot-ventas.md` §5, «Con las tarjetas».
- **Entrega 4, la fuga de Cypress (26 dic):** una corrida local de `bot.cy.ts` escribió en la base real. Un `type` agotó su tiempo, Cypress siguió tecleando por detrás y el `{enter}` del mismo comando llegó sin stub: el servidor local guardó la conversación `08bf3485…` (dos mensajes) y mandó un Telegram «[desarrollo]». **La conversación se borró el 27 dic desde `/admin/bot`**, con el sí de Omar y tras comprobar que solo tenía esos dos mensajes y ningún dato de contacto. Guardas: un 503 para todo `POST /api/bot/chat` sin stub (`cypress/support/e2e.ts`), el Enter en su propio comando (`escribirYEnviar`) y el servidor de pruebas sin claves de aviso (`docs/bot-ventas.md` §3, fila 42 de §4).
- **Entrega 4, el tecleo de Cypress (26 dic):** «envía un mensaje y la respuesta aparece en el historial» fallaba 3 de 3 en local (Electron). Con WebGL por software cada fotograma tarda de 4 a 10 s, y la pausa por defecto de 10 ms entre teclas le devuelve el hilo a la escena en cada tecla: `type` agotaba sus 10 s. La rama de B tardaba lo mismo, así que no lo trajo esta entrega. Arreglo: `Cypress.Keyboard.defaults({ keystrokeDelay: 0 })` en `bot.cy.ts` (fila 43 de §4 de `docs/bot-ventas.md`). Con él la corrida completa pasa: 32 casos, 31 bien y 1 omitido (el de sin WebGL), en 18 min; sobre `8c96275`, igual, en 17 min 49 s; sobre `c5f166d`, en 19 min 38 s, y sobre el último commit de código (`9d64fe0`), igual, en 17 min 56 s.
- **Entrega 4, pasada de `impeccable polish` sobre toda la pantalla del chat (26 dic):** cuatro arreglos. En `c5f166d`, «Qué incluye» de la tarjeta de cotización se subraya al pasar el puntero, como el enlace del chat, y el enlace a pestaña nueva del visor se llama como el de la tarjeta («Abrir … en una pestaña nueva», con el título de la demo), así que dice qué demo abre. En `9d64fe0`, el aviso de error con «Reintentar» lleva `--error-color` (antes `border-primary`, el mismo borde que el campo enfocado, y no se leía como error), y sale una línea en blanco doble. Los tres primeros tienen una prueba que fallaba antes. Revisado y sin cambios: cabecera, aviso de datos, formulario, «Pensando…», textos de error, radios, objetivos de 44 px, foco visible, tokens, `sandbox`, la jerarquía de la cotización y la fila del pago y el tope. Visto y sin tocar, para Omar: el pulso del icono de WhatsApp no termina nunca (WCAG 2.2.2 pide poder pararlo); la propuesta es dejarlo en tres pulsos al abrir el chat, atados a `lista`, porque el chat está montado aunque esté oculto. `npm run verify` sobre `9d64fe0`: 3.451 de 3.451.
- **Entrega 4, lo que no quedó resuelto:** con el foco dentro del `<iframe>`, Escape no llega a la página; `demo_checked_at` está nulo (nadie vigila que las demos sigan dejándose incrustar: por eso el visor ofrece siempre la pestaña nueva); `after` no se prueba de verdad; el bot no se puede probar en las vistas previas (está apagado); la interfaz tutea y el robot trata de usted. De la pasada del 26 dic (filas 13, 44 y 45 de §4 de `docs/bot-ventas.md`): 1 de los 4 turnos con `mostrar_proyectos` dice «Arriba le dejé…» y la tarjeta sale debajo; en `grabadas/fila-15.json` el robot nombra un segundo caso real sin tarjeta; el guion pide la forma fija del precio con dos cosas de «Incluye» y la nota de la tarjeta pide no repetir las inclusiones, y el texto sigue el guion en 10 de 13; `bot:medir` no guarda qué pide ni qué contesta cada herramienta. Los arreglos son una frase, pero obligan a medir y regrabar: quedan para Omar.
- **No repitas (Entrega 4):** las seis demos ya se comprobaron (200, `https`, sin `X-Frame-Options` ni CSP que impida incrustarlas). Cypress no puede escribir en el chat sin su stub: no quites el 503 de `cypress/support/e2e.ts` ni juntes el texto y el `{enter}` en un solo `type`. No quites `Cypress.Keyboard.defaults({ keystrokeDelay: 0 })` de `bot.cy.ts` ni lo cambies por `keystrokeDelay: 0` en la configuración: ahí el 0 cae al valor por defecto por un `||` (fila 43). Visitar el sitio en local con un navegador escribe en `analytics_vitals` de producción; Cypress ya lo corta. La pasada de `impeccable polish` de toda la pantalla del chat ya está hecha (`c5f166d` y `9d64fe0`).
- **Lo que no se tocó:** precios, paletas, `Card.tsx`, los textos de `OBJECIONES` y la regla de que ninguna cifra la inventa el modelo.

### Panel `/admin`: La Terminal de Mercado (25 dic) — mergeada (PR #14, `69666d5`)

Rama `feat/panel-terminal-trading`, 62 commits, mergeada a `main` el 25 dic con el sí de Omar; en producción. Ficha: T-33 en §5 del plan maestro.

- **Pedido de Omar (24 dic):** rehacer el panel completo con estética de tablero de trading, sin apegarse al diseño anterior. Es el permiso expreso para salirse de `DESIGN.md`, solo en el panel.
- **Qué cambió:** tema nuevo aislado en `.admin-shell` (lienzo casi negro, naranja de mercado, cifras en mono); `AdminFrame`; seis primitivos nuevos (`Panel`, `KpiStrip`, `FilterBar`, `FormSection`, `DetailList`, `Segmented`); gráficas con eje a la derecha y cruz de lectura (`SerieTemporalChart` es nueva); las 31 páginas pasan a cuatro formas comunes. `DESIGN.md` lo documenta en «La Terminal de Mercado».
- **Lo que no se tocó:** el sitio público, las diez paletas, `--chart-1..8`, `Card.tsx` y `velasSemanales` (la comparte la tablet).
- **Medido:**
  - `npm run verify` sobre `cc1a1a0`: 2650 tests, typecheck 0, 0 errores de lint, 0 antipatrones → TODO EN VERDE;
  - en Chromium, las cuatro formas del banco `/lab-panel` (datos de PRUEBA) a 320, 360, 375, 390, 430, 768, 1024, 1280, 1440, 1920 y 2560 px: sin desplazamiento horizontal ni errores de consola;
  - `/admin/login` a 320, 375, 768 y 1440 px;
  - `npm run build` en local sobre `75827f7`: compila, pasa TypeScript y genera las 408 páginas; las 31 rutas de `/admin` salen en la tabla de rutas;
  - auditoría de la frontera servidor/cliente del panel: ninguna función ni componente cruza como prop de un archivo de servidor a uno de cliente;
  - tras el merge: CI de `main` sobre `69666d5` en verde (Jest, auditoría de seguridad, build y Cypress) y despliegue de producción de Vercel en `success`;
  - producción, sin sesión: `/admin/login` 200 con `.admin-shell` y el `--admin-bg` nuevo en su CSS, `/admin` 307 al login, `/lab-panel` 404, portada 200 sin `.admin-shell`, `/api/health` 200.
- **Sin medir:**
  - las páginas reales detrás del login no las ha visto ningún agente: no hay atajo de autenticación y no se construyó ninguno. Omar dijo «ya lo revisé» antes de pedir el merge; dónde y qué miró no quedó anotado;
  - Cypress pasa en el CI de `main`, pero su único spec del panel captura `/admin/login` sin comparación automática: no detectaría una regresión visual.
- **Cambios que Omar va a notar:**
  - `--admin-warning` ahora es amarillo; el naranja queda para el primario;
  - fuera los adornos sin dato detrás («Encrypted Session», «En línea», «en tiempo real»); «Bot Omar v3.1» pasa a «Bot» y «Resumen de la IA» a «Notas»;
  - filtros de leads, tickets y comunidad en `Select` (en comunidad, con botón «Filtrar»: un clic más);
  - Negocio, Seguridad y comentarios distinguen un fallo de lectura de un vacío; un fallo al leer facturas deja todo el resumen de Negocio en error;
  - las gráficas aparecen al medirse, no antes; las velas dicen que su escala es de commits diarios;
  - `error.tsx` del panel muestra solo la referencia (`digest`), no el mensaje crudo.
- **`feat/rediseno-sitio-publico` ya trajo `main`** (25 dic, `d022089`): solo chocaron este archivo y el plan maestro; `globals.css`, `tailwind.config.js` y `DESIGN.md` se fusionaron solos y el bloque `.admin-shell` quedó tal cual. Lo único que se cruzaba —el lienzo y el acento de la raíz dentro del panel— se acotó en `0616c61`.
- **Visto y dejado como estaba (para decidir):** `Tooltip.tsx` sin usos y con manejadores pisados; `InfoItem.tsx` huérfano; `AdminNav.handleLogout` no mira el error; tope de 1000 filas de PostgREST en Negocio; `err.message` crudo en auditoría y en páginas de portafolio; `senderName` fijo en tickets.
- **Decisión abierta para Omar:** reescribir `velasSemanales` como OHLC de la suma móvil de 7 días para que las velas sean semanales de verdad. Cambia también el tablero de la tablet.
- **Limpieza pendiente:** las ramas `wip/panel-g4` a `wip/panel-g9` y sus worktrees temporales ya están integrados; no se borraron.

### Panel `/admin` con el estilo tablero de trading de la tablet (15 dic) — mergeada (`8c86acb`)

- Omar pidió que el panel se viera como el tablero de la tablet, con brillo incluido. La excepción a la Regla de la Luz por Detrás se documentó en `DESIGN.md` y vale solo para las gráficas del panel.
- Funciones puras compartidas por la tablet y el admin en `src/lib/metrics/series.ts`: `velasSemanales`, `mediaMovil`, `sumarCommits`, `direccionDeVariacion` y `formatearVariacion` (el signo sale del valor redondeado).
- Primitivos SVG en `src/components/admin/metrics/trading/`: `GlowFilter`, `PuntoVivo`, `ChipVariacion` y `useCuentaHasta`.
- Gráficas:
  - `ActividadTradingChart` sustituye a `DailyActivityChart`: media móvil de 7 días, volumen, selector de 30 o 90 días y tooltip.
  - `VelasSemanalesChart` es nueva.
  - Se rehicieron lenguajes (barra apilada y ticker con botón de pausa, WCAG 2.2.2), repos (barras degradadas) y mapa de calor.
- `StatCard` mantiene la misma API y añade contador, chip ▲/▼, sparkline con brillo y la prop `enVivo`.
- Laboratorio solo de desarrollo en `src/app/[locale]/lab-panel/` (404 en producción, `noindex`), con datos de PRUEBA rotulados como tales.
- **Medido:** `verify` en verde con 2427 tests. Una revisión de código y sus 6 hallazgos corregidos. Capturas del laboratorio a 375 y 1440 px.
- **Sin medir:**
  - el `/admin` real detrás del login (solo el laboratorio);
  - las animaciones en un navegador real con movimiento (el contador, el trazo y el halo solo con tests).
- **Decidido por Omar (`4b4b85b`):**
  - se quitó «EN VIVO» del KPI y la prop `enVivo` de `StatCard`; la bandeja del bot conserva el suyo porque usa Realtime;
  - la gráfica principal ya no repite la cifra ni la variación de la tarjeta KPI.
- **Decisión abierta para Omar:** el mapa de calor de ancho fijo en escritorio.
- **Test intermitente:** en el CI de `4b4b85b`, `bot.cy.ts:267` («al girar a vertical ningún fotograma…») agotó su tiempo y pasó al relanzarlo. Ese merge no tocó el robot. Si vuelve a fallar, investígalo.

### Tablet: encuadre en todos los dispositivos y tablero de actividad real (14 dic) — mergeada (`a4a3f6a`), CI en verde

- `5bdb547`: al girar con el chat abierto, la pantalla HTML se oculta mientras el quad proyectado no es coherente (`debeOcultarPantalla` en `src/lib/robot/tabletScreen.ts`); antes, en apaisado, se veía deformada 4 de 12 fotogramas. Dos tests de rotación en `bot.cy.ts`.
- `95fee03`: en escritorio táctil bajo (1280×720 y 1024×600) el marco se recortaba arriba. `primerPlano` en `RobotScene.tsx` sube la vista solo si no queda `AIRE_MARCO_TACTIL`; 6 viewports nuevos en `encuadre.test.ts`.
- `0597229`: las gráficas fijas del GLB (`TB_UI`, ahora oculta) se sustituyen por un tablero tipo trading dibujado en `CanvasTexture` sobre un plano hijo del hueso `tablet` (`TabletTablero.tsx`, `src/lib/robot/tablero/*`). Datos reales de `github_metrics` por `GET /api/robot/actividad` (cliente anon, caché 1 h, sin nombres de repos, 503 genérico); si falla, «Sin datos». Dos lienzos (apaisado/retrato) según el peso del morph `UI_Vertical`. Colores leídos de los tokens CSS; se redibuja al cambiar de paleta. Consulta extraída a `src/lib/metrics/github-metrics-query.ts` (el admin la importa).
- **Medido en navegador (Playwright + WebGL):** 320×568, 360×740, 390×844, 412×915, 344×882, sus apaisados, 820×1180, 1180×820, 1024×768, 1280×720, 1024×600. 1024×1366: la tablet queda baja con la cara visible, es el diseño documentado.
- **Sin medir en navegador** (solo barrido analítico): 280×653, 430×932, 1920×1080, 768×1024, fronteras 767/768, 1023/1024, 600×601 y casi todo con puntero fino. Capturas en escena del tablero con paleta clara: solo en lienzo.
- **Pendiente:** probar en el teléfono real girándolo.

### Respuestas del robot a todo el ancho en táctil (14 dic) — mergeada (`9aa02be`), Omar la confirmó en su teléfono

- En `ChatTablet.tsx` (`Burbuja`), con `pointer:coarse` las respuestas del robot usan `max-w-full`; las del usuario siguen al 85 %, a la derecha. Escritorio no cambia.
- `bot.cy.ts` (casos de teléfono) mide que la burbuja de presentación ocupe el ancho útil del historial.

### Limpieza de GLB y validación de `ui_vertical` en runtime (14 dic) — rama `chore/glb-viejos-ui-vertical`

- Se quitaron de `public/models/robotcito/` los GLB v06, v07, v08 y v10, que nada referenciaba (4,8 MB). Solo queda `robotcito_v13.glb`, el del contrato.
- `validarUiVertical` (`src/lib/robot/clipPrep.ts`) comprueba al cargar el GLB:
  - que existe la malla `TB_UI`;
  - que cada primitiva tiene el morph `UI_Vertical`;
  - que los 3 clips verticales lo animan con los pesos del contrato;
  - que ningún otro clip lo toca.
- `RobotModel` la llama y, si algo falla, avisa con `console.warn('[RobotModel] Interfaz vertical de la tablet: …')`. No lanza: sin la interfaz vertical la tablet funciona, solo que las gráficas se verían de lado.
- Dato del GLB real: `TB_UI` tiene **4 primitivas** (una por material). El GLTFLoader la carga como un `Group` llamado `TB_UI` con 4 mallas hijas (`TB_UI_1`…`TB_UI_4`), y cada clip trae un track de pesos por hija. Los clips sintéticos de los tests usan una sola malla; `uiVerticalRuntime.test.ts` cubre los dos casos.
- Prueba sobre el archivo: `uiVerticalRuntime.test.ts` lee el JSON y el binario del GLB publicado, sin decodificar Draco, y comprueba nodo, morph, canales y pesos (Presentar_V va de 0 a 1 en los fotogramas 8 a 11 y Retirar_V de 1 a 0 en los 26 a 29).
- Prueba en navegador: una spec temporal de Cypress a 375×812 con el GLB real dio 0 problemas y 4 hijas detectadas. Después se borró.

### CI de Cypress en rojo tras `feat/tablet-ui-movil`: dos causas (13 dic) — rama `fix/cypress-viewport-telefono`

- **Causa 1, del test:** Cypress repone el viewport al valor por defecto (1280×720) al empezar cada test. Con `cy.viewport` solo en `before()`, el segundo test de cada tamaño medía a 1280×720.
  - **Arreglo:** `viewportWidth/viewportHeight` en la configuración del `describe` de `casosTelefono`.
  - Un `cy.viewport` en `beforeEach` no sirve: provoca un salto a 1280 y vuelta, y la tablet se queda a mitad del giro.
- **Causa 2, bug real que el test tapaba:** a 812×375 el diálogo bajaba hasta 399 px con un viewport de 375, y el canto de la tablet se cortaba.
  - No era el encuadre: con el ancho ≥ 768 el robot vuela antes de abrir. Al aterrizar dispara `Propulsion_Fin`.
  - Ese clip, por diseño (`14_movimiento.py`), deja el robot «apagado» y 0,09 m más abajo hasta el siguiente despegue. La tablet pasaba de y = 0,49 a 0,40.
  - También pasaba en cualquier teléfono tras un paseo del robot.
  - **Arreglo:**
    - `robotDirector.presentar()` retira `Propulsion_Fin` con 0,4 s de fundido.
    - `aterrizar(false)` no lo dispara si la tablet se abre en pleno vuelo.
  - **Prueba:** `robotDirector.test.ts`, «presentar retira Propulsion_Fin».
  - **Diagnóstico:** medido con el API del robot en Cypress. Con el `Fin` el hueso `tablet` estaba en y = 0,4005; sin él, en 0,4903, y el diálogo en [166, 70, 631, 314].

### Interfaz de la tablet en retrato y marco completo en el móvil (13 dic) — mergeada (`b758411`)

- **Blender (GLB v13):** malla `TB_UI` con shape key `UI_Vertical` (cabecera arriba, tarjetas de barras y de línea apiladas). Solo la animan los 3 clips base verticales (Presentar_V 0→1 con la pantalla de canto, Conversar_V 1, Retirar_V 1→0). Script nuevo `scripts/16_ui_vertical.py`; 91/92 la validan. Respaldo en `respaldos/2026-12-13_pre_ui_vertical/`. Renders `renders/etapa26_frente_v01..03.png`.
- **Web:** `robotcito_v13.glb` reemplaza al v12. El contrato trae `ui_vertical`, validado con Zod `.strict()`. `RobotModel` busca la cara por nombre (`EX_Cara`), porque con `TB_UI` la malla con morphs ya no es única. El morph vuelve a 0 solo, porque three restaura el valor al soltar la acción (lo cubre `uiVertical.test.ts`).
- **Encuadre** (`RobotScene.tsx`): en el móvil encuadra el **marco** de la tablet, no la pantalla.
  - `RETRATO`: el marco ocupa el 92 % del ancho y la pantalla queda en ~69 % (unos 250 px a 375 px).
  - `APAISADO_MOVIL`: el marco cabe con un 4 % arriba y abajo.
  - Escritorio sin cambios, fijado en test.
- **Evidencia:**
  - `npm run verify` TODO EN VERDE.
  - Capturas de Cypress: el marco se ve completo a 375×812 y a 812×375.
  - Ojo: `cy.screenshot({capture:'viewport'})` no captura el WebGL en viewports altos (sale el chat sin robot). La captura del runner sí lo muestra.
- **Pendientes:**
  - Sin probar en un teléfono real.
  - Si algún día se añade `interactive-widget=resizes-content`, el teclado achicaría el lienzo en retrato con un salto de zoom (hallazgo del revisor).
  - ~~`ui_vertical` sin validar en runtime~~: resuelto el 14 dic (`chore/glb-viejos-ui-vertical`, ver abajo).

### Tablet vertical en el móvil (13 dic) — HECHA y mergeada (`914d8f8`)

Plan aprobado: `~/.claude/plans/ticklish-nibbling-anchor-of-a92e4612-17fd-4521-aa60-a1420abbda90.md`.

**Parte A, Blender: HECHA.** Respaldo previo en `~/Documentos/robotcito-blender/respaldos/2026-12-13_pre_vertical/`.
- Hay 3 clips nuevos: `Tablet_Presentar_Vertical` (36 f), `Tablet_Conversar_Vertical` (bucle de 144 f) y `Tablet_Retirar_Vertical` (36 f).
- Salen de `Tablet_Sostener` y vuelven a él.
- Se exportaron en `export/robotcito_v13.glb`. El contrato tiene ahora 37 clips.
- Validación: 91 da 24/24 en verde y 92 da `criterios_ok`. Render de Conversar_V: `renders/etapa21_frente_v01.png`.
- Medidas para la web (hueso `tablet`):
  - Esquinas en retrato, en orden TL, TR, BR, BL: (−w/2,−h/2), (−w/2,+h/2), (+w/2,+h/2), (+w/2,−h/2), con w = 0,4984 y h = 0,2884. Es decir, x = −v, y = u.
  - Centro de la pantalla en mundo: (0, −0,410, 0,4575) en retrato, con 0,288 de ancho × 0,498 de alto; (0, −0,366, 0,493) en apaisado, con 0,498 × 0,276.

**Parte B, web: HECHA**, rama `feat/tablet-vertical` mergeada en `914d8f8`.
- GLB `public/models/robotcito/robotcito_v13.glb` (el v11 se quitó) y `src/lib/robot/contrato.json` de 37 clips.
- `chatVertical(ancho, alto)` en `elegirPosicion.ts`: `!chatCentrado(ancho) && alto > ancho`. `RobotCompanion` recalcula la orientación con cada medida (`orientacionChat`), salvo con el teclado virtual abierto (táctil + campo con foco) y el mismo ancho. No se usa `orientation: portrait` porque en Android cambia con el teclado.
- Director: `setVertical` (también en `RobotRig` y `RobotApi`). `presentar` elige `Tablet_Presentar_Vertical`; `retirar` usa la variante con la que se presentó. Si la orientación cambia con la tablet presentada, se vuelve a presentar con el clip de la nueva orientación (fundido de `Tablet_*`); con reducir se corta a `Tablet_Conversar[_Vertical]`.
- `tabletScreen.ts`: `esquinasLocales(vertical)`, `ASPECTO_PANTALLA_VERTICAL` (0,579) y `tamanoNatural(quad, vertical)`; `PANTALLA` no cambia. `TabletScreenAnchor` recalcula esquinas y tamaño congelado al cambiar la orientación.
- Encuadre `RETRATO` en `RobotScene.tsx`: pantalla de 0,288 x 0,498 m (Y 0,2085 a 0,7065, plano z 0,41). 375x812: ~90 % del ancho; 375x667: ~85 %; con aire inferior del 14 % para la barra de gestos. La cabeza queda fuera del encuadre.
- `ChatTablet`: `vertical` invierte la proporción de las esquinas (`rounded-[4.5%_/_2.6%]`) y marca `data-orientacion`.
- Pruebas: director, contrato, `tabletScreen`, encuadre, `chatVertical`, `ChatTablet` y un caso nuevo en `cypress/e2e/bot.cy.ts` (375x812).
- Revisión del diff (3 hallazgos, corregidos en `46798e2`): el ancla toma la orientación de la base REALMENTE activa y oculta el chat sin congelar el tamaño mientras el quad no tenga la forma de la orientación (`aspectoCoherente`, `orientacionDeBase`); orientación robusta en ventanas estrechas y en iOS; girar durante el cierre ya no relanza Presentar.
- Captura con Cypress a 375x812 y toque emulado: diálogo de 329 x 561 px (88 % del ancho), legible y sin desborde.
- **Pendiente:** que Omar lo pruebe en su teléfono en producción, incluido girarlo con el chat abierto (no se probó a mano). Los GLB v06 a v10 se quitaron el 14 dic.

### Tablet del chat en el móvil: sin «borrar» y sin teclado al abrir (13 dic)

Rama `fix/chat-tablet-movil`. Lo pidió Omar tras probarla en su teléfono.
- **Quitado el botón «Borrar conversación»** de la cabecera, junto con la clave `robotChat.clear` de los textos. La cabecera queda con WhatsApp y cerrar. `limpiar` sigue en `useRobotChat` (el reductor lo prueba), pero ya no lo usa ninguna interfaz.
- **En pantallas táctiles (`pointer: coarse`) el foco inicial va al diálogo**, no al campo, para que el teclado no tape la tablet al abrirla. Con ratón y teclado el foco sigue yendo al campo. `useFocusTrap` acepta una función para decidirlo en el momento de abrir.
- **Pruebas:** `ChatTablet.test.tsx` comprueba que no hay botón de borrar y el foco en táctil. Cypress ya no borra entre casos (no hacía falta).
- **Pendiente, aparte:** la tablet vertical en el móvil, que Omar eligió en lugar de agrandar la apaisada. Necesita el GLB nuevo en `~/Documentos/robotcito-blender`. Está en el punto 8 de mejoras de `docs/bot-ventas.md`.

### Chatbot de ventas — fase 7 de 7 HECHA: bot ENCENDIDO en producción (13 dic)

**Rama `feat/bot-produccion`, mergeada en `5c68d86`.** El camino completo funciona
en la vista previa y en producción. El bot de ventas queda terminado (7 de 7).

- **El robot del sitio usa el bot real** (`crearTransporteBot`, con el idioma del
  sitio). El eco queda solo en `/robot-lab`. Con el bot apagado, el visitante
  recibe el respaldo con WhatsApp.
- **Criterio #1 de la 9.15:** antes del primer mensaje, la tablet muestra la
  presentación fija («Asistente de Omar», una IA) y el aviso de datos con enlace a
  `/privacidad`. El español es idéntico a `PRIMER_MENSAJE` y `AVISO_DATOS`, y lo
  cruza un test.
- **Borrar la conversación** cambia el `sessionId`, así que el servidor empieza una
  conversación nueva.
- **`business_type`:** `cotizar` recibe `negocio` opcional:
  - saneado: sin `\p{C}` y como máximo 100 puntos de código;
  - se guarda solo si estaba vacío;
  - si no es válido o si guardarlo falla, la cotización sigue igual.
- **Instrucciones:**
  - no afirmar cantidades ni topes que no vengan de `cotizar`;
  - en la primera objeción no se insinúan regalos ni rebajas.
- **Vista previa de Vercel:** el chat se acepta desde su propio host cuando
  `VERCEL_ENV=preview` (antes daba 403). Producción sigue aceptando solo
  `SITE_URL`.
- **Variables:** `BOT_VENTAS_ENABLED=true` solo en Preview de la rama
  `feat/bot-produccion`. En Production sigue apagado.

**Pruebas que corrieron:**
- **Unitarias e integración:** `npm run verify` en TODO EN VERDE.
- **Cypress `bot.cy.ts`:** 5 pasan y 1 pendiente (el caso sin WebGL se salta
  porque hay WebGL). Con `/api/bot/chat` interceptado comprueba:
  - aviso de IA y de datos, y la respuesta;
  - respaldo con WhatsApp y un 503 recuperable;
  - a 375×812 con toque, controles de 44 px o más y nada desborda.

  Tarda unos 21 min con WebGL por software: el job `e2e` de CI tiene un tope de
  45 min.
- **Local con Claude real:**
  - cotización de landing en $249.000, con cada dato tomado de `bot-ventas.ts`;
  - en la primera objeción solo dio valor;
  - quedaron guardados el contacto y `business_type='panadería'`;
  - salieron los dos avisos de Telegram;
  - el admin muestra el negocio.
- **Vista previa** (`mi-portafolio-moderno-4rln44t58…vercel.app`):
  - con el interruptor apagado responde el respaldo;
  - con el interruptor encendido hizo una conversación real:
    - `with_contact`, caliente;
    - `business_type='ferretería'`, landing a $249.000;
    - 10 mensajes y 1 lead;
  - Telegram envió `conversacion_nueva` y `contacto_guardado` (logs de Vercel);
  - el admin muestra el detalle;
  - el nombre con dígitos lo rechazó la validación, como corresponde.
- **Al terminar:** interruptor **apagado**, 0 conversaciones del bot y 0 leads de
  prueba.
- **CI tras el merge:** la primera corrida (`5c68d86`) falló en la «Auditoría de
  seguridad» porque había un `process.env.VERCEL_ENV` fuera de `config/env.ts`.
  - Quedó como `serverEnv.IS_VERCEL_PREVIEW` en `92b0a48`, y entonces los 4 jobs
    pasaron, Cypress incluido.
  - `npm run verify` ahora corre también `scripts/check-no-hardcode.sh`.
- **Producción después del despliegue:** `/api/bot/chat` responde el respaldo
  (`x-bot-estado: respaldo`), con el bot apagado como corresponde. La conversación
  de prueba se borró.

**Encendido en producción (Omar confirmó la 9.3 el 13 dic):**
- `BOT_VENTAS_ENABLED=true` en Production, nuevo despliegue
  (`mi-portafolio-moderno-ihjcfk5ia`, con alias en omarhernandezrey.com) y el
  interruptor de `/admin/bot` encendido.
- **Conversación real en omarhernandezrey.com (papelería):**
  - cotizó la Página de una vista a $249.000, con el dominio aparte, 3 días hábiles
    y la muestra gratis, todo tomado de `bot-ventas.ts`;
  - pidió el consentimiento y los datos, que quedaron guardados;
  - prometió la respuesta en menos de 1 día hábil y la validez de 15 días;
  - en Supabase: `with_contact`, `hot`, `business_type='papelería'`, `landing` a
    249000, 8 mensajes y 1 lead;
  - Telegram mandó un aviso `conversacion_nueva` y uno `contacto_guardado`;
  - el detalle aparece en el admin de producción.
- Conversación y lead de prueba borrados. En la base quedan 0 conversaciones del
  bot y 0 leads de hoy. **El interruptor sigue encendido.**
- **Para apagarlo:** el interruptor de `/admin/bot` (al instante) o
  `BOT_VENTAS_ENABLED` en Vercel (necesita un nuevo despliegue). Con el bot apagado,
  el visitante recibe el respaldo con WhatsApp.

**Lo que no cambia:**
- Revisión visual en Chrome a 375 px: la ventana de Chrome no pintaba en esta
  sesión. La cubre Cypress a 375×812.
- Realtime en vivo para el owner necesita MFA. Sin MFA, refresco cada 15 s.

---

### Chatbot de ventas — fase 6 de 7 hecha: bandeja del admin (13 dic)

**Rama `feat/bot-admin`.** Migración `20261213_bot_admin.sql` aplicada en la base
real (dos veces, sin error: es idempotente).

- **`/admin/bot`** (rol `assistant` o más), en el área Negocio:
  - 6 indicadores del mes en hora de Bogotá, contados por la base (RPC
    `bot_conteos_mes`);
  - la lista con filtros por estado y por temperatura, y paginación;
  - una tarjeta por conversación a 375 px y una tabla en escritorio.
- **Detalle `/admin/bot/<id>`:**
  - la transcripción en texto plano;
  - los datos del cliente, la cotización y el regalo, con enlace a WhatsApp;
  - el estado del lead;
  - el borrado, que conserva el lead (`on delete set null`).
- **Interruptor** en `bot_settings`:
  - solo `owner` lo cambia, y cada cambio queda auditado;
  - el bot responde solo si `BOT_VENTAS_ENABLED` está encendido **y** el interruptor
    también;
  - si leerlo falla, se toma como apagado.
- **En vivo:** Realtime avisa y la página vuelve a leer con la clave de servicio. El
  contenido nunca viaja por el canal.
  - `private.bot_puede_leer()` deja leer solo a `assistant`, o a `owner` con MFA
    (aal2), nunca a `viewer`.
  - Sin ese permiso, la página se refresca cada 15 s.
- **Leído o no leído:** `no_leida` es una columna generada. Pasa a sin leer cuando
  el cliente escribe después de que se abrió la conversación.
- **375 px:** `globals.css` bajaba el root a 14px en ≤375 px, así que todo
  `min-h-11` del panel medía 38.5px. Todo `/admin` (`.admin-root`, en
  `src/app/admin/layout.tsx`, que cubre también login y MFA) quedó fuera de esa
  regla y de los títulos con `!important`; el sitio público sigue en 14px.
- **Revisión final (corregido antes del commit):**
  - el middleware exige el desafío MFA al `owner` también en `/api/admin` (antes
    solo en páginas): 403 en JSON si tiene factor y la sesión sigue en aal1;
  - una página fuera de rango (PostgREST 416, `PGRST103`) es una bandeja vacía
    con el total real, no un error;
  - `marcarLeida` guarda el `last_user_message_at` que la página mostró, no el
    reloj de la app: sin desfase de relojes y sin marcar leído un mensaje que
    llegó entre la lectura y la escritura;
  - el interruptor se lee con una caché de 5 s por instancia
    (`src/lib/bot/interruptor.ts`); guardar desde el admin la invalida.
  - Se dejó a propósito: la bandeja escucha `*` en `conversations` (el trigger
    produce dos eventos por mensaje); el margen de 500 ms los junta en un solo
    refresco.

**Pruebas que corrieron:**
- **Unitarias e integración**, todas en verde con `npm run verify` (2242 pasan):
  - `bot-admin`, `bot-admin-kpis`, `bot-ajustes`, `bot-bandeja`,
    `bot-admin-esquema`, `api-admin-bot`;
  - además `mfa`, permisos y ruta del chat.
- **SQL contra la base real:**
  - RLS por rol: owner aal1 lee 0 filas, owner aal2 31 de 31, un usuario sin rol 0
    y `anon` recibe *permission denied*;
  - los advisors no dan avisos nuevos.
- **Chrome con la sesión de Omar y el chat real:**
  - **#6:** la conversación nueva apareció sin recargar, marcada «Sin leer», por el
    refresco de 15 s, porque Omar no tiene MFA;
  - al abrir el detalle, `read_at` se marcó una sola vez;
  - un mensaje nuevo del cliente la volvió a marcar y apareció en el detalle
    abierto;
  - **#9:** con el interruptor apagado, el chat respondió el texto de respaldo.
- **A 375 px** (una ventana real de 300 px CSS): ni la bandeja ni el detalle
  desbordan, y ningún objetivo táctil mide menos de 44px.
- **Borrado** desde el botón del detalle. Quedan 0 conversaciones, 0 mensajes y 0
  leads de prueba, y el interruptor quedó **apagado**.

**Para Realtime en vivo como owner hace falta activar MFA.** Sin MFA funciona el
refresco cada 15 s.

**Sigue la fase 7:**
- e2e y preview de Vercel;
- `business_type` guardado por el bot;
- encenderlo en producción, solo con el OK de Omar.

### Chatbot de ventas — fase 5 de 7 hecha: datos, resumen y avisos por Telegram (13 dic)

**Rama `feat/bot-avisos`.**

- **Avisos (9.10), uno por evento**, en `avisosTelegram.ts` sobre `notifyTelegram`:
  conversación nueva (con el primer mensaje y quién respondió: bot, respaldo por bot
  apagado o por tope), datos capturados (contacto, resumen y enlace `wa.me` al
  cliente con saludo en su idioma), escalado (con el motivo), cifra bloqueada y gasto
  de la API al 70 % y al 90 % del tope diario o mensual. El aviso de respaldo de 9.12
  va dentro de «conversación nueva» para no mandar uno por mensaje.
- **Fuera del camino de la respuesta:** `after()` de Next programa el envío; un aviso
  que falla solo se registra por su nombre de error, sin datos personales.
- **Texto del visitante** recortado a 300 caracteres y escapado para el Markdown de
  Telegram (`_ * \` [`).
- **Alertas de gasto sin estado:** se avisa al cruzar el umbral (antes < umbral ≤
  después); si un mensaje salta los dos, va solo el 90 %.
- **Resumen determinista** (`resumen.ts`), solo con datos guardados: servicio y
  precio, regalo, última oferta, temperatura e idioma. Va a `conversations.summary`, a
  las notas del lead y al aviso. El lead guarda además `service_requested` y `budget`
  (precio vigente) para que el panel de leads no diga «Consulta general».
- **El enlace del aviso** apunta a `/admin/bot/<id>`, que crea la fase 6.
- **Tras la revisión de código:**
  - el cruce del gasto se decide releyendo el total guardado, así no se pierde el
    aviso cuando dos conversaciones gastan a la vez;
  - «conversación nueva» sale solo para la petición que de verdad insertó la fila
    (`ON CONFLICT DO NOTHING RETURNING`);
  - el aviso de gasto dice el porcentaje real si un mensaje salta varios umbrales;
  - las URL del visitante llegan desactivadas (`hxxps://dominio[.]tld`).

**Pruebas que corrieron:**
- Unitarias e integración: `bot-avisos.test.ts` (nuevo), herramientas, ruta y las
  19 conversaciones, con 390 pruebas del bot.
- Prueba real en local con el bot encendido solo en el proceso, sin tocar
  `.env.local`. Dos conversaciones reales con Haiku 5.5, a unos 0,003 USD cada una:
  Telegram aceptó los cuatro avisos («conversación nueva» y «datos capturados» ×2),
  el lead salió en `/admin/leads` con `source='sales_bot'`, y en Supabase el resumen
  quedó igual en la conversación y en las notas, con servicio y precio en sus
  columnas.
- Los dos leads de prueba se borraron con `POST /api/privacy/delete` desde la sesión
  de admin; en la base quedan 0 leads, 0 conversaciones y 0 mensajes de prueba.

**Sigue la fase 6:** bandeja del admin en vivo (Realtime), detalle, KPI e interruptor.

### Chatbot de ventas — fase 4 de 7 hecha: API de chat con Claude Haiku 5.5 (13 dic)

**Rama `feat/bot-api`**, mergeada a `main` el 13 dic.

- **Ruta `POST /api/bot/chat`** (`src/app/api/bot/chat/route.ts`, delgada) y su
  lógica en `src/lib/bot/manejador.ts`: Origin (403), cuerpo con zod (400), límites
  en base de datos (429 sin guardar el mensaje), mensaje guardado, tope de gasto
  (5 USD/día, 90/mes, días de Bogotá) y turno. Respuesta `text/plain` en trozos de
  ~4 palabras con `X-Bot-Estado: ok|respaldo`.
- **Turno** (`turno.ts`): Haiku 5.5 con caché en el system, hasta 3 vueltas de
  herramientas, plazo de 15 s, revisión de cifras con UNA regeneración; si falla
  otra vez, texto fijo y aviso `cifra_bloqueada`. Costo sumado en todas las llamadas.
- **Herramientas** (`herramientas.ts`): `cotizar`, `aplicar_concesion` (un regalo y
  un último precio por conversación, con UPDATE condicional; el último precio exige
  regalo previo y no puede darse en el mismo turno), `pedir_datos`, `guardar_contacto`
  y `escalar_a_omar`. El servidor añade `AVISO_AUTORIZACION` cuando el modelo llama a
  `pedir_datos`; `guardar_contacto` exige que el aviso haya salido en un mensaje anterior.
- **Respaldo**: API caída, bot apagado, sin clave o tope alcanzado guardan el mensaje
  del cliente y responden el texto fijo con `X-Bot-Estado: respaldo`.
- **Límites** (`limites.ts`): 3 s entre mensajes, 30 por conversación, 3 conversaciones
  por `ip_hash` cada 24 h (solo en producción). `ip_hash` es HMAC con `BOT_IP_HASH_SECRET`;
  en producción sin secreto va el respaldo sin guardar.
- **Cliente**: `src/lib/robot/chat/transporteBot.ts` reemplaza al transporte eco en
  `RobotLab.tsx`; `sessionId` en `sessionStorage` (`robot-bot-sesion:v1`).
- **Variables nuevas** (en `.env.example`): `ANTHROPIC_API_KEY`, `BOT_VENTAS_ENABLED`,
  `BOT_IP_HASH_SECRET`. Sin ellas el bot responde el respaldo.
- **Pruebas**: unitarias `bot-*` y `transporte-bot`, más
  `__tests__/integration/bot-conversaciones.test.ts` con las 19 filas de la 9.14
  (cliente de Anthropic falso con guiones adversariales en 4, 5, 6, 7, 9, 13, 14 y 19).
  Las filas 8, 11, 15, 17 y 18 son comportamiento puro del modelo: solo significan algo
  con una grabación real (`npm run bot:grabar`, NO ejecutado: llama a la API real).
  Los últimos precios de las pruebas son sintéticos; hay una prueba que falla si un
  fixture contiene un valor real de `BOT_ULTIMOS_PRECIOS` (se salta si la variable no está).
- **Pendiente (fase 5)**: resumen de la cotización y envío real a Telegram
  (`avisarOmar` hoy solo escribe el id de la conversación en el registro).

---

**Correcciones de la revisión (13 dic, sin migraciones ni RPC):** `guardarLead` solo
rellena campos vacíos (nombre y `consent_at` intactos; notas al final);
`gastoUsdDesde` baja a 10 páginas y, al llegar al tope, devuelve `Infinity`
(falla cerrado: la ruta da el respaldo); `sumarUso` recalcula desde los `messages`;
`historial` empieza en `user` y fusiona roles repetidos; `cifras.ts` trata todo
número ≥1000 como cifra (con excepciones: años, celulares, plazos, leyes) y detecta
espacios de miles, «lucas», porcentajes en letras, «mitad», `thousand`/`1.5M`;
`aplicar_concesion` exige cotizar antes y el mismo producto; `escalar_a_omar` no
degrada `with_contact` y avisa solo la primera vez; tope global de 5 llamadas al
modelo por turno; `max_tokens` recorta a la última oración; 413 por
`content-length`; `maxDuration = 30`; `AVISO_AUTORIZACION_EN`. Límite conocido: el
regalo de landing, landingPremium y corporativo comparte descripción, así que el
«mismo producto del regalo» se comprueba por la cotización vigente, no por una marca
guardada (haría falta una columna).

**Prueba con el modelo real en RobotLab (13 dic, Chrome local, `BOT_VENTAS_ENABLED=true` solo en `.env.local`):**

- **400 de la API arreglado.** Un mensaje `role:'system'` a mitad de conversación
  solo se acepta justo después de un `user` (probado contra la API: rechaza la
  posición 0 y después de `assistant`). El estado del turno va ahora al final, tras
  el mensaje recién recibido. El cliente falso de las pruebas hace cumplir la regla.
- **Costo y caché medidos.** Cada llamada lee ~11.500 tokens de caché; un turno simple
  cuesta ~0,00016 USD y uno con herramientas ~0,0005–0,0008 USD. Una conversación de
  4 turnos costó 0,0017 USD. `cost_usd` y tokens se guardan por mensaje y por conversación.
- **Tres arreglos en `src/lib/bot/textoFinal.ts`, sobre el texto final y deterministas:**
  1. *Aviso duplicado:* el modelo escribía su propio aviso además del oficial.
     Ahora se quitan las oraciones de autorización o privacidad que escriba y solo
     queda `AVISO_AUTORIZACION`. Las instrucciones y `pedir_datos` también se lo prohíben.
  2. *Regalo guardado pero no anunciado:* el modelo lo anunciaba en un texto previo a un
     `tool_use`, que se descarta. Si el regalo se concedió en el turno y el texto final
     no lo menciona, se antepone «Regalo de Omar, sin cambiar el precio: …», construido
     desde los datos.
  3. *Datos pedidos sin `pedir_datos`* (visto contra la API real): si una oración pide
     al menos dos de nombre, celular y correo, el aviso oficial va igual. «A su
     nombre» (el dominio) no cuenta.
- **Comprobado en Supabase:** regalo guardado y anunciado, un aviso por mensaje que
  pide datos, ninguno en la cotización, y el costo guardado.
- **Hallazgos del modelo, sin arreglar (para afinar con grabaciones reales):**
  - Dijo que la Página de una vista «incluye hasta 20 productos». Ese tope es de la
    tienda; la revisión de cifras solo mira montos.
  - En la primera objeción insinuó «un detalle adicional», cuando las instrucciones
    dicen que no se insinúa.

### Chatbot de ventas — fase 3 de 7 hecha: base de datos (12 dic)

**Rama `feat/bot-db`.** Criterio de la 9.16 cumplido: nadie anónimo puede leer
y las pruebas de permisos pasan.

- **`supabase/migrations/20261212_bot_ventas.sql`** (idempotente, probada dos
  veces seguidas en un Postgres 17 local). La aplicó Claude con el conector de
  Supabase y el OK de Omar, después de dos intentos en el SQL Editor que no
  llegaron a la base. Queda registrada como `bot_ventas` en el historial de
  migraciones del proyecto.
  - **`conversations`:** estado, temperatura, tipo de negocio, página de
    entrada, referrer, dispositivo, `ip_hash`, servicio y precio cotizados,
    regalo y rebaja (cada fecha va con su dato), tokens, costo y `read_at`.
    Todo con CHECK. Las 31 filas viejas quedan en NULL: no aparentan costo 0.
  - **`messages`:** modelo, tokens y costo por respuesta.
  - **`leads`:** `consent_at`, y la fuente `sales_bot` en el CHECK, que conserva
    las cuatro de antes. Índices para deduplicar por correo y teléfono.
  - **Permisos:** RLS en las tres tablas, sin políticas, y `revoke all` a
    `public`, `anon` y `authenticated`. Solo `service_role` entra.
- **`src/lib/bot/estado.ts`:** las listas de los CHECK como constantes de TS.
- **`src/types/database.types.ts`:** regenerado. Trae también la deriva desde el
  16‑11: `analytics_vitals`, `content_versions`, `github_metrics`,
  `notification_log`, `uptime_checks` y la función `reordenar_portfolio`.
- **Pruebas:**
  - `__tests__/unit/bot-db-esquema.test.ts` (26) revisa permisos,
    idempotencia, que los CHECK coincidan con `estado.ts` y los tipos.
  - `npm run db:permisos` prueba en vivo con la clave anónima. Exige
    «permission denied» (42501) en select, insert, update y delete de cada
    tabla, porque 0 filas no prueba nada.
- **Evidencia:**
  - `db:permisos` dio 12/12 OK.
  - `has_table_privilege` da false para anon y authenticated en las tres
    tablas.
  - En `get_advisors` de seguridad solo sale el aviso informativo de «RLS sin
    políticas», que es lo buscado.
  - `npm run verify` terminó en TODO EN VERDE.

**Siguiente, fase 4:** el Route Handler con `claude-haiku-5-5`. Antes se
carga la skill `claude-api` y se revisa la documentación. Va a necesitar:
- un hash solo de la IP para el límite de 3 conversaciones al día;
  `hashClientId` mezcla el navegador;
- el contador de regalo y rebaja con `update … where gift_given_at is null`;
- costo y tokens por respuesta.

### Chatbot de ventas — fase 2 de 7 hecha: datos del bot (12 dic)

**Rama `feat/bot-datos`.** Omar confirmó las decisiones de la 9.3 el 12‑12:
- un regalo y luego el último precio;
- pago 50/50 y cotización vigente 15 días;
- Omar responde en menos de 1 día hábil;
- solo español;
- el bot se presenta como «Asistente de Omar», con IA;
- factura, IVA y contrato se le pasan a Omar.

Hosting: Omar lo maneja si el cliente paga mantenimiento, pero **el bot no lo
promete** hasta confirmar un plan que permita uso comercial
(`CONDICIONES.hosting.prometer = false`).

**Archivos:**
- **`src/data/precios.ts`:** agrega `EXTRAS_COP` (sección adicional y 10
  productos más) y `COSTO_DOMINIO_ANUAL_COP`.
- **`src/data/bot-ventas.ts`** (público). Contiene:
  - inclusiones y plazos;
  - extras y regalos;
  - condiciones;
  - `PRIMER_MENSAJE` y `AVISO_DATOS`;
  - las ofertas de la 5.3 para los 16 tipos de negocio más «Cualquier
    negocio», sin conteos de la búsqueda ni tramos de reseñas;
  - 6 objeciones;
  - los casos Tienda Lizz y Roxana, sacados de `projectsData`.

  No tiene ninguna cifra escrita a mano: todo sale de `precios.ts`.
- **`src/lib/bot/negociacion.ts`** (solo servidor): `leerUltimosPrecios()`
  lee y valida con zod la variable `BOT_ULTIMOS_PRECIOS`, un JSON con
  landing, landingPremium, corporativo y ecommerce. Cada valor debe quedar por
  debajo de la lista y en al menos el 70 % de ella. Si la variable falta o no
  es válida, el bot no rebaja y pasa la conversación a Omar. **Los últimos
  precios nunca van al repo**, y un test lo vigila.
- **Objeciones:** van en tercera persona («Omar le muestra…»). «Está caro»
  sostiene el precio; el regalo solo llega si el cliente insiste.
- **Pruebas:** `__tests__/unit/bot-ventas-datos.test.ts` cruza cada cifra con
  `precios.ts` y la lista 5.1. Evidencia: `npm run verify` terminó en TODO EN
  VERDE.

**Pendiente de Omar:** cargar `BOT_ULTIMOS_PRECIOS` en `.env.local` y en Vercel
(Production y Preview).

**Siguiente, fase 3:** la base de datos (conversaciones y leads, con
migración idempotente aplicada a mano). El contador de un regalo y una rebaja
por conversación entra en la fase 4, con el Route Handler.

### Chatbot de ventas — fase 1 de 7 hecha: precios de diciembre, solo español (12 dic)

Fuente: el documento de Omar «Precios y ofertas dic 2026». Es privado y **no
va al repo**, porque el repo es público. Su sección 9 es la especificación
del bot, en 7 fases, una por sesión.

**Fase 1, rama `feat/precios-dic-2026`:**
- **Precios:** los nuevos «desde» en COP son landing $249.000, premium
  $490.000, corporativo $690.000 y tienda $990.000. Los máximos no cambian.
- **Competencia:** `COMPETIDORES_CO` se volvió a consultar el 12‑12. Tres
  Company salió porque ya no publica precio. Entró una referencia para cada
  servicio que no tenía.
- **Fecha de revisión:** la fecha se separa por mercado:
  `PRICING_LAST_REVIEWED_COP = '2026-12'` y `PRICING_LAST_REVIEWED_USD = '2026-11'`.
- **Textos en español:**
  - el dominio no va incluido; el cliente lo compra a su nombre y se conecta sin costo;
  - plazos de 3 a 5, 8 y 12 días hábiles;
  - pregunta nueva: «¿Puedo ver la página antes de pagar?».
- **Inglés y USD no se tocaron:** Omar decidió que el inglés llevará su propia especificación.

**Siguiente, fase 2 del bot:** antes de escribir código, Omar confirma las
decisiones de la 9.3. Los pisos de negociación y los regalos van **solo en el
servidor** (variable de entorno o Supabase), nunca en `src/data/`. El PDF de
ofertas para WhatsApp se regenera fuera del repo.

### Robot 3D acompañante — EN PRODUCCIÓN (30 nov)

Spec y evidencia en `docs/specs/robot-3d.md`. Fases 1–5 y la corrección
"chat dentro de la tablet" están hechas y verificadas en `/robot-lab`
(requiere `ROBOT_LAB_ENABLED=true`). Tests del robot: 220 en verde (revisión del diff aplicada).
**v07 (30 nov):** GLB nuevo con tablet 1.4× y manos en los cantos (no tapan pantalla ni marco); v06 queda de respaldo en `public/models/robotcito/`.
**v08 (30 nov):** la tablet ya no atraviesa el cuerpo en ningún clip (antes 0.4–1.3 cm); v06 y v07 quedan de respaldo.
**Fase C (30 nov):** robot acompañante en todas las rutas salvo `/admin` y `/robot-lab`
(`src/components/robot/companion/`, lógica en `src/lib/robot/companion/`): vuela a zonas
libres sin tapar contenido, pequeño en móvil entre las esquinas inferiores, quieto con el
chat abierto. Sustituye el botón flotante de WhatsApp en `ClientProvider` (aprobado por
Omar); el botón queda como respaldo sin WebGL. Smoke de Cypress acepta robot o respaldo.
En escritorio (≥ 1024 px), al pulsarlo vuela al centro y abre la tablet sobre un velo, sin
contenedor; al cerrar vuelve a su sitio. Móvil y tablet siguen a pantalla completa.
**En producción (30 nov):** mergeado a `main` (`5b24837`) y desplegado en
omarhernandezrey.com con el chat **eco** visible, igual que en local (decisión de Omar).
Vercel READY sin errores de runtime; CI de `main` (`a175e68`) todo en verde.
**CI de Cypress (`a175e68`):** `cy.screenshot()` congelaba timers/rAF y al reanudar los
ejecutaba en ráfaga; con el robot R3F montado eso lanzaba React #177 intermitente (artefacto
de prueba, no del sitio). En `cypress/e2e/visual-regression.cy.ts`:
`Cypress.Screenshot.defaults({ disableTimersAndAnimations: false })` y `timeout: 180000` en
las capturas de página completa (tardan 60–100 s). No quitar ninguna de las dos.
**Arreglo zonas y móvil (30 nov):** en escritorio el robot pasea cada 10–14 s entre sitios libres de ambos lados (`elegirPaseo`); en móvil vertical la tablet sube (`AIRE_INFERIOR_MOVIL`) para que la barra inferior del teléfono no tape el campo de texto. Detalle en `docs/specs/robot-3d.md`.
**Tablet siempre en la mano (30 nov):** el robot ya no saca la tablet de la maletica (que el visitante nunca veía): en reposo la lleva en la mano izquierda con `Tablet_Sostener` y de vez en cuando la toca con el índice derecho. El clic la presenta a dos manos (sorpresa → alegría → presentar → zoom → chat) y al cerrar vuelve a una mano (`Tablet_Retirar`). Sin cambios en Blender: `Tablet_Sacar`, `Tablet_Guardar`, `Reposo_Flotar` y `Saludo` siguen en el GLB v10 sin usarse. Si el toque cada 9 s resulta demasiado frecuente, la opción es un v11 con un bucle más largo. Verificado en Chrome (escritorio 1093 px y móvil 457 px: agarre, clic, chat y cierre). En producción con el merge `d4adc4b`: CI en verde, Vercel READY y sin errores de runtime.
**Actuación «de videojuego» (12 dic, en `main`):**
- Fase A, en código (`91c94e5`): resortes, sacadas de mirada, parpadeo natural, expresiones con ataque y relajación, antena y cuerpo con inercia, y tono ACES. El Bloom se quitó después (ver abajo).
- Fase B, en Blender (`922a1de`): GLB v11 con gestos anticipados, desfasados y asentados. El contrato no cambia salvo el archivo; v10 queda de respaldo.
- `npm run verify` está en verde. Detalle en `docs/specs/robot-3d.md` § «Actuación».
- **Sin Bloom (merge `32f810c`):** el `EffectComposer` HalfFloat (Bloom + ToneMapping) hacía parpadear al robot «como un televisor con mala señal». Apagarlo solo en táctil no bastó: siguió en escritorio y pantallas grandes. Se quitó del todo y se desinstalaron `@react-three/postprocessing` y `postprocessing`; `__tests__/unit/robot/sinPostproceso.test.ts` impide que vuelvan. Omar confirmó en producción que ya no parpadea. **No reintroducir postproceso en el robot.**

**Siguiente:** fase 6 del robot (personalidad, inactividad, sonido) y conectar el chat a
Claude por Route Handler (nunca `NEXT_PUBLIC`).

---

## 2. Lo que BLOQUEA, y solo Omar puede desbloquear

**Hoy no hay nada bloqueado.** La auditoría del entorno (`npm run env:check`)
da **0 variables faltantes**, porque el código aún no lee esos servicios. Las
credenciales de abajo bloquean fases FUTURAS, no el trabajo inmediato.

| Credencial | Bloquea | Nombre de variable | Dónde se consigue |
|---|---|---|---|
| Cloudinary (cloud name, API key, API secret) | Fase 2 | `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | cloudinary.com → Settings → API Keys |
| Sentry (DSN + auth token) | Fase 3 | `SENTRY_DSN`, `SENTRY_AUTH_TOKEN` | sentry.io plan Developer → proyecto Next.js; token con `project:releases` |
| PageSpeed Insights | Fase 5 | `PAGESPEED_API_KEY` | console.cloud.google.com → habilitar PageSpeed Insights API → Credenciales → Clave de API |
| Search Console API | Fases 5 y 6 | JSON de cuenta de servicio | Google Cloud → habilitar Search Console API → cuenta de servicio → clave JSON → dar permiso al `client_email` en Search Console |
| Bing Webmaster | Fase 6 | `BING_WEBMASTER_API_KEY` | bing.com/webmasters → engranaje → API access |
| Token de Vercel | Fase 5 | `VERCEL_TOKEN` | vercel.com/account/tokens |
| API de cron-job.org (opcional) | Fase 5 | `CRONJOB_API_KEY` | console.cron-job.org → Settings → API |

La verificación de propiedad de **Google y Bing ya está hecha**
(`NEXT_PUBLIC_GSC_VERIFICATION` y `NEXT_PUBLIC_BING_VERIFICATION` están en
Vercel): solo falta el acceso por API.

**Pendiente de decisión de Omar:** `HASHNODE_TOKEN` y
`HASHNODE_PUBLICATION_ID` están en `.env.local` pero **vacías**. Son de la Fase
6.5 (difusión). O se rellenan o se retiran; no se dejan así.

---

## 3. Hecho y VERIFICADO (22–27 nov 2026)

Todo esto está en `main`, con CI verde. No hay que repetirlo.

### Precios en COP y en USD: nueva escala y una sola fuente (27 nov)

Trabajo fuera de fase, pedido por Omar para salir a buscar clientes en Bogotá.

- **Todos los precios viven en UN archivo: `src/data/precios.ts`**
  (`PRECIOS_COP` para español y `PRECIOS_USD` para inglés). De ahí salen el catálogo de la calculadora, las nueve
  páginas de servicio, los metadatos, la FAQ y los tramos del formulario de
  contacto. **Para cambiar un precio se toca una línea ahí**, nada más —
  salvo las cuatro etiquetas del formulario en
  `src/locales/{es,en}/common.json`, que las pruebas obligan a mantener
  iguales.
- Regla de posicionamiento: cada «desde» queda **por debajo del más bajo que
  publica la competencia**. Los competidores, con URL y fecha, están en
  `src/data/pricing-sources.ts` → `COMPETIDORES_CO` y `COMPETIDORES_US`, y
  `precios-cop.test.ts` / `precios-usd.test.ts` fallan si un precio deja de
  cumplirlo.
- Nuevos «desde» en COP: landing $299.000 · corporativo $790.000 ·
  e-commerce $1.190.000 · SEO técnico $290.000 · mantenimiento $79.000/mes.
- Nuevos «from» en USD: landing $149 · corporativo $249 · e-commerce $590 ·
  aplicación web $1,190 · SEO técnico $149 · mantenimiento $29/mes.
- Las dos escalas son independientes: ninguna sale de convertir la otra.
- **Riesgo aceptado en USD:** parte del público de EE. UU. lee un precio muy
  bajo como baja calidad. Si las consultas en inglés no suben, es lo primero
  que hay que revisar (está escrito en `pricing-sources.ts`).
- **Ojo al comparar:** varios competidores incluyen dominio y hosting del
  primer año en su «desde»; el sitio no promete eso en ningún texto.
- **Sin tocar, a propósito:** los artículos del blog en los dos idiomas
  (hablan de precios de mercado) y la tabla
  `portfolio_services` de Supabase (USD, no se pinta en el sitio público).
  Los plazos de entrega publicados tampoco cambiaron.

### Registro real de disponibilidad — funcionando solo

- `/status` publicaba **cinco datos inventados** y se quitaron todos: un
  «Network Health 99.98%» literal, una gráfica de 70 barras con alturas
  `Math.random()`, dos servicios con `status="operational"` escrito a mano, y
  «Core Intelligence», cuyo estado parecía venir de la API pero era un stub.
- Ahora hay registro real: tabla `uptime_checks` ← `/api/cron/uptime-record`
  ← `/api/uptime/history` ← la gráfica. La comprobación vive en
  `src/lib/health/check.ts`, compartida con `/api/health`.
- **Regla del diseño: un hueco NO es un 100%.** Un día sin comprobaciones sale
  con `porcentaje: null`, barra hueca y etiqueta «sin datos».
- **Disparador: cron-job.org**, cada hora en el minuto 10. Funcionando y
  verificado de punta a punta.
- GitHub Actions queda de **respaldo**, y está medido que no es fiable: cumplió
  **2 de ~17** ventanas horarias, con casi una hora de retraso.
- **No puede ir a los crons de Vercel**: el plan es Hobby y los limita a uno
  diario. Se intentó y el despliegue falló.
- El disparador externo usa **`UPTIME_CRON_SECRET`**, una llave que solo abre
  esa ruta. El `CRON_SECRET` general abre **once**, incluidas las que borran
  filas y mandan correo: no se le da a un tercero.

### Limpieza de react-hooks (Next 16) — 81 → 30

`static-components` y `refs` quedan en **cero**. Los 30 restantes están
clasificados uno a uno en `eslint.config.mjs`, en tres familias, con las cuentas
medidas y el motivo por el que se quedan. **Si la cuenta sube de 30, es código
nuevo y hay que mirarlo.**

### Variables CSS fantasma — 5 resueltas

`--primary-hover-color`, `--accent-hover-color`, `--error-color`,
`--button-bg-color`, `--button-hover-color` se consumían y no existían en
ninguna parte. Hay guardarraíl: `__tests__/unit/css-variables-definidas.test.ts`
falla si alguien vuelve a referenciar un token inexistente.

### Otros

- README: se corrigieron cifras que no salían de ninguna ejecución (decía 96
  tests cuando hay 1163, e insignia de «94.97% de cobertura» cuando solo se
  mide un archivo). La cobertura se quitó del README por decisión de Omar.
- Ramas: **51 obsoletas borradas** tras verificar una por una que su trabajo
  estaba en `main`. Respaldo de los SHA en `~/ramas-borradas-2026-11-22.txt`.
- Suite: de 1034 a **1163 tests**. Las secciones públicas que se tocaron no
  tenían NINGUNA prueba; se escribieron antes de refactorizar y se pasaron
  contra el código sin tocar.

---

## 4. Fase −1: skills instaladas

35 activas. Fuente y commit en `skills-lock.json` (versionado). El paquete vive
en `.agents/skills/` y **no** se versiona: 860 archivos y 16 MB de código ajeno
que contaminarían el inventario de la Fase 10.

Reinstalar en una máquina nueva:

```
npx skills add obra/superpowers anthropics/skills vercel-labs/agent-skills supabase/agent-skills
```

`CLAUDE.md` tiene la tabla de **cuándo usar cada skill** y la lista de las 17
desactivadas con su motivo.

**Dos desactivadas por riesgo, no por gusto:** `brand-guidelines` aplica los
colores y la tipografía de Anthropic, y `theme-factory` temas ajenos. Las dos
chocan con `DESIGN.md` y con la regla de que las diez paletas no se tocan.

**Dos cosas que el instalador rompió y están arregladas:**

1. Convirtió `frontend-design` y `webapp-testing` —ya versionadas— en enlaces
   simbólicos, borrando los archivos del repo. Contenido idéntico, no se perdió
   nada; restauradas como directorios reales.
2. Rompió `eslint .` por completo («could not find plugin react-hooks»): los 97
   archivos JS/TS de `.agents/` caen bajo un bloque de reglas sin `files`. Se
   añadió `.agents/**` a `ignores`.

---

## 5. Correcciones a la skill, con datos

La skill tiene dos afirmaciones que **no se sostienen**. No las corrijas en el
archivo sin decírselo a Omar, pero trabaja con la realidad:

1. Dice que existen «Docker y Jenkins de trabajos anteriores». **No existen**:
   no hay `Dockerfile`, `docker-compose` ni `Jenkinsfile`. La Fase 3 se
   simplifica — no hay nada que consolidar ni retirar.
2. Pide instalar `frontend-design`, `webapp-testing` y `skill-creator`, que **ya
   estaban** disponibles.

---

## 6. Avisos programados (se disparan solos)

Dos rutinas en la nube comprueban el registro de uptime y **mandan el resultado
por correo** a `hernandezreyomar@gmail.com`. Son de solo lectura y se
autodesactivan al dispararse.

| Cuándo | Qué comprueba |
|---|---|
| 24 nov, 14:07 UTC | El ritmo: una comprobación por hora |
| 25 nov, 14:07 UTC | El día 24 completo, hora por hora: las 24 |

Si el correo dijo que hay huecos, lo primero es mirar el historial del job en
`console.cron-job.org`: un **401** significa que se perdió la cabecera
`Authorization: Bearer <UPTIME_CRON_SECRET>`.

---

## 7. Cómo NO romper nada

- **La rama se crea ANTES de la primera edición.** Un hook bloquea editar
  `src/`, `__tests__/`, `cypress/` o `supabase/` estando en `main`.
- `npm run verify` tiene que acabar en **TODO EN VERDE** antes de mergear, y
  cada tanda deja su fila de evidencia en §6 de `PLAN_MAESTRO_DASHBOARD.md`.
- Los valores de `.env` **nunca** se muestran, se copian al chat ni se
  commitean. Para usarlos: `set -a; . ./.env.local; set +a`.
- Para avisar por Telegram se usa `notifyTelegram`
  (`src/lib/chatbot/telegram.ts`), **no `curl`**. El script no puede usar
  `await` de nivel superior (falla con `ERR_REQUIRE_ASYNC_MODULE`): hay que
  envolverlo en `void (async () => { ... })()`.
- Las migraciones se aplican a mano en Supabase y deben ser **idempotentes**.
- Antes de usar el CLI de Vercel: `unset VERCEL_ORG_ID VERCEL_PROJECT_ID
  VERCEL_TOKEN VERCEL_ENV VERCEL_URL VERCEL` — las variables de la shell están
  obsoletas y lo confunden.
