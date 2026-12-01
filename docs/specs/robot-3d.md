# Spec — Robot 3D interactivo (Robotcito)

**Rama:** `feat/robot-3d-interactivo` · **Estado:** fases 1–5 + corrección "chat en la tablet" implementadas y verificadas en `/robot-lab` (sin commitear). Fases 6–9 pendientes.

## Objetivo
Un personaje 3D que acompaña al visitante por la web (vuela a zonas libres de la pantalla) y abre el chat del asistente **dentro de la pantalla de la tablet física que sostiene**. No es un chatbot convencional, ni un avatar 2D, ni una ventana flotante.

## Lo que no se toca
- `public/models/robotcito/robotcito_v08.glb` (versión vigente: tablet 1.4×, agarre por los cantos laterales y sin roce con el cuerpo), `src/lib/robot/contrato.json`. `robotcito_v06.glb` y `robotcito_v07.glb` se conservan como respaldo (retirarlo lo decide Omar).
- `src/components/shared/Card.tsx`, resto del portafolio. `WhatsAppFloatingButton.tsx` no se modifica: ya no se monta siempre (Omar aprobó retirarlo del `ClientProvider`), pero sigue como respaldo sin WebGL o si el modelo falla.
- Sin claves de API en cliente, `NEXT_PUBLIC_*`, archivos públicos ni GLB (fase 7: Route Handler).

## Arquitectura
| Pieza | Archivo | Papel |
|---|---|---|
| Máquina de estados | `src/lib/robot/robotMachine.ts` | 16 estados con prioridad; secuencias de apertura/cierre cancelables y reanudables; `zoomObjetivo` |
| Director | `src/lib/robot/robotDirector.ts` | Traduce estado → clips reales del GLB (un solo mixer) |
| Superficie proyectada | `src/lib/robot/tabletScreen.ts` + `src/components/robot/TabletScreenAnchor.tsx` | Cada frame proyecta las 4 esquinas de la pantalla (hueso `tablet`, `TB_Fondo` v07 ±0.2744 × ±0.1694, z 0.0117) y escribe una homografía `matrix3d` en el div del chat |
| Cámara | `src/components/robot/RobotScene.tsx` (`primerPlano`, `posicionCamara`) | Interpola encuadre completo ↔ primer plano "tablet + cara" (ancho visible 0.72 m en el plano de la tablet: pantalla ~76–80 % del escenario y manos visibles en los cantos) |
| Chat (UI) | `src/components/robot/chat/ChatTablet.tsx`, `useRobotChat.ts` | HTML/React real, siempre montado; visible solo con `pantallaLista` (chat abierto y zoom ≥ 0.98) |
| Lógica del chat | `src/lib/robot/chat/*` | Validación (zod), reducer, persistencia en `sessionStorage` (`robot-chat:v1`), transporte con timeout |

**Por qué no drei `<Html>`:** crea otra raíz React (pierde next-intl) y no respeta la escala del hueso durante Sacar/Guardar.

## Flujo
- **Reposo:** `Reposo_Flotar`, tablet guardada (escala del hueso 0.001).
- **Apertura (CLIC):** sorpresa 0.6 s → alegría 0.7 s → sacar 2.5 s (`Tablet_Sacar`) → presentar 1.5 s (`Tablet_Presentar`) → zoom 0.5 s (`Tablet_Conversar` + primer plano) → UI.
- **Cierre (✕, Escape, watchdog):** ocultar 0.25 s → alejar 0.5 s → retirar 1.5 s (`Tablet_Retirar`) → guardar 2.5 s (`Tablet_Guardar`) → `Reposo_Flotar` / IDLE. El historial queda en la sesión.
- **Cancelar/reanudar:** cancelar en sorpresa/alegría vuelve directo a reposo; desde sacar en adelante entra al cierre. CLIC durante el cierre reabre (ocultar/alejar/retirar → presentar; guardar → sacar).
- **Movimiento reducido:** cortes directos (abre en `Tablet_Conversar` con zoom 1; cierra en `Reposo_Flotar`).

