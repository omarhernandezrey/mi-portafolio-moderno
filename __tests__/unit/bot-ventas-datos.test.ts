/**
 * Datos del bot de ventas (fase 2 de 7 de la especificación de diciembre).
 *
 * El bot va a prometer estas cifras a clientes reales, así que la regla es la
 * misma del resto del sitio: ninguna cifra se escribe a mano fuera de
 * `src/data/precios.ts`. Esta prueba cruza cada precio, regalo, extra y
 * objeción con esa fuente, y vigila que los últimos precios de negociación
 * (que viven en la variable de entorno `BOT_ULTIMOS_PRECIOS`) nunca entren
 * al repositorio, que es público.
 */
import fs from 'node:fs';
import path from 'node:path';

import {
  CASOS_REALES,
  CONDICIONES,
  EXTRAS,
  INCLUSIONES,
  OBJECIONES,
  OFERTAS_POR_NEGOCIO,
  PRIMER_MENSAJE,
  AVISO_DATOS,
  PRODUCTOS_NEGOCIABLES,
  SERVICIOS_COMPLEMENTARIOS,
  esServicioComplementario,
  REGALOS,
  TIPOS_DE_NEGOCIO,
  precioOferta,
} from '@/data/bot-ventas';
import {
  COSTO_DOMINIO_ANUAL_COP,
  EXTRAS_COP,
  PRECIOS_COP,
  formatoCop,
  type ServicioConPrecio,
} from '@/data/precios';
import { serviciosProgramaticos } from '@/data/servicios';
import { projectsData } from '@/lib/projectsData';
import { leerUltimosPrecios, validarUltimosPrecios } from '@/lib/bot/negociacion';

const RAIZ = path.resolve(__dirname, '../..');
const leer = (rel: string) => fs.readFileSync(path.join(RAIZ, rel), 'utf8');
const esServicio = (k: string): k is ServicioConPrecio => k in PRECIOS_COP;

describe('cifras: todo sale de precios.ts', () => {
  it('bot-ventas.ts no tiene ninguna cifra escrita a mano', () => {
    const fuente = leer('src/data/bot-ventas.ts');
    expect(fuente).not.toMatch(/\d+[_.]000/);
  });

  it('cada inclusión apunta a un servicio con precio y muestra su cifra', () => {
    for (const inc of INCLUSIONES) {
      expect(esServicio(inc.producto)).toBe(true);
      expect(inc.precio).toContain(formatoCop(PRECIOS_COP[inc.producto].min));
    }
  });

  it('los extras salen de EXTRAS_COP y la hora de consultoriaHora', () => {
    const porClave = Object.fromEntries(EXTRAS.map((e) => [e.clave, e]));
    expect(porClave.seccionAdicional.precio).toContain(formatoCop(EXTRAS_COP.seccionAdicional));
    expect(porClave.productosAdicionales10.precio).toContain(
      formatoCop(EXTRAS_COP.productosAdicionales10),
    );
    expect(porClave.hora.precio).toContain(formatoCop(PRECIOS_COP.consultoriaHora.min));
  });

  it('cada oferta por negocio cita un servicio real con su cifra de lista', () => {
    for (const grupo of OFERTAS_POR_NEGOCIO) {
      for (const oferta of grupo.ofertas) {
        expect(esServicio(oferta.servicio)).toBe(true);
        expect(esServicio(oferta.ventaSiguiente.servicio)).toBe(true);
        const texto = precioOferta(oferta.servicio, oferta.modo);
        expect(texto).toContain(formatoCop(PRECIOS_COP[oferta.servicio].min));
        if (oferta.extra) expect(EXTRAS_COP[oferta.extra]).toBeGreaterThan(0);
      }
    }
  });

  it('los «desde» dicen «desde» y los fijos no', () => {
    expect(precioOferta('automatizacion', 'desde')).toMatch(/^desde \$/);
    expect(precioOferta('landing', 'fijo')).toBe(formatoCop(PRECIOS_COP.landing.min));
    expect(precioOferta('mantenimiento', 'fijo')).toMatch(/al mes$/);
    expect(precioOferta('consultoriaHora', 'fijo')).toMatch(/la hora$/);
  });

  it('el costo del dominio viene de COSTO_DOMINIO_ANUAL_COP', () => {
    expect(CONDICIONES.dominio.texto).toContain(formatoCop(COSTO_DOMINIO_ANUAL_COP.min));
    expect(CONDICIONES.dominio.texto).toContain(formatoCop(COSTO_DOMINIO_ANUAL_COP.max));
  });
});

