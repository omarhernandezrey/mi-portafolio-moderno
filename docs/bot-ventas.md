# Bot de ventas — guía para seguir mejorándolo

> Estado a 13 dic 2026: **las 7 fases están hechas y el bot está ENCENDIDO en
> producción** (omarhernandezrey.com). El historial con evidencia de cada fase
> está en `PROGRESO.md`, y la especificación (§9.3, §9.15 y §9.16) en el
> documento privado de precios de Omar. Ese documento **no** va al repo.
>
> Actualizado el 25 dic 2026: guion y estado del vendedor (§4) y modelo de
> producción elegido por medición (§5).

## 1. Cómo funciona (una línea por pieza)

```
Robot del sitio (ChatTablet) ─► POST /api/bot/chat ─► manejador ─► turno (Claude + herramientas)
                                                         │                 │
                                                         ▼                 ▼
                                                    Supabase        Telegram y correo (avisos)
                                                         │
                                                         ▼
                                  /admin/bot (bandeja en vivo) y campana de /admin
```

| Pieza | Archivo |
|---|---|
| Interfaz del chat (la tablet del robot) | `src/components/robot/chat/ChatTablet.tsx`, `useRobotChat.ts`; sus colores y tamaños de texto, fijos con cualquier paleta, en el ámbito `.tablet-pantalla` de `src/app/globals.css` |
| Cliente HTTP del chat (sesión e idioma) | `src/lib/robot/chat/transporteBot.ts` |
| Ruta | `src/app/api/bot/chat/route.ts` |
| Orquestación: origen, límites, interruptor, respaldo | `src/lib/bot/manejador.ts` |
| Llamada al modelo y uso de las herramientas | `src/lib/bot/turno.ts`, `modelo.ts` (`PERFIL_BOT`: qué modelo responde, cómo razona y su tope de salida; `PRECIOS_USD_POR_MTOK`: la tarifa de cada modelo) |
| Ajustes del servidor al texto final: aviso de autorización único (con el contacto ya guardado no se repite) y regalo visible | `src/lib/bot/textoFinal.ts` |
| Qué puede decir el bot (prompt) | `src/lib/bot/instrucciones.ts` |
| Herramientas: `cotizar`, guardar el contacto, `negocio`… | `src/lib/bot/herramientas.ts` |
| Estado que el servidor le pasa al modelo en cada turno (qué se cotizó, qué datos hay, «Siguiente paso») | `src/lib/bot/mensajeEstado.ts` (el guion interpola sus etiquetas: no pueden desalinearse) |
| Negociación y últimos precios | `src/lib/bot/negociacion.ts` (los últimos precios salen de la variable de entorno `BOT_ULTIMOS_PRECIOS`, nunca del repo) |
| **Datos de venta**: inclusiones, extras, regalos, condiciones, objeciones, casos, textos fijos | `src/data/bot-ventas.ts` (las cifras salen de `src/data/precios.ts`) |
| Límites y topes de gasto | `src/lib/bot/limites.ts` |
| Persistencia | `src/lib/bot/repositorio.ts` (Supabase) y `repositorioMemoria.ts` (tests) |
| Avisos a Omar (Telegram y correo) | `src/lib/bot/avisos.ts`, `avisosTelegram.ts`, `avisosCorreo.ts`. El correo sale por `sendInternalNotification` (`src/lib/chatbot/email.ts`); las marcas que evitan repetirlo, en `src/lib/notifications/dedupe.ts` |
| Respuesta de respaldo con WhatsApp | `src/lib/bot/respaldo.ts` |
| Interruptor del admin | `src/lib/bot/interruptor.ts`, `ajustes.ts`, `src/app/api/admin/bot/ajustes/route.ts` |
| Bandeja del admin | `src/app/admin/(dashboard)/bot/`, `src/components/admin/bot/` |
| Campana de avisos del panel | `src/lib/admin/avisosPanel.ts`, `avisosPanelLectura.ts`, `avisosActualizar.ts`; `src/app/api/admin/notifications/route.ts`; `src/hooks/useAvisosPanel.ts`; `src/components/admin/CampanaAvisos.tsx` |
| Quién ve los leads del robot y de dónde viene cada lead | `src/lib/admin/leadsVisibles.ts`, `origenLead.ts` |
| Esquema de la base | `supabase/migrations/20261212_bot_ventas.sql`, `20261213_bot_admin.sql` |

**Regla de oro:** ninguna cifra ni promesa la inventa el modelo. Si el bot tiene
que decir algo nuevo (un plazo, lo que incluye un servicio, una condición), se
agrega a `bot-ventas.ts` o a `precios.ts`, y el bot lo recibe por `cotizar` o por
las instrucciones. `bot-ventas-datos.test.ts` y `bot-instrucciones.test.ts` lo
vigilan.

## 2. Operar el bot

- **Apagar al instante:** el interruptor de `/admin/bot`.
  - Guarda `bot_settings.enabled` en Supabase.
  - **La base se comparte con las vistas previas de Vercel:** apagarlo o
    encenderlo afecta a las dos.
