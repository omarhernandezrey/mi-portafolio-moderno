/**
 * Fase 5 · avisos a Omar (9.10): uno por evento, Telegram fuera del camino de
 * la respuesta, texto del visitante escapado, enlace de WhatsApp al cliente,
 * resumen determinista y alertas de gasto al 70 % y al 90 %.
 */
import { combinarAvisos, type AvisarOmar } from '@/lib/bot/avisos';
import {
  crearAvisarOmarTelegram,
  enlaceWhatsAppCliente,
  escaparMarkdown,
  formatearAviso,
  textoSeguro,
} from '@/lib/bot/avisosTelegram';
import { TOPE_DIARIO_USD, TOPE_MENSUAL_USD, umbralesCruzados } from '@/lib/bot/limites';
import { manejarChat } from '@/lib/bot/manejador';
import type { ConversacionBot } from '@/lib/bot/repositorio';
import { precioVigente, resumenCotizacion } from '@/lib/bot/resumen';

import { crearClienteFalso, crearDependencias, crearRepositorioMemoria, cuerpoValido, peticion, texto } from '../helpers/bot';

const URL_ADMIN = 'https://omarhernandezrey.com/admin';

function conversacion(parcial: Partial<ConversacionBot> = {}): ConversacionBot {
  return {
    id: 'conv-1',
    sessionId: 's',
    variante: 'sales_bot',
    idioma: 'es',
    botStatus: 'open',
    temperature: 'cold',
    quotedService: null,
    quotedPriceCop: null,
    giftGivenAt: null,
    giftDescription: null,
    discountGivenAt: null,
    discountPriceCop: null,
    consentAt: null,
    visitorName: null,
    visitorPhone: null,
    visitorEmail: null,
    tokensIn: 0,
    tokensOut: 0,
    costUsd: 0,
    ...parcial,
  };
}

let n = 0;
const ipNueva = () => `203.0.113.${++n}`;

describe('texto seguro para Telegram', () => {
  it('escapa las entidades del Markdown legado', () => {
    expect(escaparMarkdown('a_b *c* `d` [e](f)')).toBe('a\\_b \\*c\\* \\`d\\` \\[e](f)');
  });

  it('aplana saltos de línea y recorta sin partir palabras', () => {
    const largo = `${'palabra '.repeat(60)}fin`;
    const r = textoSeguro(largo, 50);
    expect(r.length).toBeLessThanOrEqual(51);
    expect(r.endsWith('…')).toBe(true);
    expect(textoSeguro('hola\n\n*mundo*')).toBe('hola \\*mundo\\*');
  });
});

describe('enlace de WhatsApp al cliente', () => {
  it('celular de 10 dígitos o con +57: wa.me/57… con saludo en su idioma', () => {
    const es = enlaceWhatsAppCliente(conversacion({ visitorPhone: '3001234567', visitorName: 'Ana Pérez', quotedService: 'landing' }));
    expect(es).toMatch(/^https:\/\/wa\.me\/573001234567\?text=/);
    expect(decodeURIComponent(es!.split('text=')[1])).toContain('Hola Ana');
    expect(decodeURIComponent(es!.split('text=')[1])).toContain('Página de una vista');
    const en = enlaceWhatsAppCliente(conversacion({ visitorPhone: '+57 300 123 4567', visitorName: 'John', idioma: 'en' }));
    expect(en).toMatch(/^https:\/\/wa\.me\/573001234567\?text=Hi%20John/);
  });

  it('sin celular válido: null', () => {
    expect(enlaceWhatsAppCliente(conversacion())).toBeNull();
    expect(enlaceWhatsAppCliente(conversacion({ visitorPhone: '6011234567' }))).toBeNull();
  });
});