describe('la lista 5.1 de la especificación coincide con precios.ts', () => {
  // Cifras de la tabla 5.1 del documento de diciembre: si una cambia en
  // precios.ts sin revisar la especificación (o al revés), esto falla.
  const LISTA_5_1: Readonly<Record<ServicioConPrecio, number>> = {
    landing: 249_000,
    landingPremium: 490_000,
    corporativo: 690_000,
    ecommerce: 990_000,
    ecommerceMedida: 3_900_000,
    webAppMvp: 3_900_000,
    mvpStartup: 4_900_000,
    dashboard: 1_500_000,
    pwa: 1_500_000,
    automatizacion: 490_000,
    integracionApis: 690_000,
    seoTecnico: 290_000,
    performance: 250_000,
    auditoriaTecnica: 450_000,
    consultoriaHora: 60_000,
    mantenimiento: 79_000,
    mantenimientoTienda: 290_000,
    retainer: 450_000,
  };

  it.each(Object.entries(LISTA_5_1))('%s', (servicio, cifra) => {
    expect(PRECIOS_COP[servicio as ServicioConPrecio].min).toBe(cifra);
  });

  it('extras y dominio', () => {
    expect(EXTRAS_COP).toEqual({ seccionAdicional: 40_000, productosAdicionales10: 40_000 });
    expect(COSTO_DOMINIO_ANUAL_COP).toEqual({ min: 40_000, max: 150_000 });
  });
});

describe('últimos precios fuera del repositorio', () => {
  const PISOS = /\b(199|420|590|890)[._]?000\b/;

  it('ni los datos ni el código del bot contienen los últimos precios', () => {
    const archivos = [
      'src/data/bot-ventas.ts',
      ...fs
        .readdirSync(path.join(RAIZ, 'src/lib/bot'))
        .map((f) => `src/lib/bot/${f}`),
      '.env.example',
    ];
    for (const rel of archivos) expect(leer(rel)).not.toMatch(PISOS);
  });

  it('.env.example documenta la variable sin valor', () => {
    expect(leer('.env.example')).toMatch(/^BOT_ULTIMOS_PRECIOS=$/m);
  });
});

describe('plazos', () => {
  const porId = Object.fromEntries(serviciosProgramaticos.map((s) => [s.id, s]));
  const plazo = (p: ServicioConPrecio) => INCLUSIONES.find((i) => i.producto === p)?.plazo;

  it('coinciden con las páginas de servicios en español', () => {
    expect(plazo('landing')).toMatch(/3 días hábiles/);
    expect(porId['landing-page'].deliveryTime).toMatch(/3 a 5 días hábiles/);
    expect(plazo('landingPremium')).toMatch(/5 días hábiles/);
    expect(plazo('corporativo')).toMatch(/8 días hábiles/);
    expect(porId['desarrollo-web'].deliveryTime).toMatch(/8 días hábiles/);
    expect(plazo('ecommerce')).toMatch(/12 días hábiles/);
    expect(porId['e-commerce'].deliveryTime).toMatch(/12 días hábiles/);
  });

  it('cuentan desde que llegan las fotos y los textos', () => {
    for (const p of ['landing', 'landingPremium', 'corporativo', 'ecommerce'] as const) {
      expect(plazo(p)).toMatch(/fotos y (los )?textos/);
    }
  });
});

describe('regalos (escalera de la 9.6, sin el último precio)', () => {
  it('solo los cuatro productos de pago único tienen regalo', () => {
    expect([...PRODUCTOS_NEGOCIABLES].sort()).toEqual(
      ['corporativo', 'ecommerce', 'landing', 'landingPremium'].sort(),
    );
    expect(Object.keys(REGALOS).sort()).toEqual([...PRODUCTOS_NEGOCIABLES].sort());
  });

  it('página, premium y sitio: primer mes de mantenimiento o una sección extra', () => {
    for (const p of ['landing', 'landingPremium', 'corporativo'] as const) {
      const valores = REGALOS[p].map((r) => r.valor).sort((a, b) => a - b);
      expect(valores).toEqual(
        [EXTRAS_COP.seccionAdicional, PRECIOS_COP.mantenimiento.min].sort((a, b) => a - b),
      );
      for (const r of REGALOS[p]) expect(r.descripcion).toContain(formatoCop(r.valor));
    }
  });

  it('tienda: 10 productos adicionales, nunca el mantenimiento de tienda', () => {
    expect(REGALOS.ecommerce).toHaveLength(1);
    expect(REGALOS.ecommerce[0].valor).toBe(EXTRAS_COP.productosAdicionales10);
    expect(REGALOS.ecommerce[0].descripcion).not.toMatch(/mantenimiento/i);
  });
});