- **Apagado maestro:** `BOT_VENTAS_ENABLED` en Vercel.
  - Necesita un nuevo despliegue.
  - Hoy está en `true` en Production.
  - En Preview queda una sola entrada, la general (valor sin leer). El 25 dic
    2026 la vista previa del PR #16 respondió el respaldo sin llamar al modelo
    y sin ningún error del turno en el registro de la función: lo más probable
    es que ese valor no sea `true`. La
    de la rama `feat/bot-produccion` se borró el 13 dic 2026.
  - **En las vistas previas el bot responde hoy con el respaldo** (comprobado
    el 26 dic 2026): en Preview está apagado, por esta variable o porque la
    clave del modelo está vacía. No se distingue sin leer los valores, y no se
    leen.
- **Con el bot apagado,** el visitante recibe el respaldo («Escríbale a Omar por
  WhatsApp…») y el mensaje se guarda igual.
- **Topes de gasto** (`limites.ts`): `TOPE_DIARIO_USD = 5`, `TOPE_MENSUAL_USD = 90`.
  Hay avisos a Telegram al cruzar los umbrales. Al llegar al tope el visitante
  recibe el respaldo y no se llama al modelo. Cuántas conversaciones caben en
  cada tope depende del modelo: está en §5.
- **Un lead por conversación:** cuando el visitante deja sus datos, esa
  conversación crea su propio lead (`sales_bot` / `new`).
  - Si el correo o el celular ya estaban en otro lead, el nuevo lo dice en las
    notas («Contacto recurrente») y el anterior no se toca.
  - El rol `viewer` no ve los leads del robot (lista y detalle de leads,
    Negocio y tickets): no puede abrir `/admin/bot`, así que tampoco sus datos
    por otra puerta.
- **Avisos a Omar** (solo a él; al visitante no se le envía nada):
  - **Telegram:** conversación nueva, contacto guardado, escalado, cifra
    bloqueada y umbrales de gasto.
  - **Correo:** solo en «contacto guardado» y «escalado», con la conversación
    y el enlace al panel.
    - Tope de 3 correos por conversación.
    - Si el envío falla, la marca se libera y el siguiente evento lo intenta
      otra vez. Una marca en `notification_log` significa que Resend aceptó el
      envío.
  - **Campana de `/admin`:** conversaciones sin leer y leads nuevos.
    - Sondea cada 60 s (`GET /api/admin/notifications`).
    - Se actualiza al instante al abrir una conversación o mover un lead.
    - El lead que crea el robot no suma aparte: su conversación ya está
      contada.
  - Telegram y correo van aislados: si uno falla, el otro sale.
  - Fuera de producción los avisos llevan «[vista previa]» o «[desarrollo]».
- **Límites por visitante:**
  - 3 s entre mensajes;
  - 30 mensajes por conversación;
  - 3 conversaciones por IP cada 24 h. La IP se guarda solo como hash con
    `BOT_IP_HASH_SECRET`.
- **Variables que lee** (los nombres están en `src/config/env.ts`; los valores
  nunca se muestran ni se commitean):
  - `ANTHROPIC_API_KEY`
  - `BOT_VENTAS_ENABLED`
  - `BOT_IP_HASH_SECRET`
  - `BOT_ULTIMOS_PRECIOS`
  - las de Telegram
  - `RESEND_API_KEY` (el correo) y `NEXT_PUBLIC_SITE_URL` (su enlace al panel)
- **Auditar el entorno:** `npm run env:check` (solo imprime nombres).

## 3. Probar un cambio (en este orden)

1. **Tests primero:** `npx jest __tests__/unit/bot-` y `__tests__/integration/*bot*`.
2. **`npm run verify`** hasta «TODO EN VERDE». Ya incluye el anti-hardcoding de CI:
   nada de `process.env` fuera de `src/config/env.ts`.
3. **En local, con el modelo real:**
   ```
   BOT_VENTAS_ENABLED=true npx next dev -p 3000
   ```
   Conversa desde el robot del sitio o desde `/robot-lab` (con `ROBOT_LAB_ENABLED=true`).
4. **Grabaciones reales del modelo:** `npm run bot:grabar` guarda en
   `__tests__/fixtures/bot/grabadas/` lo que responde el modelo de producción
   (`PERFIL_BOT`).
   - Exige un `BOT_ULTIMOS_PRECIOS` **sintético**. El script se niega a correr con
     el real, porque el repo es público.
   - Gasta centavos y se detiene al pasar `--tope-usd` (0,6 por defecto).
   - No guarda el razonamiento del modelo: llega vacío y solo deja una firma opaca.
   - Repítelas cuando cambien las instrucciones, las herramientas o el modelo.