describe('resumen de la cotización', () => {
  it('se arma solo con datos guardados, en orden fijo', () => {
    const r = resumenCotizacion(
      conversacion({
        quotedService: 'landing',
        quotedPriceCop: 300_000,
        giftDescription: 'un mes de mantenimiento',
        discountGivenAt: '2026-12-13T00:00:00.000Z',
        discountPriceCop: 250_000,
        temperature: 'hot',
      }),
    );
    expect(r).toBe(
      'Servicio cotizado: Página de una vista ($300.000). Regalo: un mes de mantenimiento. ' +
        'Última oferta: $250.000. Temperatura: caliente. Idioma: es.',
    );
    expect(resumenCotizacion(conversacion())).toBe('Sin cotización. Temperatura: fría. Idioma: es.');
  });

  it('precio vigente: la última oferta si se dio, si no la cotización', () => {
    expect(precioVigente(conversacion())).toBeNull();
    expect(precioVigente(conversacion({ quotedPriceCop: 300_000 }))).toBe('$300.000');
    expect(
      precioVigente(conversacion({ quotedPriceCop: 300_000, discountGivenAt: '2026-12-13T00:00:00.000Z', discountPriceCop: 250_000 })),
    ).toBe('$250.000');
  });
});

describe('formato de cada aviso', () => {
  it('conversación nueva: primer mensaje escapado y quién responde', () => {
    const t = formatearAviso('conversacion_nueva', { conversacionId: 'conv-1', primerMensaje: 'hola *bot* [x]' }, conversacion(), {
      urlAdmin: URL_ADMIN,
    });
    expect(t).toContain('*Conversación nueva*');
    expect(t).toContain('«hola \\*bot\\* \\[x]»');
    expect(t).toContain('Responde el bot.');
    expect(t).toContain(`${URL_ADMIN}/bot/conv-1`);
    const apagado = formatearAviso('conversacion_nueva', { conversacionId: 'c', respaldo: 'apagado' }, null, { urlAdmin: URL_ADMIN });
    expect(apagado).toContain('el bot está apagado');
    const tope = formatearAviso('conversacion_nueva', { conversacionId: 'c', respaldo: 'tope' }, null, { urlAdmin: URL_ADMIN });
    expect(tope).toContain('tope de gasto');
  });

  it('datos capturados: contacto, WhatsApp del cliente y resumen', () => {
    const t = formatearAviso(
      'contacto_guardado',
      { conversacionId: 'conv-1' },
      conversacion({
        visitorName: 'Ana_Pérez',
        visitorPhone: '3001234567',
        visitorEmail: 'ana@example.com',
        quotedService: 'landing',
        quotedPriceCop: 300_000,
        temperature: 'hot',
      }),
      { urlAdmin: URL_ADMIN },
    );
    expect(t).toContain('Nombre: Ana\\_Pérez');
    expect(t).toContain('Celular: 3001234567');
    expect(t).toContain('Correo: ana@example.com');
    expect(t).toContain('WhatsApp: https://wa.me/573001234567');
    expect(t).toContain('Servicio cotizado: Página de una vista ($300.000)');
    expect(t).toContain('Temperatura: caliente');
  });

  it('las URL del visitante o del modelo llegan desactivadas', () => {
    const t = textoSeguro('mire https://malo.example/x y www.otro.example');
    expect(t).not.toMatch(/https?:\/\//);
    expect(t).not.toContain('www.otro.example');
    expect(t).toContain('hxxps://malo\\[.]example/x'); // \[ se ve como [ en Telegram
    expect(textoSeguro('ana@correo.com')).toBe('ana@correo.com');
  });

  it('escalado: con el motivo', () => {
    const t = formatearAviso('escalado', { conversacionId: 'c', motivo: 'pide factura con IVA' }, conversacion(), { urlAdmin: URL_ADMIN });
    expect(t).toContain('Motivo: pide factura con IVA');
  });

  it('gasto: porcentaje, periodo y cifras', () => {
    const t = formatearAviso('gasto_90', { conversacionId: 'c', gasto: { periodo: 'mes', usd: 81.2, topeUsd: 90 } }, null, {
      urlAdmin: URL_ADMIN,
    });
    expect(t).toContain('al 90 %* del tope mensual');
    expect(t).toContain('US$81.20 de US$90.00');
  });

  it('gasto: si un mensaje salta varios umbrales, dice el porcentaje real', () => {
    const t = formatearAviso('gasto_90', { conversacionId: 'c', gasto: { periodo: 'dia', usd: 5.2, topeUsd: 5 } }, null, {
      urlAdmin: URL_ADMIN,
    });
    expect(t).toContain('al 104 %* del tope diario');
  });

  it('cifra bloqueada', () => {
    expect(formatearAviso('cifra_bloqueada', { conversacionId: 'c' }, null, { urlAdmin: URL_ADMIN })).toContain('*Cifra bloqueada*');
  });
});

describe('avisar por Telegram', () => {
  it('programa el envío y no lo espera: el llamador sigue de inmediato', async () => {
    const tareas: Array<() => Promise<void>> = [];
    const enviar = jest.fn(async () => ({ sent: true }));
    const repo = crearRepositorioMemoria();
    const avisar = crearAvisarOmarTelegram({ repo, enviar, programar: (t) => tareas.push(t), urlAdmin: URL_ADMIN });

    avisar('escalado', { conversacionId: 'no-existe', motivo: 'm' });
    expect(enviar).not.toHaveBeenCalled();
    expect(tareas).toHaveLength(1);

    await tareas[0]();
    expect(enviar).toHaveBeenCalledTimes(1);
    expect(enviar.mock.calls[0][0]).toContain('Motivo: m');
  });

  it('si Telegram no acepta, registra solo el motivo; si la base falla, no lanza', async () => {
    const aviso = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const error = jest.spyOn(console, 'error').mockImplementation(() => {});
    const tareas: Array<() => Promise<void>> = [];
    const noEnvia = crearAvisarOmarTelegram({
      repo: crearRepositorioMemoria(),
      enviar: async () => ({ sent: false, reason: 'telegram-no-configurado' }),
      programar: (t) => tareas.push(t),
      urlAdmin: URL_ADMIN,
    });
    noEnvia('cifra_bloqueada', { conversacionId: 'c' });
    await tareas[0]();
    expect(aviso).toHaveBeenCalledWith(expect.stringContaining('telegram-no-configurado'));

    const baseRota = crearAvisarOmarTelegram({
      repo: { buscarPorId: async () => Promise.reject(new TypeError('red')) },
      enviar: async () => ({ sent: true }),
      programar: (t) => tareas.push(t),
      urlAdmin: URL_ADMIN,
    });
    baseRota('escalado', { conversacionId: 'c' });
    await expect(tareas[1]()).resolves.toBeUndefined();
    expect(error).toHaveBeenCalledWith('[bot] aviso escalado falló: TypeError');
    aviso.mockRestore();
    error.mockRestore();
  });
});

describe('cruces de umbral del gasto', () => {
  it('avisa al cruzar el 70 % del día', () => {
    expect(umbralesCruzados({ dia: 3.49, mes: 10 }, 0.02)).toEqual([
      { evento: 'gasto_70', gasto: { periodo: 'dia', usd: 3.51, topeUsd: TOPE_DIARIO_USD } },
    ]);
  });

  it('si un mensaje salta los dos umbrales, va solo el 90 %', () => {
    const r = umbralesCruzados({ dia: 4.6, mes: 62.9 }, 18.2);
    expect(r).toEqual([{ evento: 'gasto_90', gasto: { periodo: 'mes', usd: 81.1, topeUsd: TOPE_MENSUAL_USD } }]);
  });

  it('ya por encima, sin costo o sin cruzar: nada', () => {
    expect(umbralesCruzados({ dia: 3.6, mes: 10 }, 0.1)).toEqual([]);
    expect(umbralesCruzados({ dia: 3.49, mes: 10 }, 0)).toEqual([]);
    expect(umbralesCruzados({ dia: 1, mes: 10 }, 0.1)).toEqual([]);
  });

  it('día y mes a la vez: un aviso por periodo', () => {
    expect(umbralesCruzados({ dia: 4.49, mes: 80.99 }, 0.02).map((c) => `${c.evento}:${c.gasto.periodo}`)).toEqual([
      'gasto_90:dia',
      'gasto_90:mes',
    ]);
  });
});

describe('avisos desde la ruta', () => {
  it('conversación nueva: un solo aviso con el primer mensaje, no en los siguientes', async () => {
    const dep = crearDependencias({ cliente: crearClienteFalso([texto('Hola.'), texto('Claro.')]) });
    const ip = ipNueva();
    await manejarChat(peticion(cuerpoValido('hola, ¿cuánto vale?'), { ip }), dep);
    dep.repo.reloj = (() => {
      const t = Date.now() + 10_000;
      return () => t;
    })();
    await manejarChat(peticion(cuerpoValido('¿y el plazo?'), { ip }), dep);
    expect(dep.avisosDatos.filter((a) => a.evento === 'conversacion_nueva')).toEqual([
      { evento: 'conversacion_nueva', datos: { conversacionId: dep.repo.conversaciones[0].id, primerMensaje: 'hola, ¿cuánto vale?' } },
    ]);
  });

  it('bot apagado: el aviso dice que respondió el respaldo', async () => {
    const dep = crearDependencias({ cliente: crearClienteFalso([]), config: { habilitado: false } });
    await manejarChat(peticion(cuerpoValido('hola'), { ip: ipNueva() }), dep);
    expect(dep.avisosDatos).toEqual([
      { evento: 'conversacion_nueva', datos: expect.objectContaining({ respaldo: 'apagado', primerMensaje: 'hola' }) },
    ]);
  });

  it('tope alcanzado: respaldo y aviso con motivo tope', async () => {
    const dep = crearDependencias({ cliente: crearClienteFalso([]) });
    dep.repo.gastoExtraUsd = TOPE_DIARIO_USD;
    await manejarChat(peticion(cuerpoValido('hola'), { ip: ipNueva() }), dep);
    expect(dep.avisosDatos[0].datos.respaldo).toBe('tope');
  });

  it('el mensaje que cruza el 70 % del día avisa una vez', async () => {
    const dep = crearDependencias({ cliente: crearClienteFalso([texto('Hola.')]) });
    dep.repo.gastoExtraUsd = 0.7 * TOPE_DIARIO_USD - 0.00001;
    await manejarChat(peticion(cuerpoValido('hola'), { ip: ipNueva() }), dep);
    expect(dep.avisos).toEqual(['conversacion_nueva', 'gasto_70']);
    expect(dep.avisosDatos[1].datos.gasto).toEqual(expect.objectContaining({ periodo: 'dia', topeUsd: TOPE_DIARIO_USD }));
  });

  it('dos primeras peticiones a la vez con la misma sesión: un solo aviso de conversación nueva', async () => {
    const dep = crearDependencias({ cliente: crearClienteFalso([texto('Hola.'), texto('Hola.')]) });
    const ip = ipNueva();
    await Promise.all([
      manejarChat(peticion(cuerpoValido('hola'), { ip }), dep),
      manejarChat(peticion(cuerpoValido('hola otra vez'), { ip }), dep),
    ]);
    expect(dep.avisos.filter((e) => e === 'conversacion_nueva')).toHaveLength(1);
  });

  it('el cruce del gasto se decide sobre el total guardado, no sobre la foto previa al turno', async () => {
    const dep = crearDependencias({ cliente: crearClienteFalso([texto('Hola.')]) });
    // Otra conversación gasta 0,01 USD mientras este turno espera al modelo.
    dep.repo.gastoExtraUsd = 0.7 * TOPE_DIARIO_USD - 0.01 - 0.00001;
    const crear = dep.cliente()!.messages.create.bind(dep.cliente()!.messages);
    dep.cliente()!.messages.create = (async (...args: Parameters<typeof crear>) => {
      dep.repo.gastoExtraUsd += 0.01;
      return crear(...args);
    }) as typeof crear;
    await manejarChat(peticion(cuerpoValido('hola'), { ip: ipNueva() }), dep);
    expect(dep.avisos).toContain('gasto_70');
  });

  it('un aviso que lanza no tumba la respuesta', async () => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => {});
    const dep = crearDependencias({ cliente: crearClienteFalso([texto('Hola.')]) });
    dep.avisarOmar = () => {
      throw new Error('telegram caído');
    };
    const r = await manejarChat(peticion(cuerpoValido('hola'), { ip: ipNueva() }), dep);
    expect(r.status).toBe(200);
    expect(await r.text()).toBe('Hola.');
    error.mockRestore();
  });
});