describe('condiciones confirmadas por Omar (9.3)', () => {
  it('pago, vigencia, respuesta, muestra y ajustes', () => {
    expect(CONDICIONES.pago.anticipoPorcentaje + CONDICIONES.pago.saldoPorcentaje).toBe(100);
    expect(CONDICIONES.pago.anticipoPorcentaje).toBe(50);
    expect(CONDICIONES.vigenciaCotizacionDias).toBe(15);
    expect(CONDICIONES.respuestaOmarDiasHabiles).toBe(1);
    expect(CONDICIONES.muestra).toEqual({ gratis: true, horasMaximas: 1 });
    expect(CONDICIONES.rondasDeAjustes).toBe(2);
  });

  it('solo español, se presenta como asistente con IA y no promete hosting aún', () => {
    expect(CONDICIONES.idioma).toBe('es');
    expect(CONDICIONES.presentacion).toBe('Asistente de Omar');
    expect(CONDICIONES.hosting.prometer).toBe(false);
    expect(CONDICIONES.temasParaOmar).toEqual(['factura', 'IVA', 'contrato']);
    expect(PRIMER_MENSAJE).toMatch(/inteligencia artificial/);
    expect(PRIMER_MENSAJE).toMatch(/Omar lee cada conversación/);
    expect(AVISO_DATOS).toMatch(/se guarda/);
  });

  it('el dominio va aparte y a nombre del cliente', () => {
    expect(CONDICIONES.dominio.texto).toMatch(/a su nombre/);
    expect(CONDICIONES.dominio.texto).toMatch(/sin costo/);
  });
});

describe('ofertas por tipo de negocio (5.3, sin la lista de 1.000)', () => {
  it('cubren los 16 tipos y la fila «cualquier negocio»', () => {
    expect(TIPOS_DE_NEGOCIO).toHaveLength(16);
    const cubiertos = new Set(OFERTAS_POR_NEGOCIO.flatMap((g) => g.tipos));
    for (const t of TIPOS_DE_NEGOCIO) expect(cubiertos.has(t)).toBe(true);
    expect(OFERTAS_POR_NEGOCIO.some((g) => g.tipos.includes('Cualquier negocio'))).toBe(true);
  });

  it('no publican conteos de negocios', () => {
    const fuente = leer('src/data/bot-ventas.ts');
    expect(fuente).not.toMatch(/\(\d+\)/);
    expect(fuente).not.toMatch(/\d+\s+reseñas|1\.000 negocios/i);
  });

  it('cada grupo tiene una venta siguiente y al menos la página de entrada', () => {
    for (const g of OFERTAS_POR_NEGOCIO) {
      expect(g.ofertas.length).toBeGreaterThan(0);
      expect(esServicio(g.ventaSiguiente.servicio)).toBe(true);
    }
  });
});

describe('objeciones (sección 6)', () => {
  it('están las seis', () => {
    expect(OBJECIONES).toHaveLength(6);
  });

  it('sus cifras salen de precios.ts', () => {
    const textos = OBJECIONES.map((o) => o.respuesta).join(' ');
    expect(textos).toContain(formatoCop(PRECIOS_COP.landing.min));
    expect(textos).toContain(formatoCop(PRECIOS_COP.ecommerce.min));
    expect(textos).toContain(formatoCop(PRECIOS_COP.mantenimiento.min));
    expect(textos).toContain(formatoCop(COSTO_DOMINIO_ANUAL_COP.min));
  });

  it('no presionan ni hablan como si el bot fuera Omar', () => {
    for (const o of OBJECIONES) {
      expect(o.respuesta).not.toMatch(/solo por hoy|últimos cupos|cupos limitados/i);
      expect(o.respuesta).not.toMatch(/\b(yo|le muestro|lo acompaño|se lo conecto)\b/i);
    }
  });
});

