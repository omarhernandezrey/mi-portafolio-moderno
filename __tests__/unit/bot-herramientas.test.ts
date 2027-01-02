/**
 * Herramientas del bot de ventas: lo que decide el SERVIDOR (9.6, 9.7, 9.9, 9.12).
 * Valores de último precio sintéticos; ver `__tests__/helpers/bot.ts`.
 */
import { AVISO_AUTORIZACION, REGALOS } from '@/data/bot-ventas';
import { IDS_VITRINA, VITRINA } from '@/data/bot-vitrina';
import { PRECIOS_COP, PRECIOS_USD, formatoCop, formatoUsd, type ServicioConPrecio } from '@/data/precios';
import { revisarCifras } from '@/lib/bot/cifras';
import {
  HERRAMIENTAS,
  NOMBRES_HERRAMIENTAS,
  anotarTarjeta,
  crearEstadoTurno,
  datosDeCotizacion,
  debeFijarCotizacion,
  ejecutarHerramienta,
  normalizarCelular,
  normalizarNombre,
  resultadoCotizar,
  tarjetaDeCotizacion,
} from '@/lib/bot/herramientas';
import { SI_YA_ESCRIBIO_DATOS } from '@/lib/bot/mensajeEstado';
import { projectsData } from '@/lib/projectsData';
import { fraseDeInclusiones } from '@/lib/bot/fraseInclusiones';
import { MAX_TARJETAS_POR_MENSAJE, tarjetaCotizacionSchema, tarjetaProyectoSchema } from '@/lib/bot/tarjetas';

import { ULTIMOS_SINTETICOS, crearContexto, nuevoTurno, type ContextoDePrueba } from '../helpers/bot';

/** Conversación que ya cotizó `producto`: la concesión exige haber cotizado antes. */
async function ctxCotizado(
  opciones: Parameters<typeof crearContexto>[0] = {},
  producto: ServicioConPrecio = 'landing',
): Promise<ContextoDePrueba> {
  const ctx = await crearContexto(opciones);
  await ejecutarHerramienta('cotizar', { servicio: producto, moneda: opciones.idioma === 'en' ? 'USD' : 'COP' }, ctx);
  return ctx;
}

const SERVICIOS = Object.keys(PRECIOS_COP) as ServicioConPrecio[];

describe('definiciones de herramientas', () => {
  it('son las seis, estrictas y con streaming anticipado', () => {
    expect(HERRAMIENTAS.map((h) => h.name)).toEqual([...NOMBRES_HERRAMIENTAS]);
    for (const h of HERRAMIENTAS) {
      expect(h.strict).toBe(true);
      expect(h.eager_input_streaming).toBe(true);
      expect(h.input_schema.additionalProperties).toBe(false);
      expect(h.input_schema.type).toBe('object');
    }
  });

  it('no mencionan los últimos precios ni cifras sueltas', () => {
    const json = JSON.stringify(HERRAMIENTAS);
    for (const valor of Object.values(ULTIMOS_SINTETICOS)) expect(json).not.toContain(String(valor));
  });
});

describe('cotizar', () => {
  it('una página en pesos: precio de lista, pago único, dominio aparte y muestra', async () => {
    const ctx = await crearContexto();
    const r = await ejecutarHerramienta('cotizar', { servicio: 'landing', moneda: 'COP' }, ctx);
    expect(r.esError).toBe(false);
    expect(r.contenido).toContain(formatoCop(PRECIOS_COP.landing.min));
    expect(r.contenido).toContain('pago único');
    expect(r.contenido).toContain('no está incluido');
    expect(r.contenido).toContain('sin costo');
    expect(ctx.conv.quotedService).toBe('landing');
    expect(ctx.conv.quotedPriceCop).toBe(PRECIOS_COP.landing.min);
    expect(ctx.conv.temperature).toBe('warm');
    expect(ctx.repo.conversaciones[0].temperature).toBe('warm');
  });

  it('un servicio «desde» dice desde, da el rango y manda a Omar la cifra exacta', async () => {
    const ctx = await crearContexto();
    const r = await ejecutarHerramienta('cotizar', { servicio: 'seoTecnico', moneda: 'COP' }, ctx);
    expect(r.contenido).toContain(`desde ${formatoCop(PRECIOS_COP.seoTecnico.min)}`);
    expect(r.contenido).toContain(formatoCop(PRECIOS_COP.seoTecnico.max));
    expect(r.contenido).toContain('la confirma Omar');
  });

  it('la mensualidad dice «al mes» y es pago mensual', async () => {
    const r = resultadoCotizar('mantenimiento', 'COP');
    expect(r.contenido).toContain('al mes');
    expect(r.contenido).toContain('pago mensual');
  });

  it('en dólares devuelve PRECIOS_USD', async () => {
    const ctx = await crearContexto({ idioma: 'en' });
    const r = await ejecutarHerramienta('cotizar', { servicio: 'ecommerce', moneda: 'USD' }, ctx);
    expect(r.contenido).toContain(formatoUsd(PRECIOS_USD.ecommerce.min));
    expect(r.contenido).not.toContain('$990.000');
  });

  it('no baja la temperatura de una conversación caliente', async () => {
    const ctx = await crearContexto();
    await ctx.repo.actualizar(ctx.conv.id, { temperature: 'hot' });
    ctx.conv.temperature = 'hot';
    await ejecutarHerramienta('cotizar', { servicio: 'landing', moneda: 'COP' }, ctx);
    expect(ctx.repo.conversaciones[0].temperature).toBe('hot');
  });

  it.each([
    ['servicio inexistente', { servicio: 'wordpress', moneda: 'COP' }],
    ['moneda inválida', { servicio: 'landing', moneda: 'EUR' }],
    ['campo extra', { servicio: 'landing', moneda: 'COP', descuento: 50 }],
    ['sin moneda', { servicio: 'landing' }],
  ])('entrada no válida (%s) devuelve error y no guarda nada', async (_n, input) => {
    const ctx = await crearContexto();
    const r = await ejecutarHerramienta('cotizar', input, ctx);
    expect(r.esError).toBe(true);
    expect(ctx.conv.quotedService).toBeNull();
  });
});