5. **Medición del vendedor:** `npm run bot:medir -- --pasadas 3 --salida <ruta fuera del repo>`.
   - Mide el modelo de producción. Para comparar otro, `--perfil <nombre>`: los
     nombres son las claves de `PERFILES` en `src/lib/bot/modelo.ts`
     (`haiku`, `haiku-razona-low`, `sonnet-razona-low`, `opus-razona-low`,
     `opus-razona-medium`, `opus-razona-high`…).
   - Conversa con el modelo real siguiendo `__tests__/fixtures/bot/escenarios-venta.json`
     (13 escenarios **sintéticos**, 47 turnos; nunca texto de visitantes) y califica
     cada turno con la rúbrica de `__tests__/helpers/botRubrica.ts`: herramienta
     correcta, servicio cotizado, tope de 60 palabras, una sola pregunta, cifras y
     enlaces por mensaje, y ningún artefacto (una marca interna del modelo, algo con
     forma de etiqueta o un texto que empieza por corchete).
   - Imprime turnos correctos, conversaciones perfectas, latencia mediana y p95,
     coste y turnos en respaldo. Mismas reglas que `bot:grabar` (precios sintéticos).
   - Se detiene sola al pasar `--tope-usd` (0,5 por defecto). Una corrida cortada por
     el tope o por un error queda marcada en el resultado (`detenido`, `error`) y sus
     conversaciones a medias no cuentan como perfectas.
   - `--escenario <id>` (repetible) mide solo esos escenarios. `--calentar` hace antes
     un turno desechable para escribir la caché de las instrucciones: no entra en los
     resultados, pero su coste sí cuenta para el tope y se imprime aparte, junto al
     gasto total de la corrida.
   - Cada turno guarda cuántas llamadas trajeron una marca interna del modelo
     (`marcasInternas`, contadas con la misma expresión con la que el turno las quita)
     y, solo si fue anómalo (respaldo, respuesta cortada o marca interna), la respuesta
     en crudo (`crudo`).
   - **La salida se escribe una sola vez, al final.** Si un `timeout` externo mata la
     corrida, no queda nada (fila 30 de §4).
   - **Lo que la rúbrica no ve:** en una comparación no comprueba cuál de los dos
     productos queda como servicio de la conversación; y cuenta como llamada toda
     herramienta pedida en el turno, también las de un borrador que el guardarraíl
     de cifras rechazó.
   - `pedir_datos` se exige una sola vez por conversación: si el modelo ya lo llamó
     en un turno anterior que respondió, no se le pide de nuevo. Un turno que acabó
     en respaldo no cuenta, porque el visitante no vio el aviso.
   - **Se mide antes y después de tocar el guion o las herramientas.** Entre
     corridas iguales el resultado varía (la línea base dio 29 % y 42 %): una
     diferencia de pocos puntos no es evidencia.
6. **Cypress:** `npx cypress run --spec cypress/e2e/bot.cy.ts`.
   - Intercepta la API, así que no gasta.
   - Necesita WebGL; con WebGL por software la tablet tarda unos 2,5 min.
7. **Vista previa de Vercel:** el bot acepta su propio host solo cuando
   `VERCEL_ENV=preview` (`serverEnv.IS_VERCEL_PREVIEW`).
   - Hoy allí responde con el respaldo (bot apagado en Preview, ver §2). Sirve
     para comprobar la ruta, la base y el Telegram de conversación nueva, no un
     turno real.
   - Para probar de extremo a extremo en la vista previa, Omar tiene que
     encenderlo en Preview y volver a desplegar. Mientras tanto, el flujo
     completo se prueba en local (paso 3), que escribe en la misma base y marca
     sus avisos con «[desarrollo]».
8. **Producción:**
   - una conversación corta en omarhernandezrey.com;
   - revisarla en Supabase, Telegram (`vercel logs … | grep "[bot] aviso"`) y
     `/admin/bot`;
   - **borrar los datos de prueba:**
     - `DELETE /api/admin/bot/conversaciones/:id` (borra también sus marcas
       de aviso en `notification_log`);
     - el lead queda con `conversation_id = null` y se borra aparte por SQL.

Los datos de prueba se reconocen por usar nombres sin dígitos (el bot rechaza los
nombres con números) y correos `@example.com`. **No toques
`juan@example.com`**: es de abril, del chatbot antiguo.

## 4. Pendientes y mejoras posibles (de lo observado, no inventado)