describe('casos reales', () => {
  it('son exactamente Tienda Lizz y Roxana Enfermera, con su demo publicada', () => {
    expect(CASOS_REALES.map((c) => c.nombre)).toEqual(['Tienda Lizz', 'Roxana Enfermera']);
    const demos = new Set(projectsData.map((p) => p.demo));
    for (const c of CASOS_REALES) {
      expect(c.url).toMatch(/^https:\/\//);
      expect(demos.has(c.url)).toBe(true);
    }
  });
});

describe('leerUltimosPrecios (BOT_ULTIMOS_PRECIOS, solo servidor)', () => {
  // Valores de prueba: cualquier cifra por debajo del precio de lista sirve.
  const validos = {
    landing: PRECIOS_COP.landing.min - 1_000,
    landingPremium: PRECIOS_COP.landingPremium.min - 1_000,
    corporativo: PRECIOS_COP.corporativo.min - 1_000,
    ecommerce: PRECIOS_COP.ecommerce.min - 1_000,
  };

  beforeEach(() => jest.spyOn(console, 'warn').mockImplementation(() => {}));
  afterEach(() => jest.restoreAllMocks());

  it('acepta un JSON válido', () => {
    expect(leerUltimosPrecios(JSON.stringify(validos))).toEqual(validos);
  });

  it('sin la variable devuelve null y el bot pasa la rebaja a Omar', () => {
    // Crudo explícito: con `undefined` se leería `serverEnv` y dependería de `.env.local`.
    expect(leerUltimosPrecios('')).toBeNull();
    expect(leerUltimosPrecios('  ')).toBeNull();
    expect(console.warn).not.toHaveBeenCalled();
  });

  it('rechaza un último precio igual o mayor al de lista', () => {
    const r = validarUltimosPrecios({ ...validos, landing: PRECIOS_COP.landing.min });
    expect(r.ok).toBe(false);
  });

  it('rechaza ceros, negativos y cifras absurdamente bajas', () => {
    expect(validarUltimosPrecios({ ...validos, ecommerce: 0 }).ok).toBe(false);
    expect(validarUltimosPrecios({ ...validos, ecommerce: -5 }).ok).toBe(false);
    expect(validarUltimosPrecios({ ...validos, corporativo: 69_000 }).ok).toBe(false);
  });

  it('rechaza claves que falten o sobren', () => {
    const { ecommerce: _omitida, ...incompleto } = validos;
    expect(validarUltimosPrecios(incompleto).ok).toBe(false);
    expect(validarUltimosPrecios({ ...validos, retainer: 1 }).ok).toBe(false);
  });

  it('con JSON roto devuelve null y avisa sin mostrar el valor', () => {
    expect(leerUltimosPrecios('{landing: 1')).toBeNull();
    expect(console.warn).toHaveBeenCalledTimes(1);
    const mensaje = String((console.warn as jest.Mock).mock.calls[0][0]);
    expect(mensaje).not.toContain('landing: 1');
  });

  it('sin argumento lee la variable por serverEnv, no de process.env directo', () => {
    const antes = process.env.BOT_ULTIMOS_PRECIOS;
    try {
      process.env.BOT_ULTIMOS_PRECIOS = JSON.stringify(validos);
      expect(leerUltimosPrecios()).toEqual(validos);
      delete process.env.BOT_ULTIMOS_PRECIOS;
      expect(leerUltimosPrecios()).toBeNull();
    } finally {
      if (antes === undefined) delete process.env.BOT_ULTIMOS_PRECIOS;
      else process.env.BOT_ULTIMOS_PRECIOS = antes;
    }
  });

  it('el módulo no lee process.env directamente (regla de la auditoría de CI)', () => {
    const fuente = fs.readFileSync(path.join(process.cwd(), 'src/lib/bot/negociacion.ts'), 'utf8');
    expect(fuente).not.toMatch(/process\.env/);
  });
});

describe('servicios complementarios', () => {
  it('ninguno es producto negociable', () => {
    for (const s of SERVICIOS_COMPLEMENTARIOS) {
      expect((PRODUCTOS_NEGOCIABLES as readonly string[]).includes(s)).toBe(false);
    }
  });

  it('esServicioComplementario distingue complementarios de principales', () => {
    expect(esServicioComplementario('performance')).toBe(true);
    expect(esServicioComplementario('ecommerce')).toBe(false);
    expect(esServicioComplementario('nada')).toBe(false);
  });
});