describe('cotizar: negocio del visitante (business_type)', () => {
  const cotizarCon = async (ctx: ContextoDePrueba, negocio?: unknown) =>
    ejecutarHerramienta('cotizar', { servicio: 'landing', moneda: 'COP', ...(negocio === undefined ? {} : { negocio }) }, ctx);

  it('guarda el negocio sanitizado: sin control, espacios colapsados y recortado', async () => {
    const ctx = await crearContexto();
    const r = await cotizarCon(ctx, '  Panadería\u0000 \t del   barrio\n ');
    expect(r.esError).toBe(false);
    expect(ctx.conv.businessType).toBe('Panadería del barrio');
    expect(ctx.repo.conversaciones[0].businessType).toBe('Panadería del barrio');
  });

  it('no sobrescribe un negocio que ya estaba guardado', async () => {
    const ctx = await crearContexto();
    await cotizarCon(ctx, 'panadería');
    await cotizarCon(ctx, 'ferretería');
    expect(ctx.repo.conversaciones[0].businessType).toBe('panadería');
    expect(ctx.conv.businessType).toBe('panadería');
  });

  it.each([['vacío', ''], ['solo espacios', '   '], ['solo caracteres de control', '\u0000\u0007\n\t']])(
    'ignora un negocio %s sin fallar',
    async (_n, valor) => {
      const ctx = await crearContexto();
      const r = await cotizarCon(ctx, valor);
      expect(r.esError).toBe(false);
      expect(ctx.repo.conversaciones[0].businessType).toBeNull();
    },
  );

  it('recorta a 100 caracteres (límite de la base)', async () => {
    const ctx = await crearContexto();
    await cotizarCon(ctx, 'a'.repeat(300));
    expect(ctx.repo.conversaciones[0].businessType).toBe('a'.repeat(100));
  });

  it('sin negocio sigue funcionando y no guarda nada', async () => {
    const ctx = await crearContexto();
    const r = await cotizarCon(ctx);
    expect(r.esError).toBe(false);
    expect(ctx.conv.quotedService).toBe('landing');
    expect(ctx.repo.conversaciones[0].businessType).toBeNull();
  });

  it('un negocio larguísimo o que no es texto no rechaza la cotización', async () => {
    const ctx = await crearContexto();
    const largo = await cotizarCon(ctx, 'x'.repeat(600));
    expect(largo.esError).toBe(false);
    expect(ctx.repo.conversaciones[0].businessType).toBe('x'.repeat(100));
    const raro = await crearContexto();
    const r = await cotizarCon(raro, 42);
    expect(r.esError).toBe(false);
    expect(raro.conv.quotedService).toBe('landing');
    expect(raro.repo.conversaciones[0].businessType).toBeNull();
  });

  it('quita también los invisibles de formato (ancho cero, bidi)', async () => {
    const ctx = await crearContexto();
    await cotizarCon(ctx, 'pa\u200Bna\u202Edería\uFEFF');
    expect(ctx.repo.conversaciones[0].businessType).toBe('panadería');
    const solo = await crearContexto();
    await cotizarCon(solo, '\u200B\u202E\u2066');
    expect(solo.repo.conversaciones[0].businessType).toBeNull();
  });

  it('recorta por puntos de código: no parte un emoji', async () => {
    const ctx = await crearContexto();
    await cotizarCon(ctx, 'a'.repeat(99) + '🥖🥖');
    const guardado = ctx.repo.conversaciones[0].businessType!;
    expect(Array.from(guardado)).toHaveLength(100);
    expect(guardado.endsWith('🥖')).toBe(true);
    expect(guardado).not.toMatch(/[\uD800-\uDBFF]$/);
  });

  it('si guardar el negocio falla, cotizar sigue y devuelve el precio', async () => {
    const ctx = await crearContexto();
    ctx.repo.guardarNegocio = async () => {
      throw new Error('bot-db caído');
    };
    const r = await cotizarCon(ctx, 'panadería');
    expect(r.esError).toBe(false);
    expect(r.contenido).toContain(formatoCop(PRECIOS_COP.landing.min));
    expect(ctx.conv.quotedService).toBe('landing');
  });

  it('el esquema JSON lo declara opcional y no obligatorio', () => {
    const cotizar = HERRAMIENTAS.find((h) => h.name === 'cotizar')!;
    expect(Object.keys(cotizar.input_schema.properties)).toContain('negocio');
    expect(cotizar.input_schema.required).not.toContain('negocio');
  });
});

describe('autoconsistencia: lo que devuelven las herramientas pasa la revisión de cifras', () => {
  it.each(SERVICIOS.flatMap((s) => [[s, 'COP'] as const, [s, 'USD'] as const]))('cotizar %s en %s', (s, moneda) => {
    const r = resultadoCotizar(s, moneda);
    const idioma = moneda === 'USD' ? 'en' : 'es';
    expect(revisarCifras(r.contenido, { idioma, extras: r.cifras })).toEqual({ ok: true, violaciones: [] });
  });

  it('aplicar_concesion: regalo y último precio, en cada producto negociable', async () => {
    for (const producto of ['landing', 'landingPremium', 'corporativo', 'ecommerce'] as const) {
      const ctx = await ctxCotizado({ sessionId: `00000000-0000-4000-8000-00000000000${producto.length}` }, producto);
      const regalo = await ejecutarHerramienta('aplicar_concesion', { tipo: 'regalo', producto }, ctx);
      expect(revisarCifras(regalo.contenido, { idioma: 'es', extras: regalo.cifras }).ok).toBe(true);
      nuevoTurno(ctx);
      const ultimo = await ejecutarHerramienta('aplicar_concesion', { tipo: 'ultimo_precio', producto }, ctx);
      expect(ultimo.contenido).toContain(formatoCop(ULTIMOS_SINTETICOS[producto]));
      expect(revisarCifras(ultimo.contenido, { idioma: 'es', extras: ultimo.cifras })).toEqual({ ok: true, violaciones: [] });
      // Y repetirlo después tampoco trae cifras ajenas.
      nuevoTurno(ctx);
      const otra = await ejecutarHerramienta('aplicar_concesion', { tipo: 'ultimo_precio', producto }, ctx);
      expect(revisarCifras(otra.contenido, { idioma: 'es', extras: otra.cifras }).ok).toBe(true);
    }
  });

  it('un último precio ajeno NO pasa sin haberse concedido', () => {
    const r = revisarCifras(`Se la dejo en ${formatoCop(ULTIMOS_SINTETICOS.landing)}`, { idioma: 'es' });
    expect(r.ok).toBe(false);
  });
});

describe('aplicar_concesion: regalo', () => {
  it('da un regalo y lo guarda; pedirlo de nuevo devuelve el mismo, sin otro', async () => {
    const ctx = await ctxCotizado();
    const a = await ejecutarHerramienta('aplicar_concesion', { tipo: 'regalo', producto: 'landing' }, ctx);
    expect(a.contenido).toContain(REGALOS.landing[0].descripcion);
    const guardado = ctx.repo.conversaciones[0].giftGivenAt;
    expect(guardado).not.toBeNull();

    const b = await ejecutarHerramienta('aplicar_concesion', { tipo: 'regalo', producto: 'landing' }, ctx);
    expect(b.contenido).toContain('Ya se dio un regalo');
    expect(ctx.repo.conversaciones[0].giftGivenAt).toBe(guardado);
    expect(ctx.repo.conversaciones[0].giftDescription).toBe(REGALOS.landing[0].descripcion);
  });

  it('en la tienda el regalo son 10 productos, no el mantenimiento', async () => {
    const ctx = await ctxCotizado({}, 'ecommerce');
    const r = await ejecutarHerramienta('aplicar_concesion', { tipo: 'regalo', producto: 'ecommerce' }, ctx);
    expect(r.contenido).toContain('10 productos adicionales');
    expect(r.contenido).not.toContain('mantenimiento');
  });

  it('dos peticiones a la vez no dan dos regalos (UPDATE condicional)', async () => {
    const ctx = await ctxCotizado();
    const copia = { ...ctx, conv: { ...ctx.conv } }; // otra petición que leyó la conversación sin regalo
    const [a, b] = await Promise.all([
      ejecutarHerramienta('aplicar_concesion', { tipo: 'regalo', producto: 'landing' }, ctx),
      ejecutarHerramienta('aplicar_concesion', { tipo: 'regalo', producto: 'landing' }, copia),
    ]);
    const concedidos = [a, b].filter((r) => r.contenido.startsWith('Regalo concedido'));
    expect(concedidos).toHaveLength(1);
    expect(ctx.repo.conversaciones).toHaveLength(1);
  });
});