## Criterios de aceptación (verificados en Chrome, 30 nov 2026)
| # | Dado / cuando / entonces | Evidencia |
|---|---|---|
| 1 | Al hacer CLIC, el robot saca la tablet | Bases Reposo_Flotar → Tablet_Sacar → Tablet_Presentar → Tablet_Conversar; escala 0.001 → 1 |
| 2 | La tablet mira al visitante | dot(normal, cámara) 0.976 (escritorio) / 0.982 (móvil) |
| 3–4 | El chat está dentro de la pantalla, con su perspectiva y escala | Error máx. por esquina 1.49 px (1152×606) / 0.9 px (400×536) |
| 5 | El robot queda detrás, sosteniéndola sin tapar pantalla ni marco | v07: manos en los cantos laterales; 0 huesos de dedo/pulgar delante de la pantalla (z local ≤ −0.016); `91_validar_agarre.py`: 0 vértices de mano en la zona en `Tablet_Conversar` |
| 6 | Se escribe y envía | Clic real, teclado, Enter; respuesta del transporte de eco |
| 7 | La UI no se despega | Error ≤ 1.5 px durante el loop; oculta durante Sacar/Retirar/Guardar |
| 8 | Al cerrar, la tablet se guarda | ocultar → alejar → retirar → guardar → Reposo_Flotar, IDLE, escala 0.001; foco vuelve a "Hablar con el asistente" |
| — | Sin desajuste de hidratación | Historial hidratado tras montar; sin errores con historial guardado |

**Limitación conocida:** en escenarios apaisados y bajos (escritorio con poca altura) el primer plano prioriza la legibilidad del chat y recorta la cara (solo se ve el visor). En escenarios verticales la cara se ve completa.

## Robot acompañante (fase C, 30 nov 2026)
| Pieza | Archivo | Papel |
|---|---|---|
| Montaje | `src/components/robot/companion/CompanionLoader.tsx` (desde `ClientProvider`) | En reposo del navegador detecta WebGL (`src/lib/robot/webgl.ts`): robot o `WhatsAppFloatingButton` de respaldo. Nada en `/admin`; en `/robot-lab` solo el robot del banco (`src/lib/robot/companion/rutas.ts`) |
| Sitio libre | `src/lib/robot/companion/elegirPosicion.ts` + `companion/obstaculos.ts` | Candidatos en márgenes y esquinas inferiores (móvil < 768 px: robot pequeño, solo esquinas inferiores); puntúa la fracción tapada (muestreo 6×6) + distancia, con histéresis que nunca deja el robot tapando contenido si hay un sitio libre |
| Vuelo | `src/lib/robot/companion/vuelo.ts` + `RobotCompanion.tsx` | Resorte crítico (sin rebote), pesos `Mover_*` según velocidad, `Propulsion_Inicio/Fin`. Arriba/Abajo tienen un solo dueño por fotograma (scroll o vuelo) para no dejar pesos pegados. Movimiento reducido: salta sin volar |
| Chat | mismo `ChatTablet` | Bajo `lg` (1024 px) el panel ocupa la pantalla al pulsar. En escritorio el robot vuela primero al centro (`puntoCentro`) y al llegar saca la tablet en un lienzo transparente a pantalla completa (sin recortar brazos) sobre un velo `secondary-bg/70` con desenfoque. `RobotScene` encuadra por alto con la tablet como referencia (`ESCRITORIO`: aspecto 0.7, base 0.17; el casco puede recortarse arriba) y `TabletScreenAnchor` maqueta el chat a 1/0.8 de su tamaño (`DENSIDAD_ESCRITORIO`) para que quepa entero; pulsar fuera de la tablet cierra como la X. Al cerrar vuelve al sitio que tenía antes del clic. Con el chat abierto no vuela: solo cara y llama |