| # | Qué | Por qué / evidencia | Dónde |
|---|---|---|---|
| 1 | ~~El bot reformula las inclusiones~~ ATENDIDA (25 dic 2026, `feat/bot-vendedor-guion`) | El mensaje del precio tiene forma fija: cifra, tipo de pago, plazo y dos cosas de «Incluye» copiadas tal cual del resultado de `cotizar` | `instrucciones.ts`, `bot-instrucciones.test.ts` |
| 2 | ~~Repite preguntas~~ ATENDIDA (25 dic 2026) | El estado de cada turno dice qué se cotizó, qué datos hay y el «Siguiente paso»; un «sí» es permiso y tras guardar el contacto se cierra sin preguntas. Medido en los escenarios «una sola recomendación» y «un sí es permiso»: el guion anterior acertó 8 de 30 turnos; el nuevo, 30 y 27 de 30 en dos corridas | `mensajeEstado.ts`, `instrucciones.ts` |
| 3 | ~~Respuestas largas~~ ATENDIDA (25 dic 2026) | Tope de 60 palabras medido por la rúbrica: lo pasaban 25 de 72 turnos con el guion anterior y 3 o 4 de 72 con el nuevo. El residuo está al comparar dos productos (61 a 68 palabras) | `instrucciones.ts`, `botRubrica.ts` |
| 4 | Realtime en vivo para el owner | Necesita MFA (aal2). Sin MFA, la bandeja se refresca cada 15 s (`RESPALDO_MS`, `BandejaEnVivo.tsx`) | Activar MFA en `/admin` |
| 5 | Revisión visual a 375 px en Chrome real | En la fase 7 la ventana de Chrome no pintaba; solo lo cubrió Cypress a 375×812 | Revisar a mano en el móvil |
| 6 | Dos eventos de Realtime por mensaje | Uno de `messages` y otro de `conversations` (por el trigger). El margen de 500 ms los junta; se dejó así a propósito (hallazgo 8 de la fase 6) | Solo si molesta |
| 7 | Seguimiento de resultados | Mirar en `/admin/bot` cuántas conversaciones llegan a `with_contact` y cuántas cotizan, antes de tocar el guion de venta | `bot_conteos_mes` |
| 8 | ~~Tablet vertical en el móvil~~ HECHA (merge `914d8f8`, 13 dic 2026) | Omar la pidió el 13 dic 2026: en el teléfono la tablet apaisada deja poco sitio para escribir. Requiere modelo y animaciones nuevas en Blender, y ajustar `PANTALLA` y el encuadre | `src/lib/robot/tabletScreen.ts`, `RobotScene.tsx` (`PRIMER_PLANO`), GLB del robot |
| 9 | ~~Pide los datos sin llamar a `pedir_datos`~~ ATENDIDA (25 dic 2026, `feat/bot-modelo-razonamiento`) | Le faltaba razonar, no guion. Con Haiku 5.5 sin razonamiento pasaba 1 y 5 veces en dos corridas de 21 conversaciones. Con razonamiento no pasó en ninguna de las 28 conversaciones medidas (Haiku, Sonnet y dos corridas de Opus) | `modelo.ts` (`PERFIL_BOT`), §5 |
| 10 | ~~No guarda el contacto con el nombre y un solo medio~~ ATENDIDA (25 dic 2026, `feat/bot-modelo-razonamiento`) | Mismo origen y mismo resultado: 2 y 4 conversaciones de 21 sin razonamiento, 0 de 28 con él. No hizo falta reescribir las líneas del estado («Nombre guardado», «Celular guardado»…): la sospecha de que confundían al modelo quedó sin apoyo | Igual que la 9 |
| 11 | Tras comparar dos productos, el servicio de la conversación solo se corrige si el modelo vuelve a cotizar | `cotizar` deja fijado el primero de la comparación. Si el visitante elige el otro, lo único que obliga a cotizarlo de nuevo es el guion y la nota que devuelve la herramienta. Medido el 25 dic 2026 (escenario «compara y elige otra»): volvió a cotizar 6 de 6 veces en dos corridas. No se ha visto fallar; si falla, el lead queda con el servicio y el presupuesto del primero | `src/lib/bot/herramientas.ts` (`debeFijarCotizacion`). Arreglo de fondo: guardar las cotizaciones comparadas, o que `pedir_datos` reciba el producto elegido |
| 12 | Preguntar por los recordatorios después de cotizar una página cambia el servicio de la conversación | «Automatización» e «Integración» son productos principales en `OFERTAS_POR_NEGOCIO` (por ejemplo «Recordatorios de cita»), así que no están en `SERVICIOS_COMPLEMENTARIOS` y una cotización suya en un turno posterior reemplaza a la página. Ya pasaba antes del 25 dic con cualquier servicio; ahora solo con estos dos. Clasificarlos es una decisión de producto de Omar | `src/data/bot-ventas.ts` (`SERVICIOS_COMPLEMENTARIOS`) |
| 13 | Opus se pasa de 60 palabras en algunos mensajes | 3 de 51 turnos medidos el 25 dic 2026 (67, 71 y 61 palabras). Dos, al responder si la página incluye el dominio: repite la respuesta completa de los datos y añade la pregunta de cierre. Uno, al dar el precio y confirmar el contacto en el mismo mensaje. Haiku y Sonnet no se pasaron en 27 turnos cada uno. En la conversación de prueba del 25 dic hubo un cuarto caso: 70 palabras al dar el precio y pedir los datos | Se ajusta con las tarjetas de cotización (`feat/bot-tarjetas-proyectos`): sacan el detalle del texto y obligan a medir otra vez |
| 14 | Una llamada al modelo cortada por el plazo no suma coste | El uso de tokens solo llega cuando la API responde. Si el turno vence a los 15 s con una llamada en curso, esa llamada queda sin contar: el mensaje se guarda sin modelo y con coste 0, y los topes de gasto no la ven. Ya pasaba antes; con Opus cada llamada perdida vale hasta 40 veces más que con Haiku. No se ha visto: ningún turno en respaldo en los 131 conversados con la API el 25 dic 2026 (105 medidos y 26 grabados), y el más lento de Opus tardó 5,6 s. No se estima el coste a ojo porque esa cifra iría al panel como si fuera real | `turno.ts`. Se revisa en `feat/bot-tarjetas-proyectos`, que ya cambia cómo viaja la respuesta: pidiéndola en streaming, los tokens de entrada llegan al empezar |
| 15 | La espera real del visitante es mayor que la medida, y en Vercel está sin medir | `npm run bot:medir` cronometra el turno del modelo con la base simulada en memoria. Una conversación de 4 turnos contra la base real (25 dic 2026, servidor local en modo desarrollo, Opus) tardó 10,0 / 8,3 / 4,1 / 6,5 s de extremo a extremo; el mismo escenario, solo el modelo, 4,4 / 5,6 / 2,3 / 4,0 s. El primer turno carga con la caché fría y 1,7 s de compilación; en los otros tres la diferencia es de 1,8 a 2,8 s. Causa probable, sin aislar: la ruta espera a Supabase unas once veces seguidas por turno, sin contar las herramientas. Telegram no cuenta: el aviso se envía después de responder. En producción la función corre en `iad1` y la base en `sa-east-1`. El coste de los turnos 2 a 4 coincide con el medido (USD 0,028 / 0,008 / 0,019 frente a 0,027 / 0,008 / 0,019): no hubo llamadas de más al modelo. Lo más probable es que sea de la ruta y no del modelo, y entonces ya pasa hoy; pasar a Sonnet no lo arregla (su mediana es de 0,3 a 0,45 s menor). Son dos corridas distintas: no separa la base de la variación de la API | `manejador.ts`, `turno.ts`, `limites.ts`. Se trabaja en `feat/bot-tarjetas-proyectos`, que reescribe la ruta: consultas en paralelo, estados inmediatos y tiempos por fase dentro de la misma petición (antes del turno, turno, después) |
| 16 | La pantalla del chat: lo que dejó sin tocar la crítica de diseño | `impeccable critique` del 25 dic 2026 (29 de 40) sobre capturas de las tres disposiciones. El botón de WhatsApp no tiene rótulo visible y su pulso no se detiene; no hay sugerencias de arranque ni forma de reiniciar la conversación; al escribir el primer mensaje, el aviso de datos y el campo aprietan el saludo; en apaisado, con el campo en dos renglones, la conversación baja a 65 px. Nada de esto se ha visto en conversaciones reales | `ChatTablet.tsx` |
| 17 | El destinatario del correo está escrito en el código | Los avisos por correo van a una dirección fija. Cambiarla exige un despliegue | Pasarla a una variable de entorno (`src/lib/chatbot/email.ts`, `src/config/env.ts`) |
| 18 | Dos correos en el mismo turno | Si «contacto guardado» y «escalado» ocurren en el mismo turno, sale un correo por cada uno | `avisosCorreo.ts` |
| 19 | Dos leads por llamadas simultáneas | No hay índice único por conversación: dos llamadas a la vez de la misma conversación podrían crear dos leads. Riesgo bajo, el robot atiende un turno a la vez | Índice único parcial en `leads (conversation_id)` (migración, con el sí de Omar) |
| 20 | Coste del sondeo de la campana | Hasta 5 consultas cada 60 s por panel abierto, tres con conteo exacto y sin índice dedicado. Con 42 leads no pesa | Índice parcial si `leads` crece |
| 21 | Sin `BOT_IP_HASH_SECRET`, la clave del correo pierde fuerza | La clave que evita correos repetidos queda derivada solo del identificador de la conversación | Exigir la variable en producción (`src/config/env.ts`) |
| 22 | El aviso emergente del panel no se anuncia | El `Toast` actual no tiene región viva: un lector de pantalla no lo lee. La campana sí tiene nombre accesible con el conteo | `src/components/ui/Toast.tsx` |
| 23 | El borrado de privacidad no alcanza todo | `/api/privacy/delete` distingue mayúsculas en el correo, y no encuentra un lead del robot que solo dejó celular si su conversación ya se borró | `src/app/api/privacy/delete/route.ts` |
| 24 | Dos conversaciones anteriores al arreglo quedaron sin lead | Son del 13 y del 25 dic 2026: están «con contacto», pero su lead nunca se creó. No se crearon a mano: es escribir en producción y solo Omar sabe si eran pruebas suyas | Lo decide Omar |
| 25 | El bot no se puede probar en las vistas previas | Preview lo tiene apagado (26 dic 2026). La prueba de extremo a extremo de los avisos se hizo en local | `BOT_VENTAS_ENABLED` en Preview (lo decide Omar) |
| 26 | El nivel alto de razonamiento no vende mejor según la rúbrica | Medido el 26 dic 2026: 90, 89 y 88 turnos sin fallos de 94 con `low`, `medium` y `high`. `high` quedó por la regla (el nivel más alto con mediana de 6 s o menos y sin caídas), pero tarda casi un segundo más y cuesta un 18 % más por turno (un 7,5 % más por conversación con caché fría, la que vale para producción). Comparar las conversaciones reales en `/admin/bot`; si no compensa, volver a `opus-razona-low` | `PERFIL_BOT` en `src/lib/bot/modelo.ts` (lo decide Omar) |
| 27 | Mensajes de más de 60 palabras en los tres niveles | 4, 4 y 6 de 94 turnos (26 dic 2026), con máximos de 67, 64 y 66 palabras. Casi siempre en los mismos escenarios: datos antes del aviso (las 6 corridas), dos restricciones a la vez y precio directo. Tras el ajuste del guion de la revisión, el primer turno de dos restricciones siguió pasándose en 3 de 4 corridas (64, 60, 66 y 64 palabras). La fila 13 es la medida del 25 dic | `src/lib/bot/instrucciones.ts` |
| 28 | Una respuesta de `low` llegó sin texto en un piloto | Un turno acabó en respaldo por `sin_texto` (26 dic 2026). No se reprodujo y no tiene causa raíz confirmada; no se añadió reintento ni se subió `max_tokens` de ese perfil. En las rondas no volvió a pasar: 0 caídas en 282 turnos | `src/lib/bot/turno.ts` |
| 29 | El guion y el servidor no dicen lo mismo sobre el último precio | El guion manda pedir `ultimo_precio` cuando el visitante trae un precio menor de otro proveedor; el servidor lo rechaza si todavía no hubo regalo. Es latente: en las 6 conversaciones medidas de ese escenario el bot dio el regalo y no falló nada | Bloque NEGOCIACIÓN de `src/lib/bot/instrucciones.ts` y `aplicar_concesion` en `src/lib/bot/herramientas.ts` |
| 30 | `bot:medir` solo guarda la salida al final | Un `timeout` externo o un corte pierde toda la corrida, también lo ya gastado. Y el tope se comprueba antes de cada turno: la corrida se detiene cuando ya lo pasó, no antes | `scripts/bot-medir.ts` |
| 31 | Un turno no deja rastro de un corte ni de por qué cayó | Una respuesta cortada por `max_tokens` se recorta a la última oración y se entrega como buena: el resultado no dice que hubo corte. Y el motivo de un respaldo (plazo, sin texto, cifra…) no se guarda en la base: en el log del servidor queda, como mucho, el nombre del error, y Vercel lo conserva 1 hora | `src/lib/bot/turno.ts`, `src/lib/bot/manejador.ts` |
| 32 | El nivel alto deja menos margen frente al plazo | El turno más lento medido fue de 11,21 s, con el plazo en 15 s, y la espera de extremo a extremo es mayor (fila 15). Las medianas son con la caché de las instrucciones ya escrita, y en producción casi toda conversación empieza con la caché fría: en frío solo se midió el saludo de calentamiento (de 2,7 a 3,3 s en 5 de 6 corridas y 7,1 s en la otra; cinco con `low` y una con `high`), no un primer turno de venta. No se midió en producción | `PLAZO_TURNO_MS` en `src/lib/bot/turno.ts` |
| 33 | El saneador de marcas solo cubre las formas que se han visto | `quitarMarcasInternas` quita la marca suelta, la que tiene forma de etiqueta y la variante con la respuesta entre corchetes. No consume atributos dentro de la etiqueta ni distingue mayúsculas: una marca así no se quitaría entera. No se ha observado ninguna | `src/lib/bot/turno.ts` |
| 34 | Pruebas que faltan en el saneador, el arnés y la rúbrica | Anotado por la revisión independiente del 26 dic 2026. El saneador no tiene pruebas con la marca suelta repetida en un mismo texto, con una respuesta cortada por `max_tokens` (se limpia antes de recortar) ni en la regeneración tras una cifra no permitida. No hay prueba de que `bot:medir` se niegue a guardar una salida con un último precio real dentro de `crudo` (`rutasConTexto`). La regla `artefacto` rechaza cualquier respuesta que empiece por `[` y no tiene pruebas de falsos positivos | `__tests__/unit/bot-turno.test.ts`, `__tests__/unit/bot-rubrica.test.ts` |
| 35 | Las rondas y las grabaciones son anteriores al último ajuste del guion | El ajuste de la revisión (con un tope o una fecha, cotizar primero el producto que cabe) se confirmó con 4 corridas de `dos-restricciones` (12 turnos, 26 dic 2026). Los 13 escenarios y las grabaciones de `__tests__/fixtures/bot/grabadas/` no se repitieron después | `npm run bot:medir`, `npm run bot:grabar` |