describe('marca de entorno en el aviso de Telegram', () => {
  const datos = { conversacionId: 'conv-1' };
  const base = formatearAviso('contacto_guardado', datos, conversacion(), { urlAdmin: URL_ADMIN });

  it('en producción el texto es el mismo, con o sin entorno explícito', () => {
    expect(formatearAviso('contacto_guardado', datos, conversacion(), { urlAdmin: URL_ADMIN, entorno: 'produccion' })).toBe(base);
    expect(base.startsWith('*Datos capturados*')).toBe(true);
  });

  it('en vista previa y en desarrollo antepone la marca con el corchete escapado para Markdown', () => {
    expect(formatearAviso('contacto_guardado', datos, conversacion(), { urlAdmin: URL_ADMIN, entorno: 'vista-previa' })).toBe(
      `\\[vista previa] ${base}`,
    );
    expect(formatearAviso('contacto_guardado', datos, conversacion(), { urlAdmin: URL_ADMIN, entorno: 'desarrollo' })).toBe(
      `\\[desarrollo] ${base}`,
    );
  });

  it('la cadena exacta que sale hacia Telegram lleva la marca', async () => {
    const enviados: string[] = [];
    const avisar = crearAvisarOmarTelegram({
      repo: { buscarPorId: async () => conversacion() },
      enviar: async (t) => {
        enviados.push(t);
        return { sent: true };
      },
      programar: (tarea) => void tarea(),
      urlAdmin: URL_ADMIN,
      entorno: 'vista-previa',
    });
    await avisar('escalado', { conversacionId: 'conv-1', motivo: 'quiere hablar' });
    await new Promise((r) => setImmediate(r));
    expect(enviados).toHaveLength(1);
    expect(enviados[0].startsWith('\\[vista previa] *Conversación pasada a usted*')).toBe(true);
  });
});

describe('combinarAvisos', () => {
  const datos = { conversacionId: 'conv-1' };

  it('llama a todos los canales con el mismo evento y datos', async () => {
    const a = jest.fn();
    const b = jest.fn();
    await combinarAvisos(a, b)('escalado', datos);
    expect(a).toHaveBeenCalledWith('escalado', datos);
    expect(b).toHaveBeenCalledWith('escalado', datos);
  });

  it('un canal que lanza de forma síncrona no impide el siguiente ni se propaga', async () => {
    const roto: AvisarOmar = () => {
      throw new Error('boom');
    };
    const otro = jest.fn();
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    await expect(Promise.resolve(combinarAvisos(roto, otro)('escalado', datos))).resolves.toBeUndefined();
    expect(otro).toHaveBeenCalledTimes(1);
    jest.restoreAllMocks();
  });

  it('un canal que rechaza su promesa tampoco impide al otro', async () => {
    const roto: AvisarOmar = () => Promise.reject(new Error('boom'));
    const otro = jest.fn();
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    await combinarAvisos(roto, otro)('escalado', datos);
    expect(otro).toHaveBeenCalledTimes(1);
    jest.restoreAllMocks();
  });
});