Verificado en Chrome (984×526 y 495×536, el mínimo de la ventana): vuelo ~2 s a la zona menos tapada; tras scroll y vuelo el chat abre con la pantalla dentro del escenario (45→424 px de 526); `/servicios` y `/blog` con robot, `/robot-lab` y `/admin` sin compañero; consola sin errores.

**Chat centrado en escritorio (30 nov 2026):** sustituye la tarjeta con borde de la esquina, que recortaba la cabeza. Verificado en Chrome a 1520×886: vuelo de (1364, 694) al centro (690, 355), columna de 443 px centrada con cara, tablet, campo y Enviar visibles; clic en el velo → guarda la tablet y vuelve a (1364, 694). A 495×686 sin cambios: pantalla completa, sin vuelo y velo oculto. Con 646 px de alto la pantalla de la tablet queda justa (el campo se ve a medias). Consola sin errores.

**Ajuste (30 nov 2026):** la columna recortaba los brazos y el chat se veía ampliado. Ahora lienzo a pantalla completa, encuadre por alto y densidad 0.75 solo con ancho ≥ 1024. Verificado en Chrome a 1229×577: robot entero, tablet con margen inferior, cabecera, mensaje, WhatsApp, campo y Enviar visibles; clic fuera → cierra y vuelve a su sitio. A 495×542 sin cambios (escala 1:1). Contrapartida: en escritorio el texto `text-xs` se ve a ~9 px.

**Pantalla de la tablet (30 nov 2026):** la barra grande «Hablar con Omar por WhatsApp» tapaba la conversación; se retira (aprobado por Omar) y queda un botón de icono `FaWhatsapp` en la cabecera, con pulso `motion-safe:animate-ping` y el token `whatsapp` (`--whatsapp-color`). El diálogo usa `rounded-[3%_/_4.5%]` para que el contenido no asome por las esquinas redondeadas. Con puntero fino los controles bajan a 36 px (en táctil siguen en 44 px); barras de desplazamiento finas u ocultas; al reabrir, el historial baja al último mensaje. Los botones llevan `p-0`/`py-0` para anular el relleno global de `button` en móvil (`globals.css`, ≤ 768 px), que dejaba los iconos en 4 px. Encuadre de escritorio más cercano: aspecto 0.7, base 0.17, densidad 0.8. Verificado en Chrome a 1229×577 (tablet 288×165, historial 99 px, entera y con aire debajo) y a 495×574 (iconos de cabecera 18/20/18 px, Enviar 36 px).

**Zoom del navegador (30 nov 2026):** con zoom al 150 % la ventana medía 1024 px y el lienzo 1013 (sin la barra de desplazamiento): el compañero abría el chat en modo escritorio, pero cámara y ancla usaban el encuadre móvil y la tablet salía gigante y cortada. Ahora `RobotCompanion` pasa `escritorio={chatCentrado(viewport.ancho)}` a `RobotScene`, que lo usa en `Encuadre` y `TabletScreenAnchor`; sin la prop (`/robot-lab`) se deduce del lienzo como antes. Verificado a 1024×481: tablet 239×137, entera y con la cara encima, en la misma proporción que al 100 %.

**Zoom 175 % y 125 % (30 nov 2026):** a 175 % (878×409) la ventana baja de 1024 y el chat usa el encuadre móvil, que se ajustaba solo por ancho: en un apaisado tan bajo la cabecera de la tablet (y su X) quedaba fuera, por encima del borde. `PRIMER_PLANO.medioAltoMinimo` (0.21 m) garantiza que el plano de la tablet llegue al menos a 0.69 m, por encima de su borde superior (0.637). Lo cubre `__tests__/unit/robot/encuadre.test.ts` (vertical, horizontal, 175 % y escritorio 125 %). Verificado: 175 % → tablet 526×274, X en y=61, entera; 125 % (1233×575, escritorio) → tablet 286×163, entera y con la cara encima.