Antes de mejorar el guion, revisa conversaciones reales en `/admin/bot`: los
cambios se deciden con evidencia, no con suposiciones.

## 5. Qué modelo responde y cuánto cuesta (medido el 25 y el 26 dic 2026)

Producción usa **Opus 5.5 con razonamiento adaptativo y esfuerzo alto**
(`PERFIL_BOT = opus-razona-high`, en `src/lib/bot/modelo.ts`). Las dos reglas las
fijó Omar:

- **El modelo (25 dic):** el más capaz que responda con mediana de 6 s o menos y
  sin ningún turno en respaldo por plazo.
- **El nivel de razonamiento (26 dic):** el más alto que responda con mediana de
  6 s o menos y sin ninguna respuesta caída. Se midieron `low`, `medium` y `high`;
  `xhigh` y `max`, no.

### El modelo (25 dic 2026)

Los candidatos se midieron con esfuerzo bajo, el nivel de entonces.
Cada candidato conversó una vez los 7 escenarios (24 turnos) con precios sintéticos.
**Los tiempos son del turno del modelo** (llamadas a la API y herramientas, con la
base simulada en memoria): no incluyen Supabase ni la red del visitante.
La espera de extremo a extremo es mayor (fila 15 de §4):

| Perfil | Turnos correctos | Conversaciones perfectas | Mediana | p95 | Turno más lento | En respaldo |
|---|---|---|---|---|---|---|
| `haiku-razona-low` | 24 de 24 | 7 de 7 | 1,66 s | 5,50 s | 5,74 s | 0 |
| `sonnet-razona-low` | 24 de 24 | 7 de 7 | 2,65 s | 3,83 s | 4,03 s | 0 |
| `opus-razona-low` | 23 de 24 | 6 de 7 | 3,10 s | 4,71 s | 5,29 s | 0 |
| `opus-razona-low`, con el texto final | 22 de 24 | 5 de 7 | 2,96 s | 4,69 s | 5,57 s | 0 |

