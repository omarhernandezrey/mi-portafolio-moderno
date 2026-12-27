// Sin comandos personalizados por ahora.
// (abrirChat/enviarMensajeChat/aceptarConsentimiento se eliminaron junto
// con cypress/e2e/chatbot.cy.ts: probaban el chatbot, que ya no existe en
// el sitio — ver cypress/e2e/smoke.cy.ts.)

/**
 * Las visitas de las pruebas no son visitantes. `WebVitalsReporter` manda LCP, INP y CLS a
 * `/api/analytics/vitals`, y esa ruta inserta en la base real (la misma en local, en las vistas previas y en
 * producción): cada corrida dejaba filas de métricas que no eran de nadie. Aquí se cortan las dos vías de salida:
 *
 * - `sendBeacon`, la habitual. Sale al ocultarse o cerrarse la pestaña, cuando el intercept de un test puede ya
 *   no estar activo, así que se corta en la propia página: la métrica se da por enviada y no sale ninguna petición.
 * - el `fetch` de reserva, con un intercept. Cypress borra los intercepts al empezar cada test: `before` cubre las
 *   visitas que cada spec hace en su propio `before`, y `beforeEach` el resto.
 */
const RUTA_VITALS = '/api/analytics/vitals';

/**
 * Ninguna corrida habla con el bot de verdad. `POST /api/bot/chat` guarda la conversación en la base real y avisa
 * a Omar por Telegram aunque el bot esté apagado. Cada test que escribe en el chat pone su propio stub, que gana a
 * este porque se define después; una petición sin stub recibe aquí un 503 y no llega al servidor.
 */
const RUTA_BOT = '/api/bot/chat';

Cypress.on('window:before:load', (win) => {
  const original = win.navigator.sendBeacon.bind(win.navigator);
  win.navigator.sendBeacon = (url, datos) => (String(url).includes(RUTA_VITALS) ? true : original(url, datos));
});

const cortarSalidas = () => {
  cy.intercept('POST', RUTA_VITALS, { statusCode: 204, log: false });
  cy.intercept('POST', RUTA_BOT, { statusCode: 503, body: 'Cypress: petición al bot sin stub' });
};
before(cortarSalidas);
beforeEach(cortarSalidas);

export {};
