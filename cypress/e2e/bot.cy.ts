/**
 * Chat del bot de ventas en el robot del sitio. Nunca llama a la API real: cada test intercepta
 * `POST /api/bot/chat` con su stub, y `cypress/support/e2e.ts` corta con un 503 la petición que se escape.
 * Requiere: dev server o build corriendo en localhost:3000.
 *
 * El chat vive en la tablet del robot, que necesita WebGL. Sin WebGL el sitio monta el
 * botón flotante de WhatsApp: la spec lo comprueba y OMITE (no pasa ni falla) los casos del chat.
 */

import type { EventoBot } from '../../src/lib/bot/tarjetas';

const RUTA = '/api/bot/chat';
const ROBOT = '[data-testid="robot-companion"][tabindex="0"]';
const RESPALDO = '[data-testid="whatsapp-toggle"]';
// El menú móvil también es role="dialog": el del chat es el modal que contiene el campo de texto.
const DIALOGO = 'div[role="dialog"][aria-modal="true"]:has(textarea)';
// Con WebGL por software (Electron/Chrome headless, CI) la tablet tarda unos 3 min en asentarse (2,9–3,3 min
// medidos en local el 26 dic 2026): por eso el chat se abre UNA vez por bloque y los casos comparten la página
// (testIsolation: false).
const ESPERA_TABLET = 300000;

// Teclas sin pausa. Con la pausa por defecto (10 ms) Cypress suelta el hilo entre tecla y tecla y, con WebGL por
// software, cada suelta deja pasar un fotograma entero de la escena (4–10 s en una máquina cargada): «Tengo una
// panadería» tardaba 102 s y `type` agotaba sus 10 s. Sin pausa, 4,7 s en la misma página (26 dic 2026).
// Va aquí y no en la configuración del test porque Cypress la lee con `||` y un 0 cae al valor por defecto; así
// cubre también `clear()`, que no acepta `delay`.
Cypress.Keyboard.defaults({ keystrokeDelay: 0 });
const WA = /^https:\/\/wa\.me\/\d{10,15}\?text=.+/;
// Textos fijos de src/locales/es/common.json y src/lib/bot/respaldo.ts.
const TEXTO_RESPALDO = 'En este momento no puedo responderle por aquí. Escríbale a Omar por WhatsApp y le contesta él.';
const TEXTO_BOT = 'Con gusto. Cuénteme a qué se dedica su negocio.';

const respuestaTexto = (cuerpo: string, estado: 'ok' | 'respaldo') => ({
  statusCode: 200,
  headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'x-bot-estado': estado },
  body: cuerpo,
});