Cómo leerla:

- **Los tres cumplen la regla, medida sobre el turno del modelo**, y ninguno pasó
  de 6 s. De extremo a extremo no está comprobada. Opus queda por ser el
  más capaz, no por la rúbrica: los tres aciertan casi todo y una corrida de 24
  turnos no distingue 92 % de 100 %.
- Los fallos de Opus son de largo (fila 13 de §4), salvo uno de la última corrida
  que era de la rúbrica: exigía `pedir_datos` en un turno cuando el modelo ya lo
  había llamado en el anterior. La rúbrica se corrigió después; con ella esa
  corrida da 23 de 24.
- Sin razonamiento, Haiku acertaba entre 81 % y 92 % de los turnos con este mismo
  guion. Lo que más mejoró fue razonar, no cambiar de modelo.
- La última fila se midió después de dos arreglos de texto: el aviso de
  autorización ya no se repite con el contacto guardado, y el estado dice lo mismo
  que `pedir_datos` cuando el visitante da sus datos antes de que se los pidan.

### El nivel de razonamiento (26 dic 2026)

Con el modelo ya elegido se midieron tres niveles de esfuerzo: `low` (el que dejó
la entrega 2), `medium` y `high`. Cada nivel conversó dos veces los 13 escenarios:
47 turnos por ronda, 94 turnos y 26 conversaciones por nivel, con precios
sintéticos. La primera ronda fue `low` → `medium` → `high` y la segunda al revés,
para que la hora no favoreciera a ninguno. Los tiempos son, otra vez, los del turno
del modelo:

