# Bot de ventas — guía para seguir mejorándolo

> Estado a 13 dic 2026: **las 7 fases están hechas y el bot está ENCENDIDO en
> producción** (omarhernandezrey.com). El historial con evidencia de cada fase
> está en `PROGRESO.md`, y la especificación (§9.3, §9.15 y §9.16) en el
> documento privado de precios de Omar. Ese documento **no** va al repo.

## 1. Cómo funciona (una línea por pieza)

```
Robot del sitio (ChatTablet) ─► POST /api/bot/chat ─► manejador ─► turno (Claude Haiku + herramientas)
                                                         │                 │
                                                         ▼                 ▼
                                                    Supabase        Telegram y correo (avisos)
                                                         │
                                                         ▼
                                  /admin/bot (bandeja en vivo) y campana de /admin
```

| Pieza | Archivo |
|---|---|
| Interfaz del chat (la tablet del robot) | `src/components/robot/chat/ChatTablet.tsx`, `useRobotChat.ts` |
| Cliente HTTP del chat (sesión e idioma) | `src/lib/robot/chat/transporteBot.ts` |
| Ruta | `src/app/api/bot/chat/route.ts` |
| Orquestación: origen, límites, interruptor, respaldo | `src/lib/bot/manejador.ts` |
| Llamada al modelo y uso de las herramientas | `src/lib/bot/turno.ts`, `modelo.ts` (`MODELO_BOT = claude-haiku-5-5`) |
| Qué puede decir el bot (prompt) | `src/lib/bot/instrucciones.ts` |
| Herramientas: `cotizar`, guardar el contacto, `negocio`… | `src/lib/bot/herramientas.ts` |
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
  - En Preview queda una sola entrada, la general (valor sin comprobar). La
    de la rama `feat/bot-produccion` se borró el 13 dic 2026.
  - **En las vistas previas el bot responde hoy con el respaldo** (comprobado
    el 26 dic 2026): en Preview está apagado, por esta variable o porque la
    clave del modelo está vacía. No se distingue sin leer los valores, y no se
    leen.
- **Con el bot apagado,** el visitante recibe el respaldo («Escríbale a Omar por
  WhatsApp…») y el mensaje se guarda igual.
- **Topes de gasto** (`limites.ts`): `TOPE_DIARIO_USD = 5`, `TOPE_MENSUAL_USD = 90`.
  Hay avisos a Telegram al cruzar los umbrales.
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
   `__tests__/fixtures/bot/grabadas/`.
   - Exige un `BOT_ULTIMOS_PRECIOS` **sintético**. El script se niega a correr con
     el real, porque el repo es público.
   - Gasta centavos.
   - Repítelas cuando cambien las instrucciones o las herramientas.
5. **Cypress:** `npx cypress run --spec cypress/e2e/bot.cy.ts`.
   - Intercepta la API, así que no gasta.
   - Necesita WebGL; con WebGL por software la tablet tarda unos 2,5 min.
6. **Vista previa de Vercel:** el bot acepta su propio host solo cuando
   `VERCEL_ENV=preview` (`serverEnv.IS_VERCEL_PREVIEW`).
   - Hoy allí responde con el respaldo (bot apagado en Preview, ver §2). Sirve
     para comprobar la ruta, la base y el Telegram de conversación nueva, no un
     turno real.
   - Para probar de extremo a extremo en la vista previa, Omar tiene que
     encenderlo en Preview y volver a desplegar. Mientras tanto, el flujo
     completo se prueba en local (paso 3), que escribe en la misma base y marca
     sus avisos con «[desarrollo]».
