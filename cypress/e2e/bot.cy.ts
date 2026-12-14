/**
 * Chat del bot de ventas en el robot del sitio. Nunca llama a la API real:
 * `POST /api/bot/chat` se intercepta siempre.
 * Requiere: dev server o build corriendo en localhost:3000.
 *
 * El chat vive en la tablet del robot, que necesita WebGL. Sin WebGL el sitio monta el
 * botón flotante de WhatsApp: la spec lo comprueba y OMITE (no pasa ni falla) los casos del chat.
 */

const RUTA = '/api/bot/chat';
const ROBOT = '[data-testid="robot-companion"][tabindex="0"]';
const RESPALDO = '[data-testid="whatsapp-toggle"]';
// El menú móvil también es role="dialog": el del chat es el modal que contiene el campo de texto.
const DIALOGO = 'div[role="dialog"][aria-modal="true"]:has(textarea)';
// Con WebGL por software (Electron/Chrome headless, CI) la tablet tarda ~2,5 min en asentarse:
// por eso el chat se abre UNA vez por bloque y los casos comparten la página (testIsolation: false).
const ESPERA_TABLET = 300000;
const WA = /^https:\/\/wa\.me\/\d{10,15}\?text=.+/;
// Textos fijos de src/locales/es/common.json y src/lib/bot/respaldo.ts.
const TEXTO_RESPALDO = 'En este momento no puedo responderle por aquí. Escríbale a Omar por WhatsApp y le contesta él.';
const TEXTO_BOT = 'Con gusto. Cuénteme a qué se dedica su negocio.';

const respuestaTexto = (cuerpo: string, estado: 'ok' | 'respaldo') => ({
  statusCode: 200,
  headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'x-bot-estado': estado },
  body: cuerpo,
});

/** ¿Tiene WebGL el navegador de la prueba? (la página ya está cargada) */
function conWebGL(): Cypress.Chainable<boolean> {
  return cy.window().then((win) => {
    const lienzo = win.document.createElement('canvas');
    return !!(lienzo.getContext('webgl2') ?? lienzo.getContext('webgl'));
  });
}

/** Abre el chat: el robot vuela al centro y saca la tablet; espera a que el diálogo esté listo. */
function abrirChat() {
  cy.get(ROBOT, { timeout: 60000 }).should('be.visible').click({ waitForAnimations: false });
  cy.get(DIALOGO, { timeout: ESPERA_TABLET }).should('not.have.class', 'invisible').and('have.css', 'opacity', '1');
}

const textarea = () => cy.get(`${DIALOGO} textarea`);
const enlaceWhatsApp = () => cy.get(`${DIALOGO} a[href^="https://wa.me/"]`).first();

describe('Bot de ventas: chat del robot', { testIsolation: false }, () => {
  let hayWebGL = false;

  before(function () {
    cy.visit('/');
    conWebGL().then((v) => {
      hayWebGL = v;
      cy.log(v ? 'WebGL disponible: se prueba el chat' : 'SIN WebGL: se omiten los casos del chat');
      if (v) abrirChat();
    });
  });

  it('sin WebGL el sitio ofrece el botón flotante de WhatsApp (los casos del chat se omiten)', function () {
    if (hayWebGL) return this.skip();
    cy.get(RESPALDO, { timeout: 30000 }).should('be.visible').click();
    cy.get('a[role="menuitem"][href^="https://wa.me/"]').first().should('have.attr', 'href').and('match', WA);
  });

  describe('con WebGL', { testIsolation: false }, () => {
    beforeEach(function () {
      if (!hayWebGL) return this.skip();
    });

    it('antes de escribir se ve que es una IA y que la conversación se guarda, con enlace a /privacidad', () => {
      cy.intercept('POST', RUTA, respuestaTexto(TEXTO_BOT, 'ok')).as('chat');
      cy.get(DIALOGO).within(() => {
        cy.contains('inteligencia artificial').should('be.visible');
        cy.contains('se guarda').should('be.visible');
        cy.contains('a', 'Política de privacidad').should('be.visible').and('have.attr', 'href').and('match', /\/privacidad$/);
      });
      cy.get('@chat.all').should('have.length', 0);
    });

    it('envía un mensaje y la respuesta aparece en el historial', () => {
      cy.intercept('POST', RUTA, respuestaTexto(TEXTO_BOT, 'ok')).as('chat');
      textarea().type('Tengo una panadería{enter}');
      cy.wait('@chat').its('request.body').should((cuerpo) => {
        expect(cuerpo.mensaje).to.eq('Tengo una panadería');
        expect(cuerpo.sessionId).to.match(/^[0-9a-f-]{36}$/i);
      });
      cy.get(DIALOGO).within(() => {
        cy.contains('Tengo una panadería').should('be.visible');
        cy.contains(TEXTO_BOT, { timeout: 15000 }).should('be.visible');
      });
    });

    it('con la respuesta de respaldo (bot apagado) se ve el enlace a WhatsApp', () => {
      cy.intercept('POST', RUTA, respuestaTexto(TEXTO_RESPALDO, 'respaldo')).as('chat');
      textarea().type('Hola{enter}');
      cy.wait('@chat');
      cy.get(DIALOGO).within(() => {
        cy.contains(TEXTO_RESPALDO, { timeout: 15000 }).should('be.visible');
      });
      enlaceWhatsApp().should('be.visible').and('have.attr', 'href').and('match', WA);
    });

    it('con un 503 se muestra el error recuperable y sigue el enlace a WhatsApp', () => {
      cy.intercept('POST', RUTA, { statusCode: 503, body: 'no disponible' }).as('chat');
      textarea().type('Hola{enter}');
      cy.wait('@chat');
      cy.get(`${DIALOGO} [role="alert"]`, { timeout: 15000 }).should('be.visible');
      enlaceWhatsApp().should('be.visible').and('have.attr', 'href').and('match', WA);
    });
  });
});