**Móvil a 375 px (30 nov 2026):** con `anchoVisible` 0.72 la pantalla ocupaba ~71 % del ancho y la conversación solo mostraba ~1,5 líneas (30–40 px). Decisión de Omar: acercar la cámara solo en móvil (`PRIMER_PLANO.anchoVisibleMovil` 0.6, pantalla ~91 % del ancho); las manos quedan recortadas en los cantos. Escritorio sigue con 0.72. Medido con GPU real: 375×667 → diálogo 321×182, conversación 71 px; 375×812 → 320×182, 61 px; controles de 44 px, sin desborde horizontal. El título del chat lleva `!text-xs` porque `globals.css` fuerza `h2 { 1.5rem !important }` a ≤375 px y lo truncaba. Horizontal (667×375 y 812×375): manda `medioAltoMinimo`; la tablet sale entera con las manos visibles, diálogo 482×252 y conversación de 136 px; la cara no entra en el plano. La perspectiva aplasta la cabecera (44→38 px en pantalla): en táctil horizontal la cabecera y sus botones miden 52 px de maqueta y quedan en 45. Las alturas táctiles del chat van en px y no en rem, porque `globals.css` baja `html` a 14 px en pantallas de 375 px o menos y `h-11` se quedaba en 38,5 px (le pasaba al enlace de WhatsApp y al campo de texto). Medido: todos los controles miden unos 44 px en 375×667, 375×812, 667×375 y 812×375.

**Tablet a 768 px (30 nov 2026):** en 768×1024 la cámara cercana de teléfono cortaba los ojos y el marco de la tablet; ahora el ancho visible pasa poco a poco de 0.6 (aspecto ≤0.56) a 0.72 (≥0.75), así que la tablet vertical conserva el encuadre anterior (conversación de 190 px, controles de 44). En 1024×768 táctil entra en modo escritorio y la reducción al 80 % dejaba los controles en 35×41; `TabletScreenAnchor` solo la aplica con `pointer: fine`, y ahora los controles miden 44–51 px y la conversación 89 px. En 1024×600 la conversación quedaba en 41 px (~1,5 líneas) porque el encuadre de escritorio enseña el robot entero. Con puntero táctil, `primerPlano` usa ahora el ancho visible del primer plano (0.72 m, con alto mínimo de 0.42 m) y conserva la base de escritorio (0.17), porque en esa pose la tablet queda unos 10 cm más abajo; con la base de móvil se cortaba el borde inferior. Resultado: conversación de 282 px en 1024×600 y de 284 px en 1024×768, con la tablet entera, controles de 45–48 px y la cara recortada arriba. Con ratón no cambia nada (`usePunteroTactil` y `densidadDeEscritorio` en `punteroTactil.ts`). En 1366×1024 (iPad Pro) el chat se estiraba a 1000 px de ancho con mucho vacío; ahora la pantalla tiene un tope de 780 px (`TACTIL.anchoMaxPx`, que solo depende del alto del lienzo), así que la cámara se aleja y vuelve a verse la cara. Medido: chat de 738–761 px de ancho en 1024×600, 1024×768, 1366×768 y 1366×1024, conversación de 281–285 px, controles de 45–49 px, tablet entera y sin desbordamiento. Con ratón a 1440×900 y 1440×760 el encuadre de escritorio no cambia: chat de 449 y 379 px de ancho, conversación de 172 y 132 px, controles de 29×28 px (36 px × 0,8; por encima de los 24 px de WCAG 2.5.8), cara entera y sin desbordamiento. A 1920×1080 y 1920×950: chat de 539 y 474 px, conversación de 223 y 186 px, controles de 29×28 px, la tablet termina en 995 y 875 px y sin desbordamiento. A 2560×1440 y 2560×1080: chat de 718 y 539 px, conversación de 326 y 223 px, controles de 29×28 px, la tablet termina en 1327 y 995 px y sin desbordamiento; el texto conserva su tamaño y la pantalla gana espacio de conversación. A 1280×800 y 1280×720: chat de 399 y 359 px, conversación de 144 y 121 px (caben el mensaje y la respuesta), controles de 29×28 px, la tablet termina en 737 y 663 px y sin desbordamiento. A 1366×768 y 1366×650 (el hueco real de un portátil de 768 px con la barra del navegador): chat de 383 y 324 px, conversación de 135 y 101 px, controles de 29×28 px y sin desbordamiento; en 1366×650 el primer intercambio ya hace scroll. Arreglo: con ratón y poco alto la cámara se acerca lo justo para que la pantalla de la tablet mida al menos 300 px de alto (`ESCRITORIO_BAJO`, misma base 0.17); por encima de ~920 px no actúa. Medido: conversación de 176 px en 1366×650, 1280×720 y 1440×760 (antes 101, 121 y 132) y de 177 px en 1440×900, chat de ~460 px de ancho, tablet entera y sin desbordamiento; 1920×1080 no cambia (223 px). A cambio, en los portátiles bajos los ojos quedan fuera del encuadre y solo se ve la boca.