7. **Producción:**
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
| 1 | El bot reformula las inclusiones | En producción dijo «secciones de productos (hasta 5)», pero la fuente dice «Una vista con hasta 5 secciones». Ya no inventa cantidades, pero cambia el sentido: pedirle que cite la inclusión **tal cual** | `instrucciones.ts` + caso en `bot-instrucciones.test.ts` + nueva grabación |
| 2 | Repite preguntas | Preguntó «¿cuántos productos quiere mostrar?» dos veces seguidas, también después de guardar el contacto sin que el visitante respondiera | `instrucciones.ts` (no repetir una pregunta sin respuesta; tras guardar el contacto, cerrar) |
| 3 | Respuestas largas | La cotización fueron unos 4 párrafos. En el móvil, dentro de la tablet, cuesta leerlo | `instrucciones.ts` (tope de frases) o `MAX_TOKENS_SALIDA` en `turno.ts` |
| 4 | Realtime en vivo para el owner | Necesita MFA (aal2). Sin MFA, la bandeja se refresca cada 15 s (`RESPALDO_MS`, `BandejaEnVivo.tsx`) | Activar MFA en `/admin` |
| 5 | Revisión visual a 375 px en Chrome real | En la fase 7 la ventana de Chrome no pintaba; solo lo cubrió Cypress a 375×812 | Revisar a mano en el móvil |
| 6 | Dos eventos de Realtime por mensaje | Uno de `messages` y otro de `conversations` (por el trigger). El margen de 500 ms los junta; se dejó así a propósito (hallazgo 8 de la fase 6) | Solo si molesta |
| 7 | Seguimiento de resultados | Mirar en `/admin/bot` cuántas conversaciones llegan a `with_contact` y cuántas cotizan, antes de tocar el guion de venta | `bot_conteos_mes` |
| 8 | ~~Tablet vertical en el móvil~~ HECHA (merge `914d8f8`, 13 dic 2026) | Omar la pidió el 13 dic 2026: en el teléfono la tablet apaisada deja poco sitio para escribir. Requiere modelo y animaciones nuevas en Blender, y ajustar `PANTALLA` y el encuadre | `src/lib/robot/tabletScreen.ts`, `RobotScene.tsx` (`PRIMER_PLANO`), GLB del robot |
| 9 | El destinatario del correo está escrito en el código | Los avisos por correo van a una dirección fija. Cambiarla exige un despliegue | Pasarla a una variable de entorno (`src/lib/chatbot/email.ts`, `src/config/env.ts`) |
| 10 | Dos correos en el mismo turno | Si «contacto guardado» y «escalado» ocurren en el mismo turno, sale un correo por cada uno | `avisosCorreo.ts` |
| 11 | Dos leads por llamadas simultáneas | No hay índice único por conversación: dos llamadas a la vez de la misma conversación podrían crear dos leads. Riesgo bajo, el robot atiende un turno a la vez | Índice único parcial en `leads (conversation_id)` (migración, con el sí de Omar) |
| 12 | Coste del sondeo de la campana | Hasta 5 consultas cada 60 s por panel abierto, tres con conteo exacto y sin índice dedicado. Con 42 leads no pesa | Índice parcial si `leads` crece |
| 13 | Sin `BOT_IP_HASH_SECRET`, la clave del correo pierde fuerza | La clave que evita correos repetidos queda derivada solo del identificador de la conversación | Exigir la variable en producción (`src/config/env.ts`) |
| 14 | El aviso emergente del panel no se anuncia | El `Toast` actual no tiene región viva: un lector de pantalla no lo lee. La campana sí tiene nombre accesible con el conteo | `src/components/ui/Toast.tsx` |
| 15 | El borrado de privacidad no alcanza todo | `/api/privacy/delete` distingue mayúsculas en el correo, y no encuentra un lead del robot que solo dejó celular si su conversación ya se borró | `src/app/api/privacy/delete/route.ts` |
| 16 | Dos conversaciones anteriores al arreglo quedaron sin lead | Son del 13 y del 25 dic 2026: están «con contacto», pero su lead nunca se creó. No se crearon a mano: es escribir en producción y solo Omar sabe si eran pruebas suyas | Lo decide Omar |
| 17 | El bot no se puede probar en las vistas previas | Preview lo tiene apagado (26 dic 2026). La prueba de extremo a extremo de los avisos se hizo en local | `BOT_VENTAS_ENABLED` en Preview (lo decide Omar) |

Antes de mejorar el guion, revisa conversaciones reales en `/admin/bot`: los
cambios se deciden con evidencia, no con suposiciones.