/** Chat en un teléfono con puntero táctil emulado: los mismos controles de 44 px y nada desborda. */
function casosTelefono(ancho: number, alto: number, orientacion: 'vertical' | 'horizontal', anchoRelativo?: [number, number]) {
// viewportWidth/Height en la suite: Cypress repone el viewport al empezar cada test, y con el de por defecto
// (1280×720) la tablet abierta se giraría a apaisado entre test y test.
describe(`Bot de ventas: chat a ${ancho}×${alto}`, { testIsolation: false, viewportWidth: ancho, viewportHeight: alto }, () => {
  let hayWebGL = false;

  before(function () {
    cy.viewport(ancho, alto);
    cy.visit('/');
    // Móvil real: puntero táctil. Sin emulación, Chrome de escritorio usa las alturas compactas de ratón (36 px).
    cy.then(() =>
      Cypress.automation('remote:debugger:protocol', {
        command: 'Emulation.setTouchEmulationEnabled',
        params: { enabled: true, maxTouchPoints: 1 },
      }).catch(() => cy.log('No se pudo emular el toque')),
    );
    cy.reload();
    conWebGL().then((v) => {
      hayWebGL = v;
      if (v) abrirChat();
    });
  });

  after(() => {
    cy.then(() =>
      Cypress.automation('remote:debugger:protocol', {
        command: 'Emulation.setTouchEmulationEnabled',
        params: { enabled: false },
      }).catch(() => undefined),
    );
  });

  it('los controles miden al menos 44 px y nada desborda la tablet', function () {
    if (!hayWebGL) return this.skip();
    cy.intercept('POST', RUTA, respuestaTexto(TEXTO_BOT, 'ok'));
    cy.get(DIALOGO).then(($d) => {
      const dialogo = $d[0]!;
      // Medidas de maquetación (offset*): la tablet se proyecta en perspectiva y getBoundingClientRect las deformaría.
      const chicos: string[] = [];
      dialogo.querySelectorAll<HTMLElement>('button, a[href]').forEach((el) => {
        if (el.offsetParent === null) return; // no visible
        if (el.offsetWidth < 44 || el.offsetHeight < 44) {
          chicos.push(`${el.tagName.toLowerCase()} "${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 40)}" ${el.offsetWidth}x${el.offsetHeight}`);
        }
      });
      expect(chicos, `controles menores de 44 px: ${chicos.join(' | ')}`).to.have.length(0);
      expect(dialogo.scrollWidth, 'el diálogo no desborda en horizontal').to.be.at.most(dialogo.clientWidth);
      const region = dialogo.querySelector<HTMLElement>('[role="region"]');
      if (region) expect(region.scrollWidth, 'el historial no desborda en horizontal').to.be.at.most(region.clientWidth);
      // La presentación (texto largo) ocupa el historial de izquierda a derecha: sin hueco libre a la derecha.
      const intro = region?.querySelector<HTMLElement>('ol li p');
      if (region && intro) {
        const estilo = getComputedStyle(region);
        const util = region.clientWidth - parseFloat(estilo.paddingLeft) - parseFloat(estilo.paddingRight);
        expect(intro.offsetWidth, 'la burbuja del robot usa todo el ancho del historial').to.be.at.least(util - 2);
      }
      const padre = dialogo.parentElement!;
      expect(padre.scrollWidth, 'el contenedor de la tablet no desborda').to.be.at.most(padre.clientWidth);
    });
  });

  it(`la tablet se presenta en ${orientacion === 'vertical' ? 'retrato' : 'apaisado'} y el diálogo cabe en el viewport`, function () {
    if (!hayWebGL) return this.skip();
    cy.get(DIALOGO).should('have.attr', 'data-orientacion', orientacion);
    // getBoundingClientRect SÍ interesa aquí: mide la pantalla ya proyectada sobre la tablet.
    cy.get(DIALOGO).should(($d) => {
      const r = $d[0]!.getBoundingClientRect();
      expect(r.left, 'dentro por la izquierda').to.be.at.least(-1);
      expect(r.top, 'dentro por arriba').to.be.at.least(-1);
      expect(r.right, 'dentro por la derecha').to.be.at.most(ancho + 1);
      expect(r.bottom, 'dentro por abajo').to.be.at.most(alto + 1);
      expect(r.height, 'cabe en el alto del viewport').to.be.at.most(alto);
      if (orientacion === 'vertical') expect(r.height, 'más alto que ancho').to.be.greaterThan(r.width);
      if (anchoRelativo) expect(r.width / ancho, 'ancho del diálogo respecto al viewport').to.be.within(...anchoRelativo);
    });
  });
});
}

// El encuadre muestra el marco completo de la tablet: la pantalla ocupa ~70 % del ancho en 375×812 (60-80 %).
casosTelefono(375, 812, 'vertical', [0.6, 0.8]);
// Teléfono girado: el diálogo debe caber en los 375 px de alto.
casosTelefono(812, 375, 'horizontal');