/** Respuesta en flujo NDJSON, como la de la ruta cuando el cliente la pide: un evento por línea. */
const respuestaNdjson = (eventos: EventoBot[]) => ({
  statusCode: 200,
  headers: { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store' },
  body: eventos.map((e) => `${JSON.stringify(e)}\n`).join(''),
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

/**
 * Escribe y envía con Enter, en dos comandos. Si `type` agota su tiempo, Cypress sigue tecleando por detrás: un
 * `{enter}` en el mismo comando llegaba cuando el stub del test ya no existía y la petición salía al servidor,
 * que guarda en la base real y avisa a Omar (pasó el 26 dic 2026). Con el Enter aparte, un `type` que falla no envía.
 */
function escribirYEnviar(texto: string, { limpiar = false, force = false }: { limpiar?: boolean; force?: boolean } = {}) {
  if (limpiar) textarea().clear({ force });
  textarea().type(texto, { force });
  textarea().type('{enter}', { force });
}

// ── Tema fijo de la pantalla (`.tablet-pantalla`, «La Regla de la Pantalla Aislada» de DESIGN.md) ──────────────

// Las diez paletas del sitio: una clase en <html>; la primera no lleva clase (src/hooks/usePalette.ts).
const PALETAS = ['', 'palette2', 'palette3', 'palette4', 'palette5', 'palette6', 'palette7', 'palette8', 'palette9', 'palette10'];
// Lo que un tema puede cambiar en un elemento.
const ESTILOS_DE_TEMA = ['color', 'background-color', 'background-image', 'border-top-color', 'font-family', 'font-size', 'box-shadow', 'text-shadow', 'caret-color'];
// Mínimos de WCAG 2.2: texto (1.4.3) y contorno de un control (1.4.11).
const CONTRASTE_TEXTO = 4.5;
const CONTRASTE_CONTROL = 3;
// Tamaño mínimo del cuerpo tal como llega al ojo, con la proyección 3D ya aplicada.
const CUERPO_MINIMO_PX = 16;

type RGBA = [number, number, number, number];

/**
 * Color calculado a RGBA (canales de 0 a 255, alfa de 0 a 1). Chrome lo da como `rgb()`/`rgba()` o, cuando sale de
 * `color-mix` (las clases con opacidad de Tailwind), como `color(srgb r g b / a)` con canales de 0 a 1.
 */
function leerColor(css: string): RGBA {
  const srgb = css.match(/^color\(srgb\s+([^)]+)\)$/);
  const p = (srgb?.[1] ?? css.match(/^rgba?\(([^)]+)\)$/)?.[1] ?? '').split(/[,\s/]+/).filter(Boolean).map(Number);
  // Un formato sin leer no puede pasar por transparente: daría contrastes falsos.
  if (p.length < 3 || p.some(Number.isNaN)) throw new Error(`color sin leer: «${css}»`);
  const k = srgb ? 255 : 1;
  return [p[0]! * k, p[1]! * k, p[2]! * k, p[3] ?? 1];
}

/** `encima` pintado sobre `debajo` (opaco). */
const componer = (encima: RGBA, debajo: RGBA): RGBA => [0, 1, 2].map((i) => encima[i]! * encima[3] + debajo[i]! * (1 - encima[3])).concat(1) as RGBA;

function contraste(a: RGBA, b: RGBA): number {
  const luminancia = (c: RGBA) => {
    const [r, g, bl] = [c[0], c[1], c[2]].map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [clara, oscura] = [luminancia(a), luminancia(b)].sort((x, y) => y - x) as [number, number];
  return (clara + 0.05) / (oscura + 0.05);
}

/** Fondo sobre el que se pinta un elemento: compone sus ancestros hasta el diálogo, que es opaco. */
function fondoReal(el: Element, dialogo: Element): RGBA {
  const capas: RGBA[] = [];
  for (let n: Element | null = el; n; n = n === dialogo ? null : n.parentElement) {
    const c = leerColor(getComputedStyle(n).backgroundColor);
    if (c[3] > 0) capas.push(c);
    if (c[3] === 1) break;
  }
  return capas.reduceRight<RGBA>((debajo, capa) => componer(capa, debajo), [0, 0, 0, 1]);
}

/**
 * Menor escala con la que la proyección 3D pinta la parte visible de un párrafo, o `null` si no se ve.
 * La pantalla se aleja hacia arriba, así que la vertical se mide renglón a renglón (la media de una burbuja
 * medio tapada contaría la parte que no se ve); la horizontal, en la caja.
 */
function escalaALaVista(p: HTMLElement, marco: DOMRect): number | null {
  const dentro = (r: DOMRect) => r.top >= marco.top - 1 && r.bottom <= marco.bottom + 1;
  const caja = p.getBoundingClientRect();
  const horizontal = caja.width / p.offsetWidth;
  const rango = p.ownerDocument.createRange();
  rango.selectNodeContents(p);
  const renglones = Array.from(rango.getClientRects())
    .filter(dentro)
    .map((r) => r.top)
    .sort((a, b) => a - b)
    .filter((arriba, i, todos) => i === 0 || arriba - todos[i - 1]! > 1);
  const paso = parseFloat(getComputedStyle(p).lineHeight);
  if (renglones.length >= 2 && paso > 0) {
    return Math.min(horizontal, ...renglones.slice(1).map((arriba, i) => (arriba - renglones[i]!) / paso));
  }
  // Un solo renglón a la vista: vale la caja, si se ve entera.
  return dentro(caja) ? Math.min(horizontal, caja.height / p.offsetHeight) : null;
}

/** Los estilos de tema de cada elemento de la pantalla, en orden de documento. */
function firmaDePantalla(dialogo: HTMLElement): string[] {
  const estilos = (el: Element, pseudo?: string) => {
    const e = getComputedStyle(el, pseudo);
    return ESTILOS_DE_TEMA.map((p) => e.getPropertyValue(p)).join(' | ');
  };
  return [dialogo, ...Array.from(dialogo.querySelectorAll('*'))].flatMap((el, i) => {
    const quien = `${i} <${el.tagName.toLowerCase()}>`;
    return el.tagName === 'TEXTAREA' ? [`${quien} ${estilos(el)}`, `${quien}::placeholder ${estilos(el, '::placeholder')}`] : [`${quien} ${estilos(el)}`];
  });
}

/**
 * Casos del tema fijo, sobre el chat ya abierto. Se registran en cada disposición (escritorio, teléfono en
 * vertical y girado) porque el tamaño del texto depende de cuánto encoge la pantalla la escena 3D en cada una.
 * Los tres parten del mismo estado, que cada uno prepara por su cuenta: un intercambio en el historial y texto
 * en el campo, es decir, burbujas de las dos partes y «Enviar» habilitado.
 */
function casosDeTemaFijo(disposicion: string, hayWebGL: () => boolean) {
  const ponerPaleta = (doc: Document, clase: string) => {
    PALETAS.forEach((p) => p && doc.documentElement.classList.remove(p));
    if (clase) doc.documentElement.classList.add(clase);
  };
  const paletaPuesta = (doc: Document) => PALETAS.find((p) => p && doc.documentElement.classList.contains(p)) ?? '';
  // Se puede repetir sin acumular nada: no depende de lo que dejó el caso anterior ni de si falló.
  const prepararPantalla = () => {
    cy.intercept('POST', RUTA, respuestaTexto(TEXTO_BOT, 'ok'));
    // Hace falta una burbuja de cada parte; en el teléfono el historial aún no tiene ninguna.
    cy.get(DIALOGO).then(($d) => {
      if ($d.find('ol[aria-live] li').length >= 2) return;
      escribirYEnviar('Hola', { limpiar: true, force: true });
      cy.contains(`${DIALOGO} ol[aria-live] p`, TEXTO_BOT, { timeout: 15000 }).should('exist');
    });
    // Con texto escrito «Enviar» está habilitado: es el par que con la paleta clara quedaba en 2,0:1.
    textarea().clear({ force: true }).type('Hola', { force: true });
    cy.get(`${DIALOGO} form button[type="submit"]`).should('not.be.disabled');
  };

  it(`el texto se lee: cuerpo de ${CUERPO_MINIMO_PX} px o más ya proyectado y contraste suficiente en cada par`, function () {
    if (!hayWebGL()) return this.skip();
    prepararPantalla();
    cy.get(DIALOGO).then(($d) => {
      const dialogo = $d[0]!;
      const region = dialogo.querySelector<HTMLElement>('[role="region"]')!;
      const marco = region.getBoundingClientRect();

      // Tamaño que llega al ojo: el de maqueta por la menor escala con que la proyección 3D pinta lo que se ve.
      const pequenas: string[] = [];
      let medidas = 0;
      region.querySelectorAll<HTMLElement>('ol li p').forEach((p) => {
        const escala = escalaALaVista(p, marco);
        if (escala === null) return; // fuera de la vista
        medidas += 1;
        const efectivo = parseFloat(getComputedStyle(p).fontSize) * escala;
        if (efectivo < CUERPO_MINIMO_PX) pequenas.push(`«${(p.textContent ?? '').slice(0, 24)}» ${efectivo.toFixed(2)} px`);
      });
      expect(medidas, 'burbujas a la vista').to.be.at.least(1);
      expect(pequenas, `burbujas con el cuerpo por debajo de ${CUERPO_MINIMO_PX} px: ${pequenas.join(' | ')}`).to.have.length(0);

      const flojos: string[] = [];
      const comprobar = (el: Element, que: string, minimo: number, pseudo?: string) => {
        const fondo = fondoReal(el, dialogo);
        const c = contraste(componer(leerColor(getComputedStyle(el, pseudo).color), fondo), fondo);
        if (c < minimo) flojos.push(`${que} ${c.toFixed(2)}:1 (mínimo ${minimo})`);
      };
      let deCadaParte = 0;
      dialogo.querySelectorAll<HTMLElement>('h2, p, li > span, [role="alert"] > span, a[href], button, form span[id]').forEach((el) => {
        if (el.offsetParent === null || el.classList.contains('sr-only')) return; // no se ve
        if (el.matches('ol[aria-live] p')) deCadaParte += 1;
        const propio = (el.textContent ?? '').trim();
        const nombre = `<${el.tagName.toLowerCase()}> «${(propio || el.getAttribute('aria-label') || '').slice(0, 24)}»`;
        // Con texto, el mínimo de texto. Un control de solo icono, el de un control y medido en el icono,
        // que puede llevar color propio (el de WhatsApp).
        comprobar(propio ? el : (el.querySelector('svg') ?? el), nombre, propio ? CONTRASTE_TEXTO : CONTRASTE_CONTROL);
      });
      expect(deCadaParte, 'burbujas del historial comprobadas').to.be.at.least(2);
      const campo = dialogo.querySelector<HTMLTextAreaElement>('textarea')!;
      comprobar(campo, 'texto del campo', CONTRASTE_TEXTO);
      comprobar(campo, 'texto de ayuda del campo', CONTRASTE_TEXTO, '::placeholder');
      // El contorno del campo se pinta sobre su propio fondo y debe distinguirse de él y de la pantalla.
      const fondoCampo = fondoReal(campo, dialogo);
      const contorno = componer(leerColor(getComputedStyle(campo).borderTopColor), fondoCampo);
      const pantalla = fondoReal(dialogo, dialogo);
      if (contraste(contorno, fondoCampo) < CONTRASTE_CONTROL) flojos.push(`contorno del campo sobre el campo ${contraste(contorno, fondoCampo).toFixed(2)}:1`);
      if (contraste(contorno, pantalla) < CONTRASTE_CONTROL) flojos.push(`contorno del campo sobre la pantalla ${contraste(contorno, pantalla).toFixed(2)}:1`);
      expect(flojos, `pares sin contraste suficiente: ${flojos.join(' | ')}`).to.have.length(0);
    });
  });

  it('la pantalla se ve igual con las diez paletas del sitio', function () {
    if (!hayWebGL()) return this.skip();
    prepararPantalla();
    cy.get(DIALOGO).then(($d) => {
      const dialogo = $d[0]!;
      const doc = dialogo.ownerDocument;
      const previa = paletaPuesta(doc);
      // Sin transiciones: con ellas, el estilo calculado justo tras cambiar de paleta sería todavía el anterior.
      const sinTransiciones = doc.createElement('style');
      sinTransiciones.textContent = '*, *::before, *::after { transition: none !important; }';
      doc.head.appendChild(sinTransiciones);
      // Testigo fuera de la pantalla con los mismos tokens: si él no cambiara, la comparación no probaría nada.
      const testigo = doc.createElement('div');
      testigo.hidden = true;
      testigo.style.cssText = 'color: var(--primary-color); background-color: var(--background-color); border: 1px solid var(--text-color);';
      doc.body.appendChild(testigo);
      try {
        expect(dialogo.classList.contains('tablet-pantalla'), 'el diálogo lleva el ámbito').to.eq(true);
        ponerPaleta(doc, '');
        const base = firmaDePantalla(dialogo);
        const fuera = new Set<string>();
        PALETAS.forEach((clase, i) => {
          ponerPaleta(doc, clase);
          fuera.add(firmaDePantalla(testigo).join());
          const firma = firmaDePantalla(dialogo);
          expect(firma.length, `paleta ${i + 1}: mismos elementos`).to.eq(base.length);
          expect(firma.filter((fila, j) => fila !== base[j]).slice(0, 5), `paleta ${i + 1}: estilos que cambian dentro de la pantalla`).to.deep.eq([]);
        });
        expect(fuera.size, 'paletas que sí cambian el testigo de fuera').to.eq(PALETAS.length);
      } finally {
        ponerPaleta(doc, previa);
        sinTransiciones.remove();
        testigo.remove();
      }
    });
  });

  // Capturas para comparar a ojo (artefacto `cypress-screenshots` del CI): una paleta oscura, la clara y la última.
  it('deja capturas de la pantalla con las paletas 1, 4 y 10', function () {
    if (!hayWebGL()) return this.skip();
    prepararPantalla();
    let previa = '';
    cy.document().then((doc) => {
      previa = paletaPuesta(doc);
    });
    [1, 4, 10].forEach((n) => {
      cy.document().then((doc) => ponerPaleta(doc, PALETAS[n - 1]!));
      // Las transiciones de color del sitio duran menos que esta espera.
      cy.wait(600);
      // Sin congelar temporizadores: con la escena 3D montada, reanudarlos de golpe rompe React (ver visual-regression.cy.ts).
      cy.screenshot(`tablet-${disposicion}-paleta-${n}`, { capture: 'viewport', overwrite: true, disableTimersAndAnimations: false });
    });
    cy.document().then((doc) => ponerPaleta(doc, previa));
    textarea().clear({ force: true });
  });
}

// ── Tarjetas del mensaje y visor de demos ──────────────
// Con el visor abierto no hay campo de texto y DIALOGO (`:has(textarea)`) deja de casar: se busca la pantalla.
const PANTALLA = 'div[role="dialog"][aria-modal="true"].tablet-pantalla';
const TARJETA_PROYECTO = '[data-testid="tarjeta-proyecto"]';
const TARJETA_COTIZACION = '[data-testid="tarjeta-cotizacion"]';
const VER = '[data-testid="tarjeta-proyecto-ver"]';
const VISOR = '[data-testid="visor-proyecto"]';
const VOLVER = '[data-testid="visor-volver"]';
const MARCO = '[data-testid="visor-marco"]';
// En escritorio la demo se abre en una ventana propia, en un portal fuera de la tablet (falla 3); la pantalla queda
// inerte debajo, con la conversación a la vista. La ventana lleva `.tablet-pantalla` en su envoltorio, no en el diálogo.
const VENTANA_VISOR = '.tablet-pantalla > div[role="dialog"][aria-modal="true"]';
// Mínimo de la demo en escritorio (falla 3).
const DEMO_MIN_ESCRITORIO = { ancho: 700, alto: 420 } as const;
const DEMO_HTML = { statusCode: 200, headers: { 'content-type': 'text/html; charset=utf-8' }, body: '<!doctype html><title>Demo</title><p>Demo de prueba</p>' };

/** `frase` repetida y recortada a `n` caracteres: textos al máximo del contrato, hechos de palabras. */
const alMaximo = (frase: string, n: number) => frase.repeat(Math.ceil(n / frase.length)).slice(0, n).trim();

// Datos sintéticos con cada campo al máximo que admite src/lib/bot/tarjetas.ts: si caben así, caben siempre.
const PROYECTOS = [1, 2, 3].map((i) => ({
  tipo: 'proyecto' as const,
  id: `proyecto-de-prueba-${i}`,
  titulo: alMaximo(`Proyecto de prueba ${i} `, 40),
  descripcion: alMaximo('Sitio de ejemplo con datos sintéticos para la prueba. ', 140),
  demo: `https://example.com/demo-${i}`,
  // El servidor comprobó que la demo admite marco (src/lib/bot/marco.ts): solo así la tarjeta ofrece el visor.
  marco: true,
}));
const COTIZACION = {
  tipo: 'cotizacion' as const,
  servicio: 'servicio-de-prueba',
  nombre: alMaximo('Servicio de prueba con datos sintéticos ', 120),
  precio: alMaximo('Precio de prueba sin cifras reales ', 80),
  pago: alMaximo('Pago de prueba en dos partes ', 40),
  hasta: alMaximo('Fecha de prueba ', 40),
  plazo: alMaximo('Plazo de prueba en días hábiles ', 200),
  incluye: [alMaximo('Elemento incluido de prueba con texto largo ', 300), 'Elemento incluido de prueba 2', 'Elemento incluido de prueba 3'],
  noIncluye: [alMaximo('Elemento no incluido de prueba con texto largo ', 300), 'Elemento no incluido de prueba 2'],
  dominio: alMaximo('Texto de prueba sobre el dominio del sitio ', 400),
  muestra: alMaximo('Texto de prueba sobre la muestra sin costo ', 300),
};

/**
 * Controles por debajo del objetivo táctil de la pantalla y contenedores que desbordan en horizontal. Con medidas
 * de maqueta (offset*, scroll*, client*): la proyección 3D deforma las de getBoundingClientRect.
 */
function revisarMedidas(dialogo: HTMLElement, controles: HTMLElement[], contenedores: HTMLElement[]) {
  // El campo de un renglón mide 48 px en táctil (como Enviar) y 36 con ratón. El objetivo de los demás controles
  // es el táctil del proyecto, 44 px, y con ratón los mismos 36 del campo: los iconos de la cabecera miden 44.
  const campo = parseFloat(getComputedStyle(dialogo).getPropertyValue('--campo-min'));
  expect([36, 48], `alto del campo de un renglón (--campo-min = ${campo})`).to.include(campo);
  const minimo = campo === 36 ? 36 : 44;
  const visibles = controles.filter((el) => el.offsetParent !== null);
  expect(visibles.length, 'controles medidos').to.be.at.least(1);
  const chicos = visibles
    .filter((el) => el.offsetWidth < minimo || el.offsetHeight < minimo)
    .map((el) => `<${el.tagName.toLowerCase()}> «${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 30)}» ${el.offsetWidth}×${el.offsetHeight}`);
  expect(chicos, `controles menores de ${minimo} px: ${chicos.join(' | ')}`).to.have.length(0);
  const desbordan = contenedores
    .filter((el) => el.scrollWidth > el.clientWidth + 1)
    .map((el) => `${el.getAttribute('data-testid') ?? el.getAttribute('role') ?? el.tagName.toLowerCase()} ${el.scrollWidth}>${el.clientWidth}`);
  expect(desbordan, `contenedores que desbordan en horizontal: ${desbordan.join(' | ')}`).to.have.length(0);
}

/** Contraste sobre el fondo real: texto, 4,5:1; control de solo icono, 3:1 medido en el icono. */
function revisarContraste(dialogo: HTMLElement, elementos: HTMLElement[]) {
  const flojos: string[] = [];
  let medidos = 0;
  elementos.forEach((el) => {
    if (el.offsetParent === null || el.classList.contains('sr-only')) return; // no se ve
    const propio = (el.textContent ?? '').trim();
    const objetivo: Element | null = propio ? el : el.querySelector('svg');
    if (!objetivo) return; // vacío: nada que leer
    const minimo = propio ? CONTRASTE_TEXTO : CONTRASTE_CONTROL;
    const fondo = fondoReal(objetivo, dialogo);
    const c = contraste(componer(leerColor(getComputedStyle(objetivo).color), fondo), fondo);
    medidos += 1;
    if (c < minimo) flojos.push(`<${el.tagName.toLowerCase()}> «${(propio || el.getAttribute('aria-label') || '').slice(0, 24)}» ${c.toFixed(2)}:1 (mínimo ${minimo})`);
  });
  expect(medidos, 'elementos con contraste medido').to.be.at.least(1);
  expect(flojos, `pares sin contraste suficiente: ${flojos.join(' | ')}`).to.have.length(0);
}

/**
 * Tarjetas de proyecto y de cotización y visor de demos, sobre el chat ya abierto. Van DESPUÉS de los casos del
 * tema fijo: las notas de las tarjetas (13 px, el tamaño secundario de la pantalla) quedan dentro de `ol li`, donde
 * aquel caso mide el cuerpo. Al terminar se borra el historial guardado para que el bloque siguiente no lo restaure.
 */
function casosDeTarjetas(disposicion: string, hayWebGL: () => boolean) {
  describe('tarjetas del mensaje y visor de demos', { testIsolation: false }, () => {
    const ENVIAR = `${DIALOGO} form button[type="submit"]`;
    // Con el robot pintado por software y la máquina cargada, una captura tarda más que los 30 s por defecto.
    const ESPERA_CAPTURA = 120000;

    // Sobre `body`, que siempre está: sin WebGL no hay pantalla y el `after` no debe fallar.
    const cerrarVisorSiAbierto = () =>
      cy.get('body').then(($b) => {
        if ($b.find(VOLVER).length) cy.get(VOLVER).click({ force: true });
      });
    // Se puede repetir: un turno con tres proyectos y otro con una cotización, solo si aún no están.
    const prepararTarjetas = () => {
      cerrarVisorSiAbierto();
      cy.get(PANTALLA).then(($p) => {
        if ($p.find(TARJETA_COTIZACION).length) return;
        cy.intercept(
          'POST',
          RUTA,
          respuestaNdjson([
            { t: 'estado', clave: 'pensando' },
            { t: 'estado', clave: 'proyectos' },
            { t: 'texto', v: 'Estos son tres trabajos de prueba.' },
            { t: 'tarjetas', v: PROYECTOS },
            { t: 'fin', estado: 'ok' },
          ]),
        ).as('proyectos');
        escribirYEnviar('Quiero ver trabajos', { limpiar: true, force: true });
        // El cliente pide el flujo: sin él la ruta respondería en texto plano, sin tarjetas.
        cy.wait('@proyectos').its('request.headers.accept').should('include', 'application/x-ndjson');
        cy.get(`${PANTALLA} ${TARJETA_PROYECTO}`, { timeout: 15000 }).should('have.length.at.least', PROYECTOS.length);
        // El segundo mensaje se escribe ya, pero se envía cuando «Enviar» vuelve a estar habilitado.
        textarea().clear({ force: true }).type('Cuánto cuesta', { force: true });
        cy.get(ENVIAR, { timeout: 15000 }).should('not.be.disabled');
        cy.intercept(
          'POST',
          RUTA,
          respuestaNdjson([
            { t: 'estado', clave: 'pensando' },
            { t: 'estado', clave: 'cotizando' },
            { t: 'texto', v: 'Esta es una cotización de prueba.' },
            { t: 'tarjetas', v: [COTIZACION] },
            { t: 'fin', estado: 'ok' },
          ]),
        ).as('cotizacion');
        textarea().type('{enter}', { force: true });
        cy.wait('@cotizacion');
        cy.get(`${PANTALLA} ${TARJETA_COTIZACION}`, { timeout: 15000 }).should('have.length', 1);
        // Turno terminado: con texto escrito «Enviar» se habilita.
        textarea().clear({ force: true }).type('x', { force: true });
        cy.get(ENVIAR, { timeout: 15000 }).should('not.be.disabled');
        textarea().clear({ force: true });
      });
    };
    // Nada sale a la red: example.com responde aquí, y solo las demos con HTML.
    const demos = () => {
      cy.intercept('https://example.com/**', { statusCode: 404, body: '' });
      cy.intercept({ method: 'GET', url: /^https:\/\/example\.com\/demo-\d\/?$/ }, DEMO_HTML).as('demo');
    };

    it(`las tarjetas se leen, sus controles miden el objetivo táctil y nada desborda (${disposicion})`, function () {
      if (!hayWebGL()) return this.skip();
      prepararTarjetas();
      cy.get(PANTALLA).then(($p) => {
        const dialogo = $p[0]!;
        const region = dialogo.querySelector<HTMLElement>('[role="region"]')!;
        const tarjetas = Array.from(dialogo.querySelectorAll<HTMLElement>(`${TARJETA_PROYECTO}, ${TARJETA_COTIZACION}`));
        expect(tarjetas.length, 'tarjetas en el historial').to.be.at.least(PROYECTOS.length + 1);
        const controles = tarjetas.flatMap((t) => Array.from(t.querySelectorAll<HTMLElement>('button, a[href], summary')));
        revisarMedidas(dialogo, controles, [dialogo, region, ...tarjetas]);

        // El dato principal (título, precio) va al tamaño del cuerpo de la pantalla, que el caso del tema fijo mide
        // ya proyectado; lo que se ve entero aquí se mide también proyectado.
        const cuerpo = parseFloat(getComputedStyle(dialogo).getPropertyValue('--pantalla-cuerpo'));
        const marco = region.getBoundingClientRect();
        const principales = Array.from(dialogo.querySelectorAll<HTMLElement>(`${TARJETA_PROYECTO} > p:first-of-type, ${TARJETA_COTIZACION} > div:first-child > p:nth-of-type(2)`));
        expect(principales.length, 'títulos y precios').to.equal(tarjetas.length);
        const pequenos: string[] = [];
        principales.forEach((p) => {
          const tamano = parseFloat(getComputedStyle(p).fontSize);
          const escala = escalaALaVista(p, marco);
          const efectivo = escala === null ? null : tamano * escala;
          if (tamano < cuerpo || (efectivo !== null && efectivo < CUERPO_MINIMO_PX)) {
            pequenos.push(`«${(p.textContent ?? '').slice(0, 24)}» ${tamano} px${efectivo === null ? '' : `, ${efectivo.toFixed(2)} px a la vista`}`);
          }
        });
        expect(pequenos, `datos principales por debajo del cuerpo (${cuerpo} px): ${pequenos.join(' | ')}`).to.have.length(0);

        revisarContraste(dialogo, tarjetas.flatMap((t) => Array.from(t.querySelectorAll<HTMLElement>('p, span, li, summary, button, a[href]'))));
      });
      // La pestaña nueva no se abre en la prueba: basta con que el enlace lleve la demo y no exponga la página.
      cy.get(`${PANTALLA} [data-testid="tarjeta-proyecto-abrir"]`).first().should(($a) => {
        expect($a, 'enlace a la demo').to.have.attr('href', PROYECTOS[0]!.demo);
        expect($a, 'pestaña nueva').to.have.attr('target', '_blank');
        expect($a.attr('rel') ?? '', 'rel del enlace').to.include('noopener');
      });
    });

    it(`«Ver en vivo» monta un solo marco con la demo y Escape lo cierra sin cerrar el chat (${disposicion})`, function () {
      if (!hayWebGL()) return this.skip();
      // Escritorio: ventana flotante sobre la página. Teléfono: el visor ocupa la pantalla de la tablet.
      const flotante = disposicion === 'escritorio';
      const CONTENEDOR = flotante ? VENTANA_VISOR : PANTALLA;
      prepararTarjetas();
      demos();
      // Antes de tocar «Ver en vivo» no hay marco ni petición a la demo.
      cy.get(MARCO).should('not.exist');
      cy.get('@demo.all').should('have.length', 0);
      cy.get(`${PANTALLA} ${VER}`).first().then(($b) => {
        const origen = $b.attr('data-tarjeta-ver') ?? '';
        expect(origen, 'identidad del botón').to.match(/\S/);
        cy.wrap($b).click({ force: true });
        cy.wait('@demo');
        cy.get(VISOR).should('have.length', 1);
        cy.get(MARCO).should('have.length', 1);
        cy.get(`${CONTENEDOR} iframe`).should('have.length', 1);
        cy.get(MARCO).should(($m) => {
          expect($m, 'demo del marco').to.have.attr('src', PROYECTOS[0]!.demo);
          expect($m, 'permisos del marco').to.have.attr('sandbox', 'allow-scripts allow-same-origin allow-forms allow-popups');
          expect($m.attr('title') ?? '', 'título del marco').to.include(PROYECTOS[0]!.titulo);
        });
        // Teléfono: el visor sustituye la conversación. Escritorio: la conversación sigue debajo, inerte.
        if (flotante) cy.get(DIALOGO).should('have.attr', 'inert');
        else cy.get(`${PANTALLA} textarea`).should('not.exist');
        cy.focused().should('have.attr', 'data-testid', 'visor-volver');
        // Se reintenta: el marco se escala cuando ResizeObserver mide el área, después del primer pintado.
        cy.get(CONTENEDOR, { timeout: 10000 }).should(($p) => {
          const dialogo = $p[0]!;
          const visor = dialogo.querySelector<HTMLElement>(VISOR)!;
          const marco = dialogo.querySelector<HTMLElement>(MARCO)!;
          const area = marco.parentElement!;
          // El marco se maqueta al ancho virtual y se encoge con `transform`: su caja de maqueta es más ancha que el
          // área a propósito (el scrollWidth del área la cuenta sin escalar) y el área la recorta. Lo que se ve se mide
          // con getBoundingClientRect, que sí aplica la transformación: la demo ya encogida llena el área justa, sin
          // salirse ni dejar franjas vacías.
          const m = marco.getBoundingClientRect();
          const a = area.getBoundingClientRect();
          const medidas = `marco ${m.width.toFixed(1)}×${m.height.toFixed(1)} en (${m.left.toFixed(1)}, ${m.top.toFixed(1)}), área ${a.width.toFixed(1)}×${a.height.toFixed(1)} en (${a.left.toFixed(1)}, ${a.top.toFixed(1)})`;
          expect(m.left, `borde izquierdo: ${medidas}`).to.be.closeTo(a.left, 2);
          expect(m.top, `borde superior: ${medidas}`).to.be.closeTo(a.top, 2);
          expect(m.width, `ancho: ${medidas}`).to.be.closeTo(a.width, 2);
          expect(m.height, `alto: ${medidas}`).to.be.closeTo(a.height, 2);
          if (flotante) {
            expect(m.width, `ancho de la demo: ${medidas}`).to.be.at.least(DEMO_MIN_ESCRITORIO.ancho);
            expect(m.height, `alto de la demo: ${medidas}`).to.be.at.least(DEMO_MIN_ESCRITORIO.alto);
          }
          revisarMedidas(dialogo, Array.from(visor.querySelectorAll<HTMLElement>('button, a[href]')), [dialogo, visor]);
        });
        cy.get(CONTENEDOR).then(($p) => {
          const visor = $p[0]!.querySelector<HTMLElement>(VISOR)!;
          revisarContraste($p[0]!, Array.from(visor.querySelectorAll<HTMLElement>('p, span, button, a[href]')));
        });
        cy.screenshot(`tablet-${disposicion}-visor`, { capture: 'viewport', overwrite: true, disableTimersAndAnimations: false, timeout: ESPERA_CAPTURA });
        // Una sola carga: ni el escalado ni los repintados vuelven a pedir la demo.
        cy.get('@demo.all').should('have.length', 1);
        cy.focused().trigger('keydown', { eventConstructor: 'KeyboardEvent', key: 'Escape', bubbles: true });
        cy.get(VISOR).should('not.exist');
        cy.get(DIALOGO).should('not.have.attr', 'aria-hidden');
        cy.get(DIALOGO).should('not.have.attr', 'inert');
        cy.get(DIALOGO).should('not.have.class', 'invisible');
        cy.focused().should('have.attr', 'data-tarjeta-ver', origen);
      });
    });

    it(`«Volver al chat» cierra el visor y devuelve el foco a su tarjeta (${disposicion})`, function () {
      if (!hayWebGL()) return this.skip();
      prepararTarjetas();
      demos();
      cy.get(`${PANTALLA} ${VER}`).eq(1).then(($b) => {
        const origen = $b.attr('data-tarjeta-ver') ?? '';
        expect(origen, 'identidad del botón').to.match(/\S/);
        cy.wrap($b).click({ force: true });
        cy.wait('@demo');
        cy.get(MARCO).should('have.attr', 'src', PROYECTOS[1]!.demo);
        cy.get(VOLVER).click({ force: true });
        cy.get(VISOR).should('not.exist');
        cy.focused().should('have.attr', 'data-tarjeta-ver', origen);
        textarea().should('exist');
      });
    });

    it(`«Ver todo el detalle» despliega el resto de la cotización sin desbordar (${disposicion})`, function () {
      if (!hayWebGL()) return this.skip();
      prepararTarjetas();
      const DETALLE = `${PANTALLA} ${TARJETA_COTIZACION} details`;
      cy.get(DETALLE).should('not.have.attr', 'open');
      cy.get(`${DETALLE} > summary`).click({ force: true });
      cy.get(DETALLE).should('have.attr', 'open');
      // El chevrón da media vuelta. Se lee el estado final sin esperar a la transición: con la máquina cargada el
      // primer fotograma tras el clic puede tardar más que el reintento, y hasta entonces sigue en su valor de partida.
      cy.get(`${DETALLE} > summary svg`).should(($s) => {
        const icono = $s[0]!;
        icono.getAnimations().forEach((animacion) => animacion.finish());
        const transformacion = getComputedStyle(icono).transform;
        const a = /^matrix\(([^,]+),/.exec(transformacion)?.[1];
        expect(a, `transform del chevrón: ${transformacion}`).to.be.a('string');
        expect(parseFloat(a ?? ''), `transform del chevrón: ${transformacion}`).to.be.closeTo(-1, 0.01);
      });
      cy.get(PANTALLA).then(($p) => {
        const dialogo = $p[0]!;
        const region = dialogo.querySelector<HTMLElement>('[role="region"]')!;
        const tarjeta = dialogo.querySelector<HTMLElement>(TARJETA_COTIZACION)!;
        const detalle = tarjeta.querySelector<HTMLElement>('details')!;
        revisarMedidas(dialogo, Array.from(detalle.querySelectorAll<HTMLElement>('summary')), [dialogo, region, tarjeta, detalle]);
        revisarContraste(dialogo, Array.from(detalle.querySelectorAll<HTMLElement>('p, li, summary')));
        // Lo desplegado, a la vista para la captura.
        region.scrollTop = region.scrollHeight;
      });
      cy.screenshot(`tablet-${disposicion}-tarjetas`, { capture: 'viewport', overwrite: true, disableTimersAndAnimations: false, timeout: ESPERA_CAPTURA });
    });

    after(() => {
      cerrarVisorSiAbierto();
      // El historial guardado traería estas tarjetas al bloque siguiente, donde el caso del tema fijo mide el cuerpo.
      cy.window().then((w) => {
        w.sessionStorage.removeItem('robot-chat:v2');
        w.sessionStorage.removeItem('robot-chat:v1');
      });
    });
  });
}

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
      escribirYEnviar('Tengo una panadería');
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
      escribirYEnviar('Hola');
      cy.wait('@chat');
      cy.get(DIALOGO).within(() => {
        cy.contains(TEXTO_RESPALDO, { timeout: 15000 }).should('be.visible');
      });
      enlaceWhatsApp().should('be.visible').and('have.attr', 'href').and('match', WA);
    });

    it('con un 503 se muestra el error recuperable y sigue el enlace a WhatsApp', () => {
      cy.intercept('POST', RUTA, { statusCode: 503, body: 'no disponible' }).as('chat');
      escribirYEnviar('Hola');
      cy.wait('@chat');
      cy.get(`${DIALOGO} [role="alert"]`, { timeout: 15000 }).should('be.visible');
      enlaceWhatsApp().should('be.visible').and('have.attr', 'href').and('match', WA);
    });

    // Al final: el historial ya tiene burbujas de las dos partes y el error recuperable a la vista.
    casosDeTemaFijo('escritorio', () => hayWebGL);
    casosDeTarjetas('escritorio', () => hayWebGL);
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

  casosDeTemaFijo(orientacion, () => hayWebGL);
  casosDeTarjetas(orientacion, () => hayWebGL);
});
}

