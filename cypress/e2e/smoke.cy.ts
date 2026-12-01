/**
 * Smoke tests de páginas clave del sitio.
 * Requiere: npm run dev / npm start corriendo en localhost:3000
 */

describe('Smoke tests — páginas clave', () => {
  beforeEach(() => {
    cy.visit('/');
    cy.clearLocalStorage();
  });

  describe('Contacto por WhatsApp (robot acompañante o botón de respaldo)', () => {
    it('en la home lleva a wa.me con un número válido', () => {
      // Con WebGL aparece el robot (listo = tabindex 0); sin WebGL, o si el modelo falla, el
      // botón flotante de siempre. El robot carga en reposo del navegador: margen amplio.
      const ROBOT = '[data-testid="robot-companion"][tabindex="0"]';
      const RESPALDO = '[data-testid="whatsapp-toggle"]';
      // No se hardcodea el número: el workflow puede configurarlo vía
      // NEXT_PUBLIC_WHATSAPP_NUMBER. Se valida que el enlace sea un wa.me
      // real, con número E.164 y mensaje precargado no vacío.
      const WA = /^https:\/\/wa\.me\/\d{10,15}\?text=.+/;
      cy.get(`${ROBOT}, ${RESPALDO}`, { timeout: 30000 })
        .first()
        .then(($el) => {
          if ($el.is(RESPALDO)) {
            cy.wrap($el).should('be.visible').click();
            cy.get('a[role="menuitem"][href^="https://wa.me/"]').first().should('have.attr', 'href').and('match', WA);
            return;
          }
          // El robot se puede pulsar en vuelo; con WebGL por software Cypress no logra medir si
          // está quieto, así que no espera animaciones. Saca la tablet (unos segundos de
          // secuencia) y el chat ofrece WhatsApp.
          cy.wrap($el).should('be.visible').click({ waitForAnimations: false });
          cy.get('[role="dialog"] a[href^="https://wa.me/"]', { timeout: 30000 })
            .first()
            .should('have.attr', 'href')
            .and('match', WA);
        });
    });
  });

  describe('Calculadora de presupuesto', () => {
    it('la página /calculadora carga correctamente', () => {
      cy.visit('/calculadora');
      cy.get('h1, h2').should('exist');
    });

    it('tiene inputs de selección de servicio', () => {
      cy.visit('/calculadora');
      cy.get('select, input[type="radio"], button').should('have.length.greaterThan', 0);
    });
  });

  describe('Blog MDX', () => {
    it('la página /blog carga con al menos un artículo', () => {
      cy.visit('/blog');
      cy.get('h1, h2, article, a[href*="/blog/"]').should('exist');
    });
  });

  describe('Política de privacidad', () => {
    it('/privacidad carga y contiene texto legal', () => {
      cy.visit('/privacidad');
      cy.contains(/habeas data|protección de datos|datos personales/i).should('exist');
    });
  });

  describe('Status page', () => {
    it('/status carga y muestra indicadores', () => {
      cy.visit('/status');
      cy.get('h1, h2').should('exist');
    });
  });

  describe('Lead magnets', () => {
    it('/recursos carga con documentos descargables', () => {
      cy.visit('/recursos');
      cy.get('a, button').should('have.length.greaterThan', 0);
    });
  });

  describe('SEO programático', () => {
    it('rutas de servicios×ciudad cargan correctamente', () => {
      cy.visit('/servicios/desarrollo-web/bogota');
      cy.get('h1').should('exist');
    });
  });
});