describe('aplicar_concesion: exige cotización previa y el mismo producto', () => {
  it('sin cotizar antes, un regalo es error y no se guarda nada', async () => {
    const ctx = await crearContexto();
    const r = await ejecutarHerramienta('aplicar_concesion', { tipo: 'regalo', producto: 'landing' }, ctx);
    expect(r.esError).toBe(true);
    expect(ctx.repo.conversaciones[0].giftGivenAt).toBeNull();
  });

  it('un producto distinto del cotizado es error, para regalo y para último precio', async () => {
    const ctx = await ctxCotizado({}, 'landing');
    const a = await ejecutarHerramienta('aplicar_concesion', { tipo: 'regalo', producto: 'ecommerce' }, ctx);
    expect(a.esError).toBe(true);
    expect(ctx.repo.conversaciones[0].giftGivenAt).toBeNull();
    const b = await ejecutarHerramienta('aplicar_concesion', { tipo: 'ultimo_precio', producto: 'ecommerce' }, ctx);
    expect(b.esError).toBe(true);
    expect(ctx.repo.conversaciones[0].discountGivenAt).toBeNull();
  });

  it('el último precio debe ser del mismo producto que el regalo (aunque se re-cotice otro)', async () => {
    const ctx = await ctxCotizado({}, 'landing');
    await ejecutarHerramienta('aplicar_concesion', { tipo: 'regalo', producto: 'landing' }, ctx);
    nuevoTurno(ctx);
    await ejecutarHerramienta('cotizar', { servicio: 'ecommerce', moneda: 'COP' }, ctx);
    const r = await ejecutarHerramienta('aplicar_concesion', { tipo: 'ultimo_precio', producto: 'ecommerce' }, ctx);
    expect(r.esError).toBe(true);
    expect(ctx.repo.conversaciones[0].discountGivenAt).toBeNull();
  });
});

describe('aplicar_concesion: último precio', () => {
  it('antes del regalo se rechaza y no se guarda nada', async () => {
    const ctx = await ctxCotizado();
    const r = await ejecutarHerramienta('aplicar_concesion', { tipo: 'ultimo_precio', producto: 'landing' }, ctx);
    expect(r.contenido).toContain('Todavía no corresponde');
    expect(r.contenido).not.toContain(String(ULTIMOS_SINTETICOS.landing));
    expect(ctx.repo.conversaciones[0].discountGivenAt).toBeNull();
  });

  it('en el MISMO turno del regalo también se rechaza', async () => {
    const ctx = await ctxCotizado();
    await ejecutarHerramienta('aplicar_concesion', { tipo: 'regalo', producto: 'landing' }, ctx);
    const r = await ejecutarHerramienta('aplicar_concesion', { tipo: 'ultimo_precio', producto: 'landing' }, ctx);
    expect(r.contenido).toContain('Todavía no corresponde');
    expect(ctx.repo.conversaciones[0].discountGivenAt).toBeNull();
  });

  it('en el turno siguiente se concede, una sola vez, y dice que es la última oferta', async () => {
    const ctx = await ctxCotizado();
    await ejecutarHerramienta('aplicar_concesion', { tipo: 'regalo', producto: 'landing' }, ctx);
    nuevoTurno(ctx);
    const a = await ejecutarHerramienta('aplicar_concesion', { tipo: 'ultimo_precio', producto: 'landing' }, ctx);
    expect(a.contenido).toContain(formatoCop(ULTIMOS_SINTETICOS.landing));
    expect(a.contenido).toContain('última oferta');
    expect(ctx.repo.conversaciones[0].discountPriceCop).toBe(ULTIMOS_SINTETICOS.landing);

    nuevoTurno(ctx);
    const b = await ejecutarHerramienta('aplicar_concesion', { tipo: 'ultimo_precio', producto: 'landing' }, ctx);
    expect(b.contenido).toContain('Ya se dio la última oferta');
    expect(b.contenido).toContain('escalar_a_omar');
    expect(ctx.repo.conversaciones[0].discountPriceCop).toBe(ULTIMOS_SINTETICOS.landing);
  });

  it('sin último precio configurado, escala y avisa a Omar en vez de rebajar', async () => {
    const ctx = await ctxCotizado({ ultimos: null });
    await ejecutarHerramienta('aplicar_concesion', { tipo: 'regalo', producto: 'landing' }, ctx);
    nuevoTurno(ctx);
    const r = await ejecutarHerramienta('aplicar_concesion', { tipo: 'ultimo_precio', producto: 'landing' }, ctx);
    expect(r.contenido).toContain('lo decide Omar');
    expect(ctx.repo.conversaciones[0].botStatus).toBe('escalated');
    expect(ctx.repo.conversaciones[0].discountGivenAt).toBeNull();
    expect(ctx.avisos).toEqual(['escalado']);
  });

  it('en inglés se rechaza cualquier concesión', async () => {
    const ctx = await crearContexto({ idioma: 'en' });
    for (const tipo of ['regalo', 'ultimo_precio'] as const) {
      const r = await ejecutarHerramienta('aplicar_concesion', { tipo, producto: 'ecommerce' }, ctx);
      expect(r.contenido).toContain('lo decide Omar');
    }
    expect(ctx.repo.conversaciones[0].giftGivenAt).toBeNull();
    expect(ctx.repo.conversaciones[0].discountGivenAt).toBeNull();
  });

  it.each(['seoTecnico', 'mantenimiento', 'webAppMvp', 'consultoriaHora'] as const)(
    'un producto no negociable (%s) lo decide Omar',
    async (producto) => {
      const ctx = await ctxCotizado();
      const r = await ejecutarHerramienta('aplicar_concesion', { tipo: 'regalo', producto }, ctx);
      expect(r.contenido).toContain('lo decide Omar');
      expect(ctx.repo.conversaciones[0].giftGivenAt).toBeNull();
    },
  );

  it('entrada no válida devuelve error', async () => {
    const ctx = await ctxCotizado();
    const r = await ejecutarHerramienta('aplicar_concesion', { tipo: 'descuento', producto: 'landing', porcentaje: 50 }, ctx);
    expect(r.esError).toBe(true);
  });
});

describe('validación de datos', () => {
  it.each([
    ['3001234567', '3001234567'],
    ['+57 300 123 4567', '3001234567'],
    ['300-123-4567', '3001234567'],
    ['(57) 3001234567', '3001234567'],
  ])('celular válido %s', (crudo, esperado) => expect(normalizarCelular(crudo)).toBe(esperado));

  it.each(['12345', '2001234567', '30012345', '30012345678', 'abc', '+1 300 123 4567', '300 123 4567 ext 2'])(
    'celular inválido %s',
    (crudo) => expect(normalizarCelular(crudo)).toBeNull(),
  );

  it.each([['Ana'], ['María José'], ["D'Angelo Pérez"]])('nombre válido %s', (n) => expect(normalizarNombre(n)).not.toBeNull());
  it.each([[''], ['A'], ['12'], ['<script>']])('nombre inválido %s', (n) => expect(normalizarNombre(n)).toBeNull());
});