## Tareas
- [x] Fases 1–5: rig, máquina, director, mirada/emociones, chat con transporte de eco.
- [x] Corrección: chat dentro de la tablet (superficie proyectada, cámara de primer plano, escenario vertical).
- [ ] Fase 6: personalidad, inactividad (sin manipulación emocional), sonido opcional y silenciable.
- [ ] Fase 7: Route Handler con la API de Claude (clave solo en servidor; zod, rate limit, timeout). Requiere `ANTHROPIC_API_KEY` creada por Omar en `.env.local` y Vercel.
- [ ] Fase 8: optimización y Cypress. Incluye (de la revisión del diff): pausar el `frameloop` con IntersectionObserver además de `document.hidden`; manejar `webglcontextlost`; `try/catch` en los listeners del lab.
- [ ] Fase 9: integración en `ClientProvider` y PR. Incluye: `inert` en el resto de la página con el chat abierto (hoy solo trampa de foco); i18n de los textos del lab.

**v07 (30 nov 2026):** tablet 1.4× (pantalla 0.549 × 0.339 m) y agarre lateral para que los dedos no queden bajo el chat. Verificado en Chrome: error por esquina 0.51 px (escritorio 480×393, pantalla 80 % del ancho) y 0.46 px (vertical 245×530, 78 %, cara completa); envío con teclado y cierre con Escape → IDLE, escala 0.001, foco de vuelta en "Hablar con el asistente". Limitaciones: el índice derecho toca la pantalla en Sostener/Sacar/Guardar (gesto `tocar_pantalla`, con la UI oculta).

**v08 (30 nov 2026):** corrige el roce de v07 (canto inferior 0.4–1.3 cm dentro del cuerpo). En `rig_comun.py`: `SOSTENER_POS` (-0.04, -0.36, 0.05) con elevación −6°, `PRESENTAR_POS` y 1.5 cm más adelante y la puerta de Presentar desde k = 0. `91_validar_agarre.py`: 0 cm de penetración en cuerpo y cabeza en los 6 clips `Tablet_*` y 0 vértices de mano sobre la pantalla en Conversar; costuras entre clips ≤ 1e-3. Misma geometría de tablet, contrato idéntico salvo `archivo`. Verificado en Chrome (escritorio): flujo Sacar → Conversar, envío, Escape → IDLE y escala 0.001.

**Revisión del diff (30 nov 2026), aplicado:** chat visible sin ancla (sin WebGL), contenedor sin captura de clics, historial enfocable con teclado, ancla sin asignaciones por fotograma y con escrituras al DOM solo si cambian, umbral de área 1 px², foco inicial sin desplazamiento, textos ≥ 12 px, `aria-expanded` desde el chat, `role="status"` permanente, regex escapada que conserva el ZWJ. Re-verificado: error por esquina 0.18 px, envío y cierre con Escape correctos, 220 tests en verde.