| Nivel | Mediana | p95 | Turno más lento | Respuestas caídas | Marcas internas | Turnos sin fallos | Conversaciones perfectas | Palabras: mediana y máximo |
|---|---|---|---|---|---|---|---|---|
| `opus-razona-low` | 4,07 s | 5,94 s | 7,30 s | 0 | 1 | 90 de 94 | 22 de 26 | 45 y 67 |
| `opus-razona-medium` | 4,48 s | 7,16 s | 9,15 s | 0 | 0 | 89 de 94 | 21 de 26 | 46,5 y 64 |
| `opus-razona-high` | 4,96 s | 7,89 s | 11,21 s | 0 | 0 | 88 de 94 | 20 de 26 | 48 y 66 |

- **Respuesta caída** es un turno que acabó en respaldo por plazo, sin texto, por
  vueltas, por una cifra no permitida o por negativa del modelo, o una respuesta
  cortada por `max_tokens`. Un fallo de red o del proveedor no cuenta, porque se
  repite; no hubo ninguno.
- **Marca interna** es un resto del formato del modelo que a veces aparece en el
  texto de la respuesta. El visitante no debe verla.

Cómo leerla:

- **Gana `high` por la regla, no por la rúbrica.** Es el nivel más alto con mediana
  de 6 s o menos y sin caídas. La rúbrica no muestra que venda mejor: 90, 89 y 88
  turnos sin fallos de 94 es un empate dentro del ruido.
- **Lo que cuesta subir:** casi un segundo más de mediana que `low` (4,96 s frente a
  4,07 s), un p95 de 7,89 s frente a 5,94 s y un turno más lento de 11,21 s, con el
  plazo en 15 s. Y un 18 % más por turno; por conversación con caché fría, que es la
  que vale para producción, un 7,5 % más (0,129 frente a 0,120; tabla de coste, abajo).
- **Lo que aportó en lo medido:** ninguna marca interna y ninguna caída. Con `low`,
  el modelo soltó su marca interna en 5 de 56 turnos de los pilotos y en 1 de 94 de
  las rondas, y un turno de un piloto llegó sin texto (fila 28 de §4). El turno ya
  limpia esa marca (`quitarMarcasInternas`, en `src/lib/bot/turno.ts`) y la rúbrica
  la vigila con la regla `artefacto`. Esos recuentos son del contador de entonces,
  que solo veía una de las dos formas de la marca; desde la revisión el arnés cuenta
  con la misma expresión con la que el turno la quita. Revisados los textos guardados
  de los 282 turnos: ninguno llegó con marca ni empezó por corchete.