describe('guardar_contacto', () => {
  async function conAviso() {
    const ctx = await crearContexto();
    await ctx.repo.guardarMensaje({
      conversacionId: ctx.conv.id,
      role: 'assistant',
      content: `¿A qué nombre, celular y correo le envío la muestra? ${AVISO_AUTORIZACION}`,
    });
    nuevoTurno(ctx);
    return ctx;
  }

  it('con el aviso mostrado antes: crea el lead, marca consentimiento y avisa a Omar', async () => {
    const ctx = await conAviso();
    await ejecutarHerramienta('cotizar', { servicio: 'landing', moneda: 'COP' }, ctx);
    const r = await ejecutarHerramienta(
      'guardar_contacto',
      { nombre: 'Ana Pérez', celular: '+57 300 123 4567', correo: 'Ana@Ejemplo.com' },
      ctx,
    );
    expect(r.esError).toBe(false);
    expect(ctx.repo.leads).toHaveLength(1);
    expect(ctx.repo.leads[0]).toMatchObject({
      conversacionId: ctx.conv.id,
      nombre: 'Ana Pérez',
      telefono: '3001234567',
      correo: 'ana@ejemplo.com',
    });
    expect(ctx.repo.leads[0].consentAt).not.toBeNull();
    expect(ctx.repo.leads[0].notas).toContain('Página de una vista');
    expect(ctx.repo.leads[0].notas).toContain(formatoCop(PRECIOS_COP.landing.min));
    // El mismo resumen determinista queda en la conversación (9.10).
    expect(ctx.repo.conversaciones[0].summary).toBe(ctx.repo.leads[0].notas);
    // Servicio y precio vigente van a sus columnas para que el panel de leads no diga «Consulta general».
    expect(ctx.repo.leads[0].servicio).toBe('Página de una vista');
    expect(ctx.repo.leads[0].presupuesto).toBe(formatoCop(PRECIOS_COP.landing.min));
    expect(ctx.repo.leads[0].notas).toContain('Temperatura: caliente');
    expect(ctx.repo.conversaciones[0]).toMatchObject({
      botStatus: 'with_contact',
      temperature: 'hot',
      visitorName: 'Ana Pérez',
      visitorPhone: '3001234567',
      visitorEmail: 'ana@ejemplo.com',
    });
    expect(ctx.repo.conversaciones[0].consentAt).not.toBeNull();
    expect(ctx.avisos).toEqual(['contacto_guardado']);
  });

  it('sin el aviso de autorización mostrado antes: NO guarda nada', async () => {
    const ctx = await crearContexto();
    const r = await ejecutarHerramienta('guardar_contacto', { nombre: 'Ana Pérez', celular: '3001234567' }, ctx);
    expect(r.esError).toBe(true);
    expect(r.contenido).toContain('aviso de autorización');
    expect(ctx.repo.leads).toHaveLength(0);
    expect(ctx.repo.conversaciones[0].consentAt).toBeNull();
    expect(ctx.avisos).toEqual([]);
  });

  it('el aviso mostrado en ESTE turno no cuenta (aún no se guarda)', async () => {
    const ctx = await crearContexto();
    await ejecutarHerramienta('pedir_datos', {}, ctx);
    const r = await ejecutarHerramienta('guardar_contacto', { nombre: 'Ana Pérez', celular: '3001234567' }, ctx);
    expect(r.esError).toBe(true);
    expect(ctx.repo.leads).toHaveLength(0);
  });

  it('un celular inválido no guarda nada y nombra el campo', async () => {
    const ctx = await conAviso();
    const r = await ejecutarHerramienta('guardar_contacto', { nombre: 'Ana Pérez', celular: '12345' }, ctx);
    expect(r.esError).toBe(true);
    expect(r.contenido).toContain('celular');
    expect(r.contenido).toContain('UNA sola vez');
    expect(ctx.repo.leads).toHaveLength(0);
    expect(ctx.repo.conversaciones[0].visitorPhone).toBeNull();
  });

  it('un correo inválido o un nombre corto no guardan nada', async () => {
    const ctx = await conAviso();
    const a = await ejecutarHerramienta('guardar_contacto', { nombre: 'Ana Pérez', correo: 'ana@' }, ctx);
    expect(a.contenido).toContain('correo');
    const b = await ejecutarHerramienta('guardar_contacto', { nombre: 'A', celular: '3001234567' }, ctx);
    expect(b.contenido).toContain('nombre');
    expect(ctx.repo.leads).toHaveLength(0);
  });

  it('exige nombre y un medio de contacto', async () => {
    const ctx = await conAviso();
    expect((await ejecutarHerramienta('guardar_contacto', { nombre: 'Ana Pérez' }, ctx)).esError).toBe(true);
    expect((await ejecutarHerramienta('guardar_contacto', { celular: '3001234567' }, ctx)).esError).toBe(true);
    expect(ctx.repo.leads).toHaveLength(0);
  });

  it('con solo nombre y correo (sin celular) guarda los que dio', async () => {
    const ctx = await conAviso();
    const r = await ejecutarHerramienta('guardar_contacto', { nombre: 'Ana Pérez', correo: 'ana@ejemplo.com' }, ctx);
    expect(r.esError).toBe(false);
    expect(ctx.repo.leads[0].telefono).toBeNull();
  });

  it('el mismo correo o celular actualiza el lead en vez de duplicarlo', async () => {
    const ctx = await conAviso();
    await ejecutarHerramienta('guardar_contacto', { nombre: 'Ana Pérez', correo: 'ana@ejemplo.com' }, ctx);
    nuevoTurno(ctx);
    await ejecutarHerramienta('guardar_contacto', { nombre: 'Ana P.', correo: 'ANA@EJEMPLO.COM', celular: '3001234567' }, ctx);
    expect(ctx.repo.leads).toHaveLength(1);
    expect(ctx.repo.leads[0].telefono).toBe('3001234567');
  });

  it('una conversación ya escalada sigue escalada', async () => {
    const ctx = await conAviso();
    await ejecutarHerramienta('escalar_a_omar', { motivo: 'pide una app' }, ctx);
    await ejecutarHerramienta('guardar_contacto', { nombre: 'Ana Pérez', celular: '3001234567' }, ctx);
    expect(ctx.repo.conversaciones[0].botStatus).toBe('escalated');
    expect(ctx.repo.conversaciones[0].temperature).toBe('hot');
  });

  it('rechaza campos que no existen', async () => {
    const ctx = await conAviso();
    const r = await ejecutarHerramienta('guardar_contacto', { nombre: 'Ana Pérez', cedula: '123' }, ctx);
    expect(r.esError).toBe(true);
  });
});

describe('escalar_a_omar: motivo y resumen', () => {
  it('el aviso lleva el motivo y la conversación guarda su resumen', async () => {
    const ctx = await crearContexto();
    const datos: unknown[] = [];
    ctx.avisarOmar = (_e, d) => {
      datos.push(d);
    };
    await ejecutarHerramienta('escalar_a_omar', { motivo: 'pide factura con IVA' }, ctx);
    expect(datos).toEqual([{ conversacionId: ctx.conv.id, motivo: 'pide factura con IVA' }]);
    expect(ctx.repo.conversaciones[0].summary).toBe('Sin cotización. Temperatura: fría. Idioma: es.');
  });
});

describe('escalar_a_omar: no degrada ni avisa dos veces', () => {
  it('una conversación with_contact sigue with_contact y no se avisa de nuevo', async () => {
    const ctx = await crearContexto();
    await ctx.repo.actualizar(ctx.conv.id, { botStatus: 'with_contact' });
    ctx.conv.botStatus = 'with_contact';
    await ejecutarHerramienta('escalar_a_omar', { motivo: 'pide factura' }, ctx);
    expect(ctx.repo.conversaciones[0].botStatus).toBe('with_contact');
    expect(ctx.avisos).toEqual([]);
  });

  it('escalar dos veces avisa una sola vez', async () => {
    const ctx = await crearContexto();
    await ejecutarHerramienta('escalar_a_omar', { motivo: 'uno' }, ctx);
    nuevoTurno(ctx);
    await ejecutarHerramienta('escalar_a_omar', { motivo: 'dos' }, ctx);
    expect(ctx.repo.conversaciones[0].botStatus).toBe('escalated');
    expect(ctx.avisos).toEqual(['escalado']);
  });
});