// El encuadre muestra el marco completo de la tablet: la pantalla ocupa ~70 % del ancho en 375×812 (60-80 %).
casosTelefono(375, 812, 'vertical', [0.6, 0.8]);
// Teléfono girado: el diálogo debe caber en los 375 px de alto.
casosTelefono(812, 375, 'horizontal');

/**
 * Girar el teléfono con el chat abierto: el rig vuelve a presentar la tablet con el clip de la otra orientación y,
 * mientras voltea, el quad proyectado no tiene la forma de la pantalla. Ningún fotograma con el diálogo visible
 * puede mostrarlo deformado (antes el apaisado sí lo mostraba). La forma se mide en el DOM: la relación de
 * aspecto del cuadrilátero que dibuja la matrix3d del contenedor frente a la del diálogo maquetado.
 */
describe('Bot de ventas: girar el teléfono con el chat abierto', { testIsolation: false, viewportWidth: 375, viewportHeight: 812 }, () => {
  let hayWebGL = false;

  before(function () {
    cy.viewport(375, 812);
    cy.visit('/');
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

  /** Fotogramas con el diálogo visible y el quad deformado, grabados desde ahora hasta `parar()`. */
  function grabarDeformados(win: Window) {
    const doc = win.document;
    const resultado = { visibles: 0, deformados: [] as string[], activo: true };
    const bucle = () => {
      if (!resultado.activo) return;
      const d = doc.querySelector<HTMLElement>(DIALOGO);
      const p = d?.parentElement;
      if (d && p && p.style.visibility === 'visible' && !d.classList.contains('invisible') && Number(win.getComputedStyle(d).opacity) > 0.05) {
        const m = (win.getComputedStyle(p).transform.match(/matrix3d\(([^)]+)\)/)?.[1] ?? '').split(',').map(Number);
        const w = p.offsetWidth;
        const h = p.offsetHeight;
        if (m.length === 16 && w > 0 && h > 0) {
          resultado.visibles++;
          const punto = (u: number, v: number) => {
            const k = m[3]! * u + m[7]! * v + m[15]!;
            return { x: (m[0]! * u + m[4]! * v + m[12]!) / k, y: (m[1]! * u + m[5]! * v + m[13]!) / k };
          };
          const [a, b, c, e] = [punto(0, 0), punto(w, 0), punto(w, h), punto(0, h)] as const;
          const largo = (p1: { x: number; y: number }, p2: { x: number; y: number }) => Math.hypot(p2.x - p1.x, p2.y - p1.y);
          const real = (largo(a, b) + largo(e, c)) / 2 / ((largo(a, e) + largo(b, c)) / 2);
          if (Math.abs(Math.log(real / (w / h))) > 0.4) resultado.deformados.push(`aspecto proyectado ${real.toFixed(2)} vs maquetado ${(w / h).toFixed(2)}`);
        }
      }
      win.requestAnimationFrame(bucle);
    };
    win.requestAnimationFrame(bucle);
    return resultado;
  }

  const asentado = (orientacion: 'vertical' | 'horizontal') => {
    cy.get(DIALOGO, { timeout: ESPERA_TABLET })
      .should('have.attr', 'data-orientacion', orientacion)
      .and('not.have.class', 'invisible')
      .and('have.css', 'opacity', '1');
    // Con el chat abierto el rig ya volvió a Conversar: el diálogo es el de la pantalla asentada.
    // Con la misma espera: en una máquina lenta el rig tarda en volver después de que el diálogo ya es opaco.
    cy.get(DIALOGO, { timeout: ESPERA_TABLET }).should(($d) => expect($d[0]!.parentElement!.style.visibility).to.eq('visible'));
  };

  [
    ['horizontal', 812, 375],
    ['vertical', 375, 812],
  ].forEach(([destino, ancho, alto]) => {
    it(`al girar a ${destino} ningún fotograma visible muestra el diálogo deformado y el diálogo cabe`, function () {
      if (!hayWebGL) return this.skip();
      cy.window().then((win) => {
        const g = grabarDeformados(win);
        cy.wrap(g, { log: false }).as('g');
      });
      cy.viewport(ancho as number, alto as number);
      asentado(destino as 'vertical' | 'horizontal');
      cy.wait(1500);
      cy.get('@g').then((g) => {
        const r = g as unknown as { visibles: number; deformados: string[]; activo: boolean };
        r.activo = false;
        expect(r.deformados, `fotogramas deformados de ${r.visibles} visibles: ${r.deformados.slice(0, 3).join(' | ')}`).to.have.length(0);
      });
      cy.get(DIALOGO).should(($d) => {
        const r = $d[0]!.getBoundingClientRect();
        expect(r.left).to.be.at.least(-1);
        expect(r.top).to.be.at.least(-1);
        expect(r.right).to.be.at.most((ancho as number) + 1);
        expect(r.bottom).to.be.at.most((alto as number) + 1);
      });
    });
  });
});
