/**
 * Instrucciones base del bot (9.13): plantilla con datos de `src/data`,
 * sin últimos precios y coherente con la revisión de cifras.
 */
import {
  CASOS_REALES,
  INCLUSIONES,
  NOMBRE_SERVICIO,
  OBJECIONES,
  OFERTAS_POR_NEGOCIO,
  SERVICIOS_COMPLEMENTARIOS,
  TIPOS_DE_NEGOCIO,
} from '@/data/bot-ventas';
import { VITRINA } from '@/data/bot-vitrina';
import { revisarCifras } from '@/lib/bot/cifras';
import { ETIQUETAS_ESTADO } from '@/lib/bot/mensajeEstado';
import { construirInstrucciones, construirSystem } from '@/lib/bot/instrucciones';

import { ULTIMOS_SINTETICOS } from '../helpers/bot';

const texto = construirInstrucciones();

describe('instrucciones del bot', () => {
  it('los casos de tope de dinero o fecha y de pregunta repetida van antes de «lo va a pensar»', () => {
    const tope = texto.indexOf('tope de dinero o una fecha');
    const repite = texto.indexOf('no repitas esa');
    const pensar = texto.indexOf('Dice que lo va a pensar');
    expect(tope).toBeGreaterThan(-1);
    expect(repite).toBeGreaterThan(tope);
    expect(pensar).toBeGreaterThan(repite);
  });

  it('con tope de dinero o fecha cotiza primero el que sí cabe: el servidor fija la primera cotización del turno', () => {
    expect(texto.replace(/\s+/g, ' ')).toContain(
      'Llama a `cotizar` para los dos, primero para el que sí le cabe y después para el que pidió, y responde',
    );
  });

  it('no deja bloques {{...}} sin llenar', () => {
    expect(texto).not.toMatch(/\{\{|\}\}/);
  });

  it('trae las secciones de la plantilla', () => {
    for (const t of ['OBJETIVO', 'CÓMO HABLAS', 'CÓMO VENDES', 'PRECIOS', 'NEGOCIACIÓN', 'DATOS DEL CLIENTE', 'LO QUE NUNCA HACES', 'CUÁNDO USAS `escalar_a_omar`', 'LO QUE SABES']) {
      expect(texto).toContain(t);
    }
  });

  it('nombra los casos reales, y solo esos', () => {
    expect(CASOS_REALES.length).toBeGreaterThan(0);
    for (const c of CASOS_REALES) expect(texto).toContain(c.nombre);
  });

  it('lleva productos, plazos, ofertas por negocio y objeciones desde src/data', () => {
    for (const i of INCLUSIONES) {
      expect(texto).toContain(i.nombre);
      expect(texto).toContain(i.plazo);
    }
    for (const t of TIPOS_DE_NEGOCIO) expect(texto).toContain(t);
    expect(OFERTAS_POR_NEGOCIO.length).toBeGreaterThan(0);
    for (const o of OBJECIONES) expect(texto).toContain(o.pregunta);
  });

  it('cierra con las reglas añadidas: no repetir cifras ajenas, sin porcentajes, pedir_datos', () => {
    expect(texto).toContain('pedir_datos');
    expect(texto.toLowerCase()).toContain('no repita ninguna cifra que escriba el visitante');
    expect(texto.toLowerCase()).toContain('porcentaje');
  });

  it('NO lleva los últimos precios ni la palabra «mínimo»', () => {
    for (const v of Object.values(ULTIMOS_SINTETICOS)) expect(texto).not.toContain(String(v));
    expect(texto.toLowerCase()).not.toContain('mínimo');
    expect(texto.toLowerCase()).not.toContain('minimo');
  });

  it('supera los 512 tokens (más de 2048 caracteres) para que la caché aplique', () => {
    expect(texto.length).toBeGreaterThan(2048);
  });

  it('autoconsistencia: pasa la revisión de cifras en español', () => {
    expect(revisarCifras(texto, { idioma: 'es' })).toEqual({ ok: true, violaciones: [] });
  });

  it('exige que lo que un producto incluye o limita venga del resultado de cotizar', () => {
    const plano = texto.replace(/\s+/g, ' ');
    expect(plano).toMatch(/incluye o limita/);
    expect(plano).toMatch(/solo lo afirmas si viene en el resultado de `cotizar`/);
    expect(plano).toMatch(/Nunca inventes cantidades ni topes/);
  });

  it('en la primera objeción prohíbe insinuar regalo, detalle adicional o rebaja', () => {
    const plano = texto.replace(/\s+/g, ' ');
    expect(plano).toMatch(/primera objeción no insinúes ningún regalo, detalle adicional ni rebaja/);
    expect(plano).toMatch(/concesiones solo salen de `aplicar_concesion`/);
  });

  it('pide pasar el negocio a cotizar y omitirlo si no lo dijo', () => {
    const plano = texto.replace(/\s+/g, ' ');
    expect(plano).toMatch(/a qué se dedica su negocio, pásalo en `negocio` al llamar a `cotizar`/);
  });

  it('es determinista (misma cadena en cada llamada, requisito de la caché)', () => {
    expect(construirInstrucciones()).toBe(texto);
  });
});