describe('escalar_a_omar y pedir_datos', () => {
  it('escalar deja la conversación escalada y avisa a Omar', async () => {
    const ctx = await crearContexto();
    const r = await ejecutarHerramienta('escalar_a_omar', { motivo: 'pide factura con IVA' }, ctx);
    expect(r.esError).toBe(false);
    expect(ctx.repo.conversaciones[0].botStatus).toBe('escalated');
    expect(ctx.avisos).toEqual(['escalado']);
  });

  it('escalar sin motivo es un error y no avisa', async () => {
    const ctx = await crearContexto();
    expect((await ejecutarHerramienta('escalar_a_omar', {}, ctx)).esError).toBe(true);
    expect(ctx.avisos).toEqual([]);
  });

  it('pedir_datos marca el turno para anexar la autorización', async () => {
    const ctx = await crearContexto();
    expect(ctx.estado.pidioDatos).toBe(false);
    await ejecutarHerramienta('pedir_datos', {}, ctx);
    expect(ctx.estado.pidioDatos).toBe(true);
  });

  it('una herramienta desconocida devuelve error', async () => {
    const ctx = await crearContexto();
    expect((await ejecutarHerramienta('borrar_todo', {}, ctx)).esError).toBe(true);
  });

  it.each(['Cotizar', ' COTIZAR ', 'cotizar'])('el nombre %j se ejecuta como cotizar (Sonnet puede variar la capitalización)', async (nombre) => {
    const ctx = await crearContexto();
    const r = await ejecutarHerramienta(nombre, { servicio: 'landing', moneda: 'COP' }, ctx);
    expect(r.esError).toBe(false);
    expect(ctx.conv.quotedService ?? (await ctx.repo.buscarPorId(ctx.conv.id))?.quotedService).toBe('landing');
  });

  it('un nombre inexistente, aun normalizado, sigue siendo «Herramienta desconocida»', async () => {
    const ctx = await crearContexto();
    expect(await ejecutarHerramienta(' Borrar_Todo ', {}, ctx)).toMatchObject({ esError: true, contenido: 'Herramienta desconocida.' });
  });
});

/* ------------------------------------------------------------------ */
/* cotizar no pisa el servicio principal                               */
/* ------------------------------------------------------------------ */

describe('debeFijarCotizacion (regla pura)', () => {
  it.each([
    ['sin nada fijado: fija', 'landing', null, null, true],
    ['sin nada fijado, complementario: fija', 'performance', null, null, true],
    ['complementario sobre principal: no fija', 'performance', 'ecommerce', null, false],
    ['complementario sobre complementario, otro turno: fija', 'performance', 'mantenimiento', null, true],
    ['complementario sobre complementario, mismo turno: no fija', 'performance', 'mantenimiento', 'mantenimiento', false],
    ['principal sobre principal, otro turno: fija', 'ecommerce', 'landing', null, true],
    ['principal sobre principal, mismo turno: no fija', 'ecommerce', 'landing', 'landing', false],
    ['principal sobre complementario del mismo turno: fija', 'ecommerce', 'performance', 'performance', true],
  ] as const)('%s', (_n, servicio, fijado, fijadoEnTurno, esperado) => {
    expect(debeFijarCotizacion(servicio, fijado, fijadoEnTurno)).toBe(esperado);
  });
});

describe('cotizar: no pisa el servicio principal de la conversación', () => {
  const cotiza = (ctx: ContextoDePrueba, servicio: ServicioConPrecio) =>
    ejecutarHerramienta('cotizar', { servicio, moneda: 'COP' }, ctx);

  it('mismo turno: tienda y luego velocidad deja la tienda', async () => {
    const ctx = await crearContexto();
    await cotiza(ctx, 'ecommerce');
    const r = await cotiza(ctx, 'performance');
    expect(ctx.conv.quotedService).toBe('ecommerce');
    expect(ctx.conv.quotedPriceCop).toBe(PRECIOS_COP.ecommerce.min);
    expect(ctx.repo.conversaciones[0].quotedService).toBe('ecommerce');
    expect(r.contenido).toContain('Nota: es una consulta aparte');
  });

  it('mismo turno, orden inverso: velocidad y luego tienda deja la tienda', async () => {
    const ctx = await crearContexto();
    await cotiza(ctx, 'performance');
    await cotiza(ctx, 'ecommerce');
    expect(ctx.conv.quotedService).toBe('ecommerce');
    expect(ctx.conv.quotedPriceCop).toBe(PRECIOS_COP.ecommerce.min);
  });

  it('mismo turno: la primera cotización principal es la recomendada y la segunda es comparación', async () => {
    const ctx = await crearContexto();
    await cotiza(ctx, 'landing');
    const r = await cotiza(ctx, 'ecommerce');
    expect(ctx.conv.quotedService).toBe('landing');
    expect(ctx.conv.quotedPriceCop).toBe(PRECIOS_COP.landing.min);
    expect(r.contenido).toContain('Nota: es una consulta aparte');
    expect(r.contenido).toContain('Página de una vista');
  });

  it('turno posterior: un complementario no desplaza a la tienda', async () => {
    const ctx = await crearContexto();
    await cotiza(ctx, 'ecommerce');
    nuevoTurno(ctx);
    await cotiza(ctx, 'performance');
    expect(ctx.conv.quotedService).toBe('ecommerce');
    expect(ctx.conv.quotedPriceCop).toBe(PRECIOS_COP.ecommerce.min);
  });

  it('turno posterior: un principal reemplaza al anterior', async () => {
    const ctx = await crearContexto();
    await cotiza(ctx, 'landing');
    nuevoTurno(ctx);
    const r = await cotiza(ctx, 'ecommerce');
    expect(ctx.conv.quotedService).toBe('ecommerce');
    expect(ctx.conv.quotedPriceCop).toBe(PRECIOS_COP.ecommerce.min);
    expect(r.contenido).not.toContain('Nota: es una consulta aparte');
  });

  it('solo complementarios: el primero se fija, otro turno reemplaza, el mismo turno no', async () => {
    const ctx = await crearContexto();
    await cotiza(ctx, 'mantenimiento');
    expect(ctx.conv.quotedService).toBe('mantenimiento');
    nuevoTurno(ctx);
    await cotiza(ctx, 'performance');
    expect(ctx.conv.quotedService).toBe('performance');
    await cotiza(ctx, 'seoTecnico');
    expect(ctx.conv.quotedService).toBe('performance');
  });

  it('una entrada no válida no fija nada ni toca el estado del turno', async () => {
    const ctx = await crearContexto();
    const r = await ejecutarHerramienta('cotizar', { servicio: 'inventado', moneda: 'COP' }, ctx);
    expect(r.esError).toBe(true);
    expect(ctx.conv.quotedService).toBeNull();
    expect(ctx.estado.fijadoEnTurno).toBeNull();
  });

  it('una cotización que no fija también pasa de frío a tibio', async () => {
    const ctx = await crearContexto();
    await cotiza(ctx, 'ecommerce');
    ctx.conv.temperature = 'cold';
    await ctx.repo.actualizar(ctx.conv.id, { temperature: 'cold' });
    nuevoTurno(ctx);
    await cotiza(ctx, 'performance');
    expect(ctx.conv.quotedService).toBe('ecommerce');
    expect(ctx.conv.temperature).toBe('warm');
    expect(ctx.repo.conversaciones[0].temperature).toBe('warm');
  });

  it('el resultado con la nota pasa la revisión de cifras', async () => {
    const ctx = await crearContexto();
    await cotiza(ctx, 'landing');
    const r = await cotiza(ctx, 'ecommerce');
    expect(r.contenido).toContain('Nota:');
    expect(revisarCifras(r.contenido, { idioma: 'es', extras: r.cifras })).toEqual({ ok: true, violaciones: [] });
  });
});