- Casi todos los fallos son de largo: mensajes de más de 60 palabras (4, 4 y 6 de 94;
  fila 27 de §4). El otro es de `medium`: nombró la muestra al despedirse, en un
  turno cuya expectativa no la admite.
- El cambio de nivel no invalidó la caché de las instrucciones: tras la primera
  escritura, cada bloque arrancó leyendo los 14.476 tokens ya guardados.
- Después de las rondas, el ganador repitió cuatro veces el escenario del visitante
  desconfiado (16 turnos): ninguna caída, ninguna marca y 16 de 16 sin fallos.
- **Tras la revisión del código** se ajustó el guion: con un tope o una fecha, cotiza
  primero el producto que sí cabe, porque el servidor deja fijado el primero que se
  cotiza en el turno. Se repitió cuatro veces el escenario de las dos restricciones
  con el nivel alto (12 turnos): quedó fijado el producto que cabe en 4 de 4, con las
  mismas llamadas, sin caídas ni marcas. Ese primer turno tardó de 6,3 a 7,4 s (unos
  0,6 s más que antes) y pasó de 60 palabras en 3 de 4. Las dos rondas y las
  grabaciones son anteriores a ese ajuste (fila 35 de §4).
- **Volver atrás es una línea:** si las conversaciones reales de `/admin/bot` no
  mejoran, `PERFIL_BOT` vuelve a `opus-razona-low` o a `opus-razona-medium`
  (fila 26 de §4).

### Cuánto cuesta

Coste en USD, con la tarifa de cada modelo (`PRECIOS_USD_POR_MTOK`). Por modelo,
medido el 25 dic con esfuerzo bajo:

| Perfil | Por turno | Conversación, caché caliente | Conversación, caché fría | Peor caso por IP y día |
|---|---|---|---|---|
| `haiku-razona-low` | 0,0005 | 0,002 | 0,003 | 0,05 a 0,10 |
| `sonnet-razona-low` | 0,007 | 0,023 | 0,057 | 0,7 a 1,0 |
| `opus-razona-low` | 0,014 | 0,047 | 0,114 | 1,4 a 2,0 |

Por nivel de razonamiento, medido el 26 dic con Opus 5.5:

| Nivel | Por turno | Turno más caro | Conversación, caché caliente | Conversación, caché fría | Peor caso por IP y día |
|---|---|---|---|---|---|
| `opus-razona-low` | 0,0141 | 0,0231 | 0,051 | 0,120 | 1,3 a 2,1 |
| `opus-razona-medium` | 0,0151 | 0,0270 | 0,055 | 0,124 | 1,4 a 2,4 |
| `opus-razona-high` | 0,0166 | 0,0301 | 0,060 | 0,129 | 1,5 a 2,7 |

- Una conversación de los escenarios tenía 3,4 turnos de media el 25 dic (7
  escenarios) y 3,6 el 26 (13 escenarios). La segunda corrida de Opus del 25 dic
  costó lo mismo: 0,116 por conversación con caché fría.
- **En la tabla por nivel, la caché fría está calculada, no medida:** es la caché
  caliente más 0,0695, la diferencia entre escribir y leer una vez los 14.476
  tokens de las instrucciones.
- **La cifra que vale para producción es la de caché fría.** Las instrucciones
  (unos 14.000 tokens) se guardan en caché 5 minutos; con pocas visitas, cada
  conversación paga escribirlas de nuevo. La medición corre seguida y solo paga
  esa escritura una vez.
- El peor caso es un visitante que agota sus límites: 3 conversaciones de 30
  mensajes. Es una estimación: el rango va del coste medio por turno al del turno
  más caro medido, y una conversación tan larga arrastra más historial que las
  medidas, así que el techo real puede ser algo mayor.
- Frente a los topes, con el nivel alto: 5 USD al día son unas 39 conversaciones y
  90 USD al mes, unas 696 (a 0,129 cada una). Con el nivel bajo serían unas 42 y
  748. Dos o tres visitantes que agoten sus límites el mismo día alcanzan el tope
  diario, y el bot responde con el respaldo hasta el día siguiente. Desde el
  12 dic 2026 hubo 2 conversaciones reales.

**Cambiar de modelo o de nivel es una línea:** `PERFIL_BOT` en
`src/lib/bot/modelo.ts` (y la prueba que lo fija en
`__tests__/unit/bot-modelo.test.ts`). El coste y los topes siguen solos al modelo
que respondió. Después se regraba (`npm run bot:grabar`).

Reglas de la API que el código ya respeta: Sonnet 5.5 y Opus 5.5 no aceptan apagar
el razonamiento ni forzar una herramienta; el razonamiento se descuenta de
`max_tokens` (por eso los perfiles que razonan llevan 2048, y los dos de Opus con
esfuerzo medio y alto, 4096) y se cobra como salida.
