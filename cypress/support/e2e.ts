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

Cypress.on('window:before:load', (win) => {
  const original = win.navigator.sendBeacon.bind(win.navigator);
  win.navigator.sendBeacon = (url, datos) => (String(url).includes(RUTA_VITALS) ? true : original(url, datos));
});

const cortarVitals = () => {
  cy.intercept('POST', RUTA_VITALS, { statusCode: 204, log: false });
};
before(cortarVitals);
beforeEach(cortarVitals);

export {};