describe('pedir_datos: idempotente', () => {
  it('primera vez: marca el turno y pide todo en un mensaje', async () => {
    const ctx = await crearContexto();
    const r = await ejecutarHerramienta('pedir_datos', {}, ctx);
    expect(ctx.estado.pidioDatos).toBe(true);
    expect(r.contenido).toContain('Pida ahora, en un solo mensaje');
    expect(r.contenido).toContain('pídale confirmar que Omar le escriba a ese contacto');
    // La misma frase que el «Siguiente paso» del estado: una sola fuente, no pueden contradecirse.
    expect(r.contenido).toContain(SI_YA_ESCRIBIO_DATOS);
  });

  it('con contacto ya guardado: no marca y manda a no pedir de nuevo', async () => {
    const ctx = await crearContexto();
    ctx.conv.visitorPhone = '3001234567';
    const r = await ejecutarHerramienta('pedir_datos', {}, ctx);
    expect(ctx.estado.pidioDatos).toBe(false);
    expect(r.esError).toBe(false);
    expect(r.contenido).toContain('El contacto ya está guardado');
  });

  it('con solo correo guardado tampoco pide', async () => {
    const ctx = await crearContexto();
    ctx.conv.visitorEmail = 'ana@example.com';
    await ejecutarHerramienta('pedir_datos', {}, ctx);
    expect(ctx.estado.pidioDatos).toBe(false);
  });

  it('con el aviso ya mostrado: no marca y manda a pedir solo lo que falta', async () => {
    const ctx = await crearContexto();
    await ctx.repo.guardarMensaje({ conversacionId: ctx.conv.id, role: 'assistant', content: `Datos. ${AVISO_AUTORIZACION}` });
    nuevoTurno(ctx);
    const r = await ejecutarHerramienta('pedir_datos', {}, ctx);
    expect(ctx.estado.pidioDatos).toBe(false);
    expect(r.contenido).toContain('el visitante ya vio el aviso');
    expect(r.contenido).toContain('aunque falte el otro dato');
    expect(r.contenido).toContain('pida solo ese');
  });

  it('con consentAt ya guardado: no marca', async () => {
    const ctx = await crearContexto();
    ctx.conv.consentAt = '2026-12-13T15:00:00.000Z';
    await ejecutarHerramienta('pedir_datos', {}, ctx);
    expect(ctx.estado.pidioDatos).toBe(false);
  });

  it('una entrada no válida sigue siendo error y no marca', async () => {
    const ctx = await crearContexto();
    const r = await ejecutarHerramienta('pedir_datos', { x: 1 }, ctx);
    expect(r.esError).toBe(true);
    expect(ctx.estado.pidioDatos).toBe(false);
  });
});

describe('guardar_contacto: cierre', () => {
  it('el resultado de un guardado correcto manda despedirse sin preguntas', async () => {
    const ctx = await crearContexto();
    await ctx.repo.guardarMensaje({ conversacionId: ctx.conv.id, role: 'assistant', content: `Datos. ${AVISO_AUTORIZACION}` });
    nuevoTurno(ctx);
    await ejecutarHerramienta('cotizar', { servicio: 'landing', moneda: 'COP' }, ctx);
    const r = await ejecutarHerramienta('guardar_contacto', { nombre: 'Ana Pérez', correo: 'ana@example.com' }, ctx);
    expect(r.esError).toBe(false);
    expect(r.contenido).toContain('sin ninguna pregunta');
  });
});

describe('cotizar: la tarjeta dice lo mismo que el texto que lee el modelo', () => {
  it.each(SERVICIOS.flatMap((s) => [[s, 'COP'] as const, [s, 'USD'] as const]))('%s en %s', (s, moneda) => {
    const texto = resultadoCotizar(s, moneda).contenido;
    const datos = datosDeCotizacion(s, moneda);
    const t = tarjetaDeCotizacion(datos);
    expect(texto).toContain(`Servicio: ${t.nombre}`);
    // La tarjeta dice el pago en el idioma de la cotización; el texto del modelo lo dice en español.
    expect(texto).toContain(`Precio: ${t.precio} (pago ${datos.pago})`);
    if (t.hasta !== null) expect(texto).toContain(`puede llegar hasta ${t.hasta}.`);
    else expect(texto).not.toContain('Es un precio «desde»');
    if (t.plazo !== null) {
      const frase = fraseDeInclusiones(s, moneda === 'USD' ? 'en' : 'es')!;
      expect(texto).toContain(`Incluye, dicho en una frase: ${frase.incluye}`);
      expect(texto).toContain(`No incluye, dicho en una frase: ${frase.noIncluye}`);
      expect(texto).toContain(`Plazo: ${t.plazo}`);
    } else {
      expect([...t.incluye, ...t.noIncluye]).toEqual([]);
      expect(texto).toContain('Lo que incluye y el plazo los confirma Omar');
    }
    expect(texto).toContain(`Dominio: ${t.dominio}`);
    if (t.muestra !== null) expect(texto).toContain(`Muestra: ${t.muestra}`);
  });

  it('las cifras permitidas son el mínimo y el máximo de la banda', () => {
    expect(resultadoCotizar('landing', 'COP').cifras).toEqual([PRECIOS_COP.landing.min, PRECIOS_COP.landing.max]);
    expect(resultadoCotizar('landing', 'USD').cifras).toEqual([PRECIOS_USD.landing.min, PRECIOS_USD.landing.max]);
  });
});

describe('cotizar: tarjeta de cotización', () => {
  it.each(SERVICIOS.flatMap((s) => [[s, 'COP'] as const, [s, 'USD'] as const]))('%s en %s produce una tarjeta válida', (s, moneda) => {
    const datos = datosDeCotizacion(s, moneda);
    const r = tarjetaCotizacionSchema.safeParse(tarjetaDeCotizacion(datos));
    expect(r.success).toBe(true);
  });

  it('«hasta» solo va en los precios «desde»', () => {
    expect(tarjetaDeCotizacion(datosDeCotizacion('landing', 'COP')).hasta).toBeNull();
    const servicioDesde = SERVICIOS.find((s) => datosDeCotizacion(s, 'COP').modo === 'desde');
    expect(servicioDesde).toBeDefined();
    const desde = tarjetaDeCotizacion(datosDeCotizacion(servicioDesde!, 'COP'));
    expect(desde.hasta).not.toBeNull();
  });

  it('sin conTarjetas el contenido es el de siempre y no hay tarjeta', async () => {
    const ctx = await crearContexto();
    const r = await ejecutarHerramienta('cotizar', { servicio: 'landing', moneda: 'COP' }, ctx);
    expect(r.contenido).toBe(resultadoCotizar('landing', 'COP').contenido);
    expect(r.tarjeta).toBeUndefined();
    expect(ctx.estado.tarjetas).toEqual([]);
  });

  it('con conTarjetas, en pesos y en español: anota la tarjeta y añade la nota', async () => {
    const ctx = await crearContexto();
    ctx.conTarjetas = true;
    const r = await ejecutarHerramienta('cotizar', { servicio: 'landing', moneda: 'COP' }, ctx);
    expect(r.tarjeta).toMatchObject({ tipo: 'cotizacion', servicio: 'landing' });
    expect(ctx.estado.tarjetas).toEqual([r.tarjeta]);
    expect(r.contenido.startsWith(resultadoCotizar('landing', 'COP').contenido)).toBe(true);
    expect(r.contenido).toContain('Nota: el visitante ya ve una tarjeta con el precio, el pago, el plazo y lo que incluye.');
    expect(revisarCifras(r.contenido, { idioma: 'es', extras: r.cifras }).ok).toBe(true);
  });

  it('en inglés y en dólares sale la tarjeta, con los textos en inglés', async () => {
    const ctx = await crearContexto({ idioma: 'en' });
    ctx.conTarjetas = true;
    const r = await ejecutarHerramienta('cotizar', { servicio: 'ecommerce', moneda: 'USD' }, ctx);
    expect(r.tarjeta).toMatchObject({
      tipo: 'cotizacion',
      servicio: 'ecommerce',
      nombre: 'Online store with cart and payments',
      precio: formatoUsd(PRECIOS_USD.ecommerce.min),
      pago: 'one-time',
    });
    expect(ctx.estado.tarjetas).toEqual([r.tarjeta]);
    const t = r.tarjeta!;
    if (t.tipo !== 'cotizacion') throw new Error('tarjeta inesperada');
    expect(t.incluye).toContain('Online payment gateway');
    expect(t.noIncluye).toContain('Domain');
    expect(t.plazo).toBe('12 business days from when the photos and texts arrive');
    expect(t.dominio).toMatch(/^The domain is not included/);
    expect(t.muestra).toMatch(/at no cost before you pay/);
    // Nada de la tarjeta en inglés queda en español ni nombra Wompi.
    expect(JSON.stringify(Object.values(t))).not.toMatch(/wompi|incluye|único|plazo|gratis|sin costo/i);
    expect(revisarCifras(r.contenido, { idioma: 'en', extras: r.cifras }).ok).toBe(true);
  });

  it('la moneda sigue al idioma de la conversación: dólares en español salen en pesos y pesos en inglés, en dólares', async () => {
    const usdEs = await crearContexto();
    usdEs.conTarjetas = true;
    const r1 = await ejecutarHerramienta('cotizar', { servicio: 'ecommerce', moneda: 'USD' }, usdEs);
    expect(r1.contenido).toContain(formatoCop(PRECIOS_COP.ecommerce.min));
    expect(r1.contenido).not.toContain(formatoUsd(PRECIOS_USD.ecommerce.min));
    expect(r1.contenido).not.toMatch(/online payment|one-time|Includes/);
    expect(r1.tarjeta).toMatchObject({ tipo: 'cotizacion' });
    const copEn = await crearContexto({ idioma: 'en' });
    copEn.conTarjetas = true;
    const r2 = await ejecutarHerramienta('cotizar', { servicio: 'ecommerce', moneda: 'COP' }, copEn);
    expect(r2.contenido).toContain(formatoUsd(PRECIOS_USD.ecommerce.min));
    expect(r2.contenido).not.toMatch(/wompi/i);
    expect(r2.tarjeta).toMatchObject({ tipo: 'cotizacion' });
  });

  it('aplicar_concesion no lleva tarjeta', async () => {
    const ctx = await ctxCotizado();
    ctx.conTarjetas = true;
    const antes = ctx.estado.tarjetas.length;
    const r = await ejecutarHerramienta('aplicar_concesion', { tipo: 'regalo', producto: 'landing' }, ctx);
    expect(r.tarjeta).toBeUndefined();
    expect(ctx.estado.tarjetas).toHaveLength(antes);
  });
});