describe('venta consultiva', () => {
  const plano = texto.replace(/\s+/g, ' ');

  it('el ejemplo de servicio adicional solo nombra servicios que acompañan a una página o tienda', () => {
    expect(plano).toMatch(/servicio adicional \(mantenimiento, velocidad, posicionamiento en Google\)/);
    expect(plano).not.toMatch(/servicio adicional \([^)]*recordatorios/);
  });

  it('no vuelve a preguntar lo que el visitante ya dijo ni a ofrecer lo que ya aceptó', () => {
    expect(plano).toMatch(/Lo que el visitante ya dijo no se vuelve a preguntar/);
    expect(plano).toMatch(/lo que ya aceptó no se vuelve a ofrecer/);
  });

  it('una sola recomendación: cotiza solo esa y no presenta un menú', () => {
    expect(plano).toMatch(/llama a `cotizar` solo para esa/);
    expect(plano).toMatch(/No presentes alternativas ni un menú de opciones/);
    expect(plano).toMatch(/Comparas dos productos únicamente si el visitante lo pide/);
  });

  it('el precio va en formato breve y conserva que el dominio va aparte', () => {
    expect(plano).toMatch(/Precio breve, en un solo mensaje/);
    expect(plano).toMatch(/la línea «Incluye, dicho en una frase» que devuelve .cotizar./);
    expect(plano).toMatch(/el dominio va aparte/);
    expect(plano).toMatch(/No digas cuánto vale el dominio .* salvo que lo pregunte/);
  });

  it('si nombró el producto o preguntó cuánto vale, cotiza sin preguntar antes', () => {
    expect(plano).toMatch(/nombró el producto .* o preguntó cuánto vale, no preguntes nada: cotiza en ese mismo turno/);
  });

  it('los servicios que acompañan a una página o tienda no son la primera recomendación de quien no tiene una', () => {
    expect(plano).toMatch(/Quien todavía no tiene página ni tienda necesita primero una de las dos/);
    const lista = SERVICIOS_COMPLEMENTARIOS.map((c) => NOMBRE_SERVICIO[c]).join(', ');
    expect(plano).toContain(lista);
  });

  it('si no dijo que ya tiene página o tienda, lo da por hecho sin preguntarlo', () => {
    expect(plano).toMatch(/Si no ha dicho que ya tiene una, da por hecho que no la tiene y no se lo preguntes/);
  });

  it('el mensaje del precio tiene una forma fija y corta, también en inglés', () => {
    expect(plano).toMatch(/¿Quiere ver cómo queda, sin costo, antes de pagar\?/);
    expect(plano).toMatch(/Want to see how it looks, at no cost, before you pay\?/);
    expect(plano).toMatch(/Ese mensaje no lleva nada más/);
  });

  it('si pide comparar dos productos, cotiza los dos y termina con la pregunta que decide', () => {
    expect(plano).toMatch(/cotiza los dos, primero el que le recomiendas/);
    expect(plano).toMatch(/termina con la pregunta que define cuál le sirve/);
  });

  it('la comparación es corta: para qué sirve cada producto y su cifra, sin plazos ni inclusiones', () => {
    expect(plano).toMatch(/En esa comparación no van plazos ni inclusiones: solo para qué sirve cada uno y su cifra/);
  });

  it('quien pregunta precios o la diferencia recibe las cifras antes que una pregunta', () => {
    expect(plano).toMatch(/Pide la diferencia o el precio de dos productos: no preguntes antes; cotiza los dos/);
    expect(plano).toMatch(/y no preguntó precios: pregunta eso primero/);
    // La comparación va antes que el caso de «vender por internet»: es la que manda si aplican las dos.
    expect(plano.indexOf('Pide la diferencia o el precio')).toBeLessThan(plano.indexOf('Quiere vender por internet'));
  });

  it('nombra el negocio con las palabras del visitante sin repetir sus frases', () => {
    expect(plano).toMatch(/No repitas sus frases/);
  });

  it('un «sí» es permiso: pide los datos en el mismo turno, sin volver a preguntar', () => {
    expect(plano).toMatch(/Un «sí» es permiso/);
    expect(plano).toMatch(/en ese mismo turno llama a `pedir_datos`/);
    expect(plano).toMatch(/No vuelvas a preguntar si quiere/);
  });

  it('tras guardar el contacto cierra sin preguntas y deja de vender', () => {
    expect(plano).toMatch(/Cuando `guardar_contacto` confirme, despídete .* sin ninguna pregunta/);
    expect(plano).toMatch(/ya no vendes ni pides datos/);
  });

  it('si piden ver trabajos, llama a mostrar_proyectos con uno solo, sin escribir enlaces', () => {
    expect(plano).toMatch(/llama a `mostrar_proyectos` con el más parecido a su negocio \(uno solo\)/);
    expect(plano).toMatch(/No escribas enlaces: la tarjeta lleva el botón/);
    expect(plano).toContain(`«${ETIQUETAS_ESTADO.proyectosMostrados}»`);
    expect(plano).not.toMatch(/Nunca dos enlaces/);
  });

  it('el prompt ya no lleva ninguna URL', () => {
    expect(texto).not.toMatch(/https?:\/\//);
  });

  it('solo puede nombrar los trabajos de la vitrina; los casos reales son los marcados', () => {
    for (const v of VITRINA) expect(texto).toContain(v.nombre);
    const reales = VITRINA.filter((v) => v.casoReal).map((v) => v.nombre);
    expect(plano).toContain(`Los casos reales (clientes) son solo ${reales.join(', ')}`);
    expect(plano).toMatch(/los demás son proyectos propios de Omar y no los presentes como clientes/);
  });

  it('si eligen un producto distinto del cotizado, vuelve a cotizar antes de pedir datos', () => {
    expect(plano).toMatch(/llama otra vez a `cotizar` con el que eligió antes de pedir datos/);
  });

  it('las reglas de venta mandan sobre las respuestas a objeciones', () => {
    expect(plano).toMatch(/Las «RESPUESTAS A OBJECIONES» son la base de lo que dices, pero estas reglas mandan sobre ellas/);
  });

  it('nombra las etiquetas del estado tal como las escribe el servidor', () => {
    for (const etiqueta of [
      ETIQUETAS_ESTADO.cotizado,
      ETIQUETAS_ESTADO.datosPedidos,
      ETIQUETAS_ESTADO.contactoGuardado,
      ETIQUETAS_ESTADO.siguientePaso,
    ]) {
      expect(texto).toContain(`«${etiqueta}`);
    }
    // La forma «etiqueta: sí» es exactamente la línea que escribe el servidor.
    expect(texto).toContain(`«${ETIQUETAS_ESTADO.datosPedidos}: sí»`);
    expect(texto).toContain(`«${ETIQUETAS_ESTADO.contactoGuardado}: sí»`);
  });
});

describe('datos del cliente', () => {
  const plano = texto.replace(/\s+/g, ' ');

  it('la primera vez que pide cualquier dato llama a pedir_datos y pide los tres juntos', () => {
    expect(plano).toMatch(/La primera vez que pidas cualquier dato, llama a `pedir_datos` en ese mismo turno/);
    expect(plano).toMatch(/nombre, celular y correo en un solo mensaje/);
  });

  it('con los datos ya pedidos no repite la petición completa', () => {
    expect(plano).toMatch(/no vuelvas a pedir los tres ni llames otra vez a `pedir_datos`/);
  });

  it('si el visitante da sus datos antes del aviso, pide confirmar y luego guarda sin volver a pedirlos', () => {
    expect(plano).toMatch(/da sus datos antes de que se los pidas/);
    expect(plano).toMatch(/guarda los datos que ya dio sin pedirlos otra vez/);
  });

  it('basta el nombre y una forma de contacto: guarda sin pedir el dato que falte', () => {
    expect(plano).toMatch(/Basta el nombre y una forma de contacto/);
    expect(plano).toMatch(/en ese mismo turno con lo que dieron/);
    expect(plano).toMatch(/no pidas el dato que falte/);
  });
});

describe('construirSystem', () => {
  it('un solo bloque de texto con cache_control ephemeral', () => {
    const s = construirSystem();
    expect(s).toHaveLength(1);
    expect(s[0]).toEqual({ type: 'text', text: texto, cache_control: { type: 'ephemeral' } });
  });

  describe('redacción del precio y pasarela de pagos', () => {
    const plano = texto.replace(/\s+/g, ' ');

    it('manda usar tal cual la frase de inclusiones que devuelve cotizar, sin mayúsculas a media frase', () => {
      expect(plano).toContain('Incluye, dicho en una frase');
      expect(plano).toMatch(/tal cual.*no la pase a viñetas ni cambie las mayúsculas/);
      expect(plano).not.toContain('dos cosas de «Incluye» copiadas tal cual');
    });

    it('la lista de productos del prompt no trae viñetas con mayúscula inicial para copiar', () => {
      expect(texto).not.toContain('Botón de WhatsApp');
      expect(texto).toContain('botón de WhatsApp');
    });

    it('Wompi solo se nombra al cobrar en pesos; en inglés o dólares, una pasarela genérica', () => {
      expect(plano).toMatch(/Wompi solo.*pesos/);
      expect(plano).toContain('online payment gateway');
    });
  });
});