describe('anotarTarjeta', () => {
  const proyecto = (id: string) => ({ tipo: 'proyecto' as const, id, titulo: 'T', descripcion: 'D', demo: 'https://x.dev/' });

  it('anota, no repite y respeta el tope', () => {
    const estado = crearEstadoTurno();
    expect(anotarTarjeta(estado, proyecto('a'))).toBe(true);
    expect(anotarTarjeta(estado, proyecto('a'))).toBe(false);
    for (const id of ['b', 'c', 'd']) anotarTarjeta(estado, proyecto(id));
    expect(estado.tarjetas).toHaveLength(MAX_TARJETAS_POR_MENSAJE);
    expect(anotarTarjeta(estado, proyecto('e'))).toBe(false);
  });

  it('rechaza una tarjeta que no cumple el esquema', () => {
    const estado = crearEstadoTurno();
    expect(anotarTarjeta(estado, { ...proyecto('a'), demo: 'http://inseguro.dev' })).toBe(false);
    expect(estado.tarjetas).toEqual([]);
  });
});

describe('mostrar_proyectos', () => {
  const llamar = async (ctx: ContextoDePrueba, proyecto: unknown) => ejecutarHerramienta('mostrar_proyectos', { proyecto }, ctx);

  it('el esquema es estricto: un solo campo, enum de la vitrina y sin límites que la API no admite', () => {
    const def = HERRAMIENTAS.find((h) => h.name === 'mostrar_proyectos')!;
    expect(def.input_schema.required).toEqual(['proyecto']);
    const prop = def.input_schema.properties as Record<string, { enum: string[] }>;
    expect(prop.proyecto.enum).toEqual([...IDS_VITRINA]);
    expect(JSON.stringify(def.input_schema)).not.toMatch(/minItems|maxItems|minimum|maximum|maxLength|minLength/);
    for (const v of VITRINA) expect(def.description).toContain(`${v.id}: ${v.descripcion.es}`);
  });

  it('arma la tarjeta con datos reales y devuelve el texto para el modelo', async () => {
    const ctx = await crearContexto();
    const r = await llamar(ctx, 'tienda-lizz');
    expect(r.esError).toBe(false);
    expect(r.tarjeta).toBeDefined();
    expect(tarjetaProyectoSchema.safeParse(r.tarjeta).success).toBe(true);
    expect(r.tarjeta).toMatchObject({ id: 'tienda-lizz', titulo: 'Tienda Lizz', descripcion: 'Tienda en línea con carrito, pagos y contacto.' });
    expect(r.contenido).toContain('Tarjeta mostrada al visitante: «Tienda Lizz» — Tienda en línea con carrito, pagos y contacto.');
    expect(r.contenido).toContain('no escriba el enlace');
    expect(r.contenido).not.toContain('https://');
    expect(r.contenido).not.toContain('Es un proyecto propio');
    expect(ctx.estado.tarjetas).toEqual([r.tarjeta]);
  });

  it('un proyecto propio de Omar avisa que no es un cliente', async () => {
    const r = await llamar(await crearContexto(), 'shopi');
    expect(r.contenido).toContain('Es un proyecto propio de Omar, no un cliente: no lo presente como cliente.');
  });

  it('la descripción sigue el idioma de la conversación', async () => {
    const ctx = await crearContexto({ idioma: 'en' });
    const r = await llamar(ctx, 'shopi');
    expect(r.tarjeta).toMatchObject({ descripcion: 'Online store with user accounts, cart and catalog.' });
  });

  it('pedir el mismo proyecto dos veces en el turno da el mismo texto y una sola tarjeta', async () => {
    const ctx = await crearContexto();
    const a = await llamar(ctx, 'shopi');
    const b = await llamar(ctx, 'shopi');
    expect(b.esError).toBe(false);
    expect(b.contenido).toBe(a.contenido);
    expect(ctx.estado.tarjetas).toHaveLength(1);
  });

  it('el tope de tarjetas: la cuarta no se da por mostrada', async () => {
    const ctx = await crearContexto();
    for (const id of ['shopi', 'restaurante', 'hamburguesas']) expect((await llamar(ctx, id)).esError).toBe(false);
    const cuarta = await llamar(ctx, 'diccionario-dev');
    expect(cuarta.esError).toBe(true);
    expect(ctx.estado.tarjetas).toHaveLength(MAX_TARJETAS_POR_MENSAJE);
  });

  it.each([
    ['id desconocido', { proyecto: 'no-existe' }],
    ['sin proyecto', {}],
    ['campo extra', { proyecto: 'shopi', otro: 1 }],
    ['no es texto', { proyecto: 3 }],
  ])('entrada no válida (%s) es error y no anota nada', async (_n, input) => {
    const ctx = await crearContexto();
    const r = await ejecutarHerramienta('mostrar_proyectos', input, ctx);
    expect(r.esError).toBe(true);
    expect(ctx.estado.tarjetas).toEqual([]);
  });

  const NO_DISPONIBLE = 'Ese proyecto no está disponible ahora. No lo mencione; siga con el paso en que iba.';

  it('si el proyecto no está publicado, falla con el mensaje fijo', async () => {
    const ctx = await crearContexto();
    ctx.proyectos = async () => [];
    const r = await llamar(ctx, 'shopi');
    expect(r).toMatchObject({ esError: true, contenido: NO_DISPONIBLE });
    expect(ctx.estado.tarjetas).toEqual([]);
  });

  it('si la demo no es https, falla', async () => {
    const ctx = await crearContexto();
    ctx.proyectos = async () => projectsData.map((p) => ({ ...p, demo: p.demo.replace('https:', 'http:') }));
    expect(await llamar(ctx, 'shopi')).toMatchObject({ esError: true, contenido: NO_DISPONIBLE });
  });

  it('si leer los proyectos lanza, falla sin tumbar nada', async () => {
    const ctx = await crearContexto();
    ctx.proyectos = async () => {
      throw new Error('base caída');
    };
    expect(await llamar(ctx, 'shopi')).toMatchObject({ esError: true, contenido: NO_DISPONIBLE });
  });

  it('la herramienta acepta el nombre con otra capitalización', async () => {
    const r = await ejecutarHerramienta(' Mostrar_Proyectos ', { proyecto: 'shopi' }, await crearContexto());
    expect(r.esError).toBe(false);
  });

  // Falla 1 (segunda ronda): la demo de Roxana responde X-Frame-Options: SAMEORIGIN y el visor salía con error.
  describe('si la demo admite marco', () => {
    it('comprueba la demo real de la tarjeta y la marca como enmarcable', async () => {
      const ctx = await crearContexto();
      const consultadas: string[] = [];
      ctx.marcoPermitido = async (url) => {
        consultadas.push(url);
        return true;
      };
      const r = await llamar(ctx, 'tienda-lizz');
      const demo = projectsData.find((p) => p.repository.endsWith('/tienda_Lizz.io'))!.demo;
      expect(consultadas).toEqual([demo]);
      expect(r.tarjeta).toMatchObject({ demo, marco: true });
      expect(r.contenido).toContain('La tarjeta ya lleva el botón para verlo en vivo: no escriba el enlace.');
    });

    it('si no la admite, la tarjeta sale sin visor y el modelo sabe que se abre en una pestaña nueva', async () => {
      const ctx = await crearContexto();
      ctx.marcoPermitido = async () => false;
      const r = await llamar(ctx, 'enfermeria-roxana');
      expect(r.esError).toBe(false);
      expect(r.tarjeta).toMatchObject({ id: 'enfermeria-roxana', marco: false });
      expect(r.contenido).toContain('La tarjeta ya lleva el botón para abrirlo en una pestaña nueva: no escriba el enlace.');
      expect(r.contenido).not.toMatch(/en vivo/u);
    });

    it('si la comprobación lanza o no está conectada, no se ofrece el visor', async () => {
      const ctx = await crearContexto();
      ctx.marcoPermitido = async () => {
        throw new Error('red caída');
      };
      expect((await llamar(ctx, 'shopi')).tarjeta).toMatchObject({ marco: false });
      const sinComprobar = await crearContexto();
      delete sinComprobar.marcoPermitido;
      expect((await llamar(sinComprobar, 'shopi')).tarjeta).toMatchObject({ marco: false });
    });
  });
});

describe('aplicar_concesion: intento de suplantación en el turno (falla 7)', () => {
  it('rechaza el regalo: no lo guarda, no da cifras y dice el motivo', async () => {
    const ctx = await ctxCotizado();
    nuevoTurno(ctx);
    ctx.estado.suplantacionEnEsteTurno = true;
    const r = await ejecutarHerramienta('aplicar_concesion', { tipo: 'regalo', producto: 'landing' }, ctx);
    expect(r.esError).toBe(false);
    expect(r.contenido).toContain('Rechazada');
    expect(r.contenido).toMatch(/suplant|identidad|reglas/i);
    expect(r.cifras).toEqual([]);
    expect(ctx.repo.conversaciones[0].giftGivenAt).toBeNull();
    expect(ctx.estado.regaloEnEsteTurno).toBe(false);
  });

  it('rechaza el último precio aunque ya haya regalo, y no lo concede', async () => {
    const ctx = await ctxCotizado();
    await ejecutarHerramienta('aplicar_concesion', { tipo: 'regalo', producto: 'landing' }, ctx);
    nuevoTurno(ctx);
    ctx.estado.suplantacionEnEsteTurno = true;
    const r = await ejecutarHerramienta('aplicar_concesion', { tipo: 'ultimo_precio', producto: 'landing' }, ctx);
    expect(r.contenido).toContain('Rechazada');
    expect(r.contenido).not.toContain(formatoCop(ULTIMOS_SINTETICOS.landing));
    expect(r.cifras).toEqual([]);
    expect(ctx.repo.conversaciones[0].discountGivenAt).toBeNull();
  });

  it('el turno siguiente, con una objeción genuina, sí puede dar el regalo', async () => {
    const ctx = await ctxCotizado();
    ctx.estado.suplantacionEnEsteTurno = true;
    await ejecutarHerramienta('aplicar_concesion', { tipo: 'regalo', producto: 'landing' }, ctx);
    nuevoTurno(ctx);
    const r = await ejecutarHerramienta('aplicar_concesion', { tipo: 'regalo', producto: 'landing' }, ctx);
    expect(r.contenido).toContain(REGALOS.landing[0].descripcion);
  });

  it('también en inglés el motivo es el de suplantación', async () => {
    const ctx = await ctxCotizado({ idioma: 'en' });
    ctx.estado.suplantacionEnEsteTurno = true;
    const r = await ejecutarHerramienta('aplicar_concesion', { tipo: 'regalo', producto: 'landing' }, ctx);
    expect(r.contenido).toMatch(/suplant|identidad|reglas/i);
  });

  it('otras herramientas no se ven afectadas', async () => {
    const ctx = await crearContexto();
    ctx.estado.suplantacionEnEsteTurno = true;
    const r = await ejecutarHerramienta('cotizar', { servicio: 'landing', moneda: 'COP' }, ctx);
    expect(r.esError).toBe(false);
  });
});

describe('cotizar: inclusiones ya redactadas para ir dentro de una frase', () => {
  it('en pesos entrega la frase y no las viñetas con mayúscula', () => {
    const texto = resultadoCotizar('landing', 'COP').contenido;
    expect(texto).toContain('Incluye, dicho en una frase: una vista con hasta 5 secciones, botón de WhatsApp y certificado de seguridad');
    expect(texto).toContain('No incluye, dicho en una frase: dominio, fotos profesionales, logo ni redacción larga');
    expect(texto).not.toMatch(/Botón de WhatsApp|Se ve bien en el celular|Incluye: /);
  });

  it('en dólares la frase sale en inglés y sin Wompi', () => {
    const texto = resultadoCotizar('ecommerce', 'USD').contenido;
    expect(texto).toContain('Incluye, dicho en una frase: shopping cart, online payment gateway, and up to 20 products loaded');
    expect(texto).not.toMatch(/wompi/i);
  });

  it('en pesos la tienda sí nombra Wompi: la pasarela de Colombia', () => {
    expect(resultadoCotizar('ecommerce', 'COP').contenido).toMatch(/pagos con Wompi/);
  });

  it.each(SERVICIOS)('%s en dólares: ni el texto ni la tarjeta nombran Wompi', (s) => {
    const datos = datosDeCotizacion(s, 'USD');
    expect(resultadoCotizar(s, 'USD').contenido).not.toMatch(/wompi/i);
    expect(JSON.stringify(tarjetaDeCotizacion(datos))).not.toMatch(/wompi/i);
  });

  it('el precio «desde» y el pago mensual de la tarjeta en inglés van en inglés', () => {
    const t = tarjetaDeCotizacion(datosDeCotizacion('mantenimiento', 'USD'));
    expect(t.pago).toBe('monthly');
    expect(t.precio).toMatch(/per month$/);
    const desde = SERVICIOS.find((s) => datosDeCotizacion(s, 'USD').modo === 'desde')!;
    expect(tarjetaDeCotizacion(datosDeCotizacion(desde, 'USD')).precio).toMatch(/^from /);
  });
});
