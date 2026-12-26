/** Composición pura de los avisos del panel: sin red, sin base, sin reloj. */
import {
  MAX_AVISOS_PANEL,
  avisosNuevos,
  componerAvisosPanel,
  contadoresDeMenu,
  esAvisosPanel,
  etiquetaCampana,
  textoAvisoEmergente,
  type AvisoPanel,
  type AvisosPanel,
  type ConversacionSinLeer,
  type DatosAvisos,
  type LeadNuevo,
} from '@/lib/admin/avisosPanel';

const ID_A = '11111111-1111-4111-8111-111111111111';
const ID_B = '22222222-2222-4222-8222-222222222222';
const ID_C = '33333333-3333-4333-8333-333333333333';

const conv = (extra: Partial<ConversacionSinLeer> = {}): ConversacionSinLeer => ({
  id: ID_A,
  botStatus: 'open',
  visitorName: 'Cliente Uno',
  ultimaActividad: '2026-03-03T10:00:00.000Z',
  ...extra,
});
const lead = (extra: Partial<LeadNuevo> = {}): LeadNuevo => ({
  id: ID_B,
  name: 'Cliente Dos',
  source: 'contact_form',
  createdAt: '2026-03-02T10:00:00.000Z',
  ...extra,
});
const datos = (extra: Partial<DatosAvisos> = {}): DatosAvisos => ({
  bot: { sinLeer: 0, recientes: [] },
  leads: { nuevosOtrasFuentes: 0, nuevosVisibles: 0, recientes: [] },
  ...extra,
});
const aviso = (clave: string, fecha: string | null): AvisoPanel => ({
  clave,
  tipo: 'lead_nuevo',
  titulo: 'Lead nuevo',
  detalle: 'x',
  fecha,
  href: '/admin/leads/x',
});
const panel = (avisos: AvisoPanel[], hayMas = false): AvisosPanel => ({
  total: avisos.length,
  conversacionesSinLeer: null,
  leadsNuevos: avisos.length,
  avisos,
  hayMas,
});

describe('componerAvisosPanel: conversaciones y leads', () => {
  it('conversación con datos de contacto', () => {
    const r = componerAvisosPanel(datos({ bot: { sinLeer: 1, recientes: [conv({ botStatus: 'with_contact' })] } }));
    expect(r.avisos[0]).toEqual({
      clave: `bot:${ID_A}:with_contact`,
      tipo: 'bot_contacto',
      titulo: 'Dejó sus datos',
      detalle: 'Cliente Uno',
      fecha: '2026-03-03T10:00:00.000Z',
      href: `/admin/bot/${ID_A}`,
    });
  });

  it('conversación escalada', () => {
    const r = componerAvisosPanel(datos({ bot: { sinLeer: 1, recientes: [conv({ botStatus: 'escalated' })] } }));
    expect(r.avisos[0]).toMatchObject({ tipo: 'bot_escalado', titulo: 'Pide hablar con usted' });
  });

  it.each(['open', 'closed', 'estado_raro'])('estado %s es una conversación sin leer', (botStatus) => {
    const r = componerAvisosPanel(datos({ bot: { sinLeer: 1, recientes: [conv({ botStatus })] } }));
    expect(r.avisos[0]).toMatchObject({ tipo: 'bot_sin_leer', titulo: 'Conversación sin leer', clave: `bot:${ID_A}:${botStatus}` });
  });

  it('nombre ausente o solo espacios: «Sin nombre»; con espacios sobrantes se recorta', () => {
    const detalle = (visitorName: string | null) =>
      componerAvisosPanel(datos({ bot: { sinLeer: 1, recientes: [conv({ visitorName })] } })).avisos[0].detalle;
    expect(detalle(null)).toBe('Sin nombre');
    expect(detalle('   ')).toBe('Sin nombre');
    expect(detalle('  Cliente Uno  ')).toBe('Cliente Uno');
  });

  it('lead nuevo: nombre y origen; sin nombre, «Sin identificar»; sin origen, «Sin dato»', () => {
    const una = (l: Partial<LeadNuevo>) =>
      componerAvisosPanel(datos({ leads: { nuevosOtrasFuentes: 1, nuevosVisibles: 1, recientes: [lead(l)] } })).avisos[0];
    expect(una({})).toEqual({
      clave: `lead:${ID_B}`,
      tipo: 'lead_nuevo',
      titulo: 'Lead nuevo',
      detalle: 'Cliente Dos · Formulario',
      fecha: '2026-03-02T10:00:00.000Z',
      href: `/admin/leads/${ID_B}`,
    });
    expect(una({ name: null, source: null }).detalle).toBe('Sin identificar · Sin dato');
    expect(una({ name: '  ' }).detalle).toBe('Sin identificar · Formulario');
  });
});

describe('componerAvisosPanel: orden, recorte y conteos', () => {
  it('mezcla por fecha descendente, fecha nula o ilegible al final, desempate por clave', () => {
    const r = componerAvisosPanel(
      datos({
        bot: {
          sinLeer: 3,
          recientes: [
            conv({ id: ID_A, ultimaActividad: null }),
            conv({ id: ID_C, ultimaActividad: '2026-03-05T10:00:00.000Z' }),
            conv({ id: ID_B, ultimaActividad: 'no es fecha' }),
          ],
        },
        leads: {
          nuevosOtrasFuentes: 3,
          nuevosVisibles: 3,
          recientes: [
            lead({ id: 'l2', createdAt: '2026-03-05T10:00:00.000Z' }),
            lead({ id: 'l1', createdAt: '2026-03-06T10:00:00.000Z' }),
            lead({ id: 'l3', createdAt: '2026-03-01T10:00:00.000Z' }),
          ],
        },
      }),
    );
    expect(r.avisos.map((a) => a.clave)).toEqual([
      'lead:l1',
      // misma fecha: gana la clave menor («bot:» antes que «lead:»)
      `bot:${ID_C}:open`,
      'lead:l2',
      'lead:l3',
      `bot:${ID_A}:open`,
      `bot:${ID_B}:open`,
    ]);
  });

  it('recorta a 8 sin tocar el total y marca hayMas', () => {
    const leads = Array.from({ length: 11 }, (_, i) =>
      lead({ id: `l${String(i).padStart(2, '0')}`, createdAt: new Date(Date.UTC(2026, 2, 1, i)).toISOString() }),
    );
    const r = componerAvisosPanel(datos({ leads: { nuevosOtrasFuentes: 11, nuevosVisibles: 11, recientes: leads } }));
    expect(r.avisos).toHaveLength(MAX_AVISOS_PANEL);
    expect(r.avisos[0].clave).toBe('lead:l10');
    expect(r.total).toBe(11);
    expect(r.hayMas).toBe(true);
  });

  it('un tope con sentido se respeta; uno raro (0, negativo, NaN, decimal) usa el máximo', () => {
    const leads = Array.from({ length: 10 }, (_, i) => lead({ id: `l${i}` }));
    const d = datos({ leads: { nuevosOtrasFuentes: 10, nuevosVisibles: 10, recientes: leads } });
    expect(componerAvisosPanel(d, 3).avisos).toHaveLength(3);
    for (const raro of [0, -2, Number.NaN, 2.5, Number.POSITIVE_INFINITY]) {
      expect(componerAvisosPanel(d, raro).avisos).toHaveLength(MAX_AVISOS_PANEL);
    }
  });

  it('sin recorte ni pendientes ocultos, hayMas es false', () => {
    const r = componerAvisosPanel(datos({ leads: { nuevosOtrasFuentes: 1, nuevosVisibles: 1, recientes: [lead()] } }));
    expect(r.hayMas).toBe(false);
  });

  it('bot nulo: sin conversaciones, conversacionesSinLeer nulo y total solo de leads', () => {
    const r = componerAvisosPanel({ bot: null, leads: { nuevosOtrasFuentes: 2, nuevosVisibles: 2, recientes: [lead()] } });
    expect(r.conversacionesSinLeer).toBeNull();
    expect(r.total).toBe(2);
    expect(r.avisos.every((a) => a.tipo === 'lead_nuevo')).toBe(true);
  });

  it('un lead del robot nunca suma al total: leadsNuevos sigue a los visibles, total a los de otras fuentes', () => {
    const r = componerAvisosPanel(
      datos({ bot: { sinLeer: 2, recientes: [] }, leads: { nuevosOtrasFuentes: 1, nuevosVisibles: 4, recientes: [] } }),
    );
    expect(r.leadsNuevos).toBe(4);
    expect(r.conversacionesSinLeer).toBe(2);
    expect(r.total).toBe(3);
  });

  it('los conteos raros se vuelven 0', () => {
    const r = componerAvisosPanel({
      bot: { sinLeer: -3, recientes: [] },
      leads: { nuevosOtrasFuentes: Number.NaN, nuevosVisibles: -1, recientes: [] },
    });
    expect(r).toMatchObject({ total: 0, conversacionesSinLeer: 0, leadsNuevos: 0 });
  });

  it('no muta la entrada', () => {
    const d = datos({
      bot: { sinLeer: 1, recientes: [conv()] },
      leads: { nuevosOtrasFuentes: 1, nuevosVisibles: 1, recientes: [lead()] },
    });
    const copia = JSON.parse(JSON.stringify(d));
    componerAvisosPanel(d);
    expect(JSON.parse(JSON.stringify(d))).toEqual(copia);
  });
});

describe('avisosNuevos', () => {
  it('la primera carga nunca anuncia', () => {
    expect(avisosNuevos(null, panel([aviso('a', '2026-03-01T00:00:00.000Z')]))).toEqual([]);
  });

  it('con la lista previa completa, una clave nueva se anuncia (en el orden de actual)', () => {
    const previo = panel([aviso('a', '2026-03-01T00:00:00.000Z')]);
    const actual = panel([aviso('c', '2026-03-03T00:00:00.000Z'), aviso('b', '2026-03-02T00:00:00.000Z'), previo.avisos[0]]);
    expect(avisosNuevos(previo, actual).map((a) => a.clave)).toEqual(['c', 'b']);
  });

  it('una conversación que cambia de estado (clave distinta) se anuncia', () => {
    const previo = panel([aviso(`bot:${ID_A}:open`, '2026-03-01T00:00:00.000Z')]);
    const actual = panel([aviso(`bot:${ID_A}:escalated`, '2026-03-02T00:00:00.000Z')]);
    expect(avisosNuevos(previo, actual).map((a) => a.clave)).toEqual([`bot:${ID_A}:escalated`]);
  });

  it('sin cambios no anuncia nada', () => {
    const previo = panel([aviso('a', '2026-03-01T00:00:00.000Z')]);
    expect(avisosNuevos(previo, previo)).toEqual([]);
  });

  describe('con la lista previa recortada (hayMas)', () => {
    const previo = panel([aviso('a', '2026-03-05T00:00:00.000Z'), aviso('b', '2026-03-04T00:00:00.000Z')], true);

    it('un aviso viejo que sube a la vista porque se leyó otro no es una novedad', () => {
      const actual = panel([aviso('b', '2026-03-04T00:00:00.000Z'), aviso('viejo', '2026-03-01T00:00:00.000Z')], true);
      expect(avisosNuevos(previo, actual)).toEqual([]);
    });

    it('uno estrictamente posterior al más reciente de la lista previa sí se anuncia', () => {
      const actual = panel([aviso('nuevo', '2026-03-06T00:00:00.000Z'), ...previo.avisos], true);
      expect(avisosNuevos(previo, actual).map((a) => a.clave)).toEqual(['nuevo']);
    });

    it('con la misma fecha que el más reciente no es posterior', () => {
      const actual = panel([aviso('empate', '2026-03-05T00:00:00.000Z'), ...previo.avisos], true);
      expect(avisosNuevos(previo, actual)).toEqual([]);
    });

    it('una fecha nula nunca cuenta como posterior', () => {
      const actual = panel([aviso('sin_fecha', null), ...previo.avisos], true);
      expect(avisosNuevos(previo, actual)).toEqual([]);
    });
  });
});

describe('textoAvisoEmergente', () => {
  it('vacío es null; uno es «título: detalle»; varios es el conteo', () => {
    expect(textoAvisoEmergente([])).toBeNull();
    expect(textoAvisoEmergente([{ ...aviso('a', null), titulo: 'Dejó sus datos', detalle: 'Cliente Uno' }])).toBe(
      'Dejó sus datos: Cliente Uno',
    );
    expect(textoAvisoEmergente([aviso('a', null), aviso('b', null), aviso('c', null)])).toBe('3 avisos nuevos');
  });
});

describe('contadoresDeMenu', () => {
  const con = (conversacionesSinLeer: number | null, leadsNuevos: number): AvisosPanel => ({
    total: 0,
    conversacionesSinLeer,
    leadsNuevos,
    avisos: [],
    hayMas: false,
  });

  it('singular', () => {
    expect(contadoresDeMenu(con(1, 1))).toEqual({
      '/admin/bot': { cuenta: 1, etiqueta: '1 conversación sin leer' },
      '/admin/leads': { cuenta: 1, etiqueta: '1 lead nuevo' },
    });
  });

  it('plural', () => {
    expect(contadoresDeMenu(con(3, 5))).toEqual({
      '/admin/bot': { cuenta: 3, etiqueta: '3 conversaciones sin leer' },
      '/admin/leads': { cuenta: 5, etiqueta: '5 leads nuevos' },
    });
  });

  it('omite lo que es 0 y lo que el rol no ve (null)', () => {
    expect(contadoresDeMenu(con(0, 2))).toEqual({ '/admin/leads': { cuenta: 2, etiqueta: '2 leads nuevos' } });
    expect(contadoresDeMenu(con(null, 0))).toEqual({});
  });

  it('sin respuesta todavía (null) no hay contadores', () => {
    expect(contadoresDeMenu(null)).toEqual({});
  });
});

describe('etiquetaCampana', () => {
  it('sin datos o sin pendientes: «Avisos»; con pendientes, singular y plural', () => {
    const con = (total: number): AvisosPanel => ({ ...panel([]), total });
    expect(etiquetaCampana(null)).toBe('Avisos');
    expect(etiquetaCampana(con(0))).toBe('Avisos');
    expect(etiquetaCampana(con(1))).toBe('Avisos: 1 pendiente');
    expect(etiquetaCampana(con(7))).toBe('Avisos: 7 pendientes');
  });
});

describe('esAvisosPanel', () => {
  const valido = () =>
    componerAvisosPanel(
      datos({
        bot: { sinLeer: 1, recientes: [conv({ botStatus: 'escalated' })] },
        leads: { nuevosOtrasFuentes: 1, nuevosVisibles: 1, recientes: [lead()] },
      }),
    );
  const con = (cambios: Record<string, unknown>) => ({ ...valido(), ...cambios });
  const conAviso = (cambios: Record<string, unknown>) => con({ avisos: [{ ...valido().avisos[0], ...cambios }] });

  it('acepta la salida de componerAvisosPanel (con y sin robot)', () => {
    expect(esAvisosPanel(valido())).toBe(true);
    expect(esAvisosPanel(componerAvisosPanel({ bot: null, leads: { nuevosOtrasFuentes: 0, nuevosVisibles: 0, recientes: [] } }))).toBe(true);
  });

  it('rechaza lo que no es un objeto', () => {
    for (const v of [null, undefined, [], 'texto', 3]) expect(esAvisosPanel(v)).toBe(false);
  });

  it('rechaza si falta un campo', () => {
    for (const campo of ['total', 'conversacionesSinLeer', 'leadsNuevos', 'avisos', 'hayMas']) {
      const resto = { ...(valido() as unknown as Record<string, unknown>) };
      delete resto[campo];
      expect(esAvisosPanel(resto)).toBe(false);
    }
  });

  it('rechaza conteos negativos, no finitos o de otro tipo', () => {
    expect(esAvisosPanel(con({ total: -1 }))).toBe(false);
    expect(esAvisosPanel(con({ leadsNuevos: Number.NaN }))).toBe(false);
    expect(esAvisosPanel(con({ conversacionesSinLeer: -2 }))).toBe(false);
    expect(esAvisosPanel(con({ conversacionesSinLeer: '3' }))).toBe(false);
    expect(esAvisosPanel(con({ hayMas: 'no' }))).toBe(false);
  });

  it('rechaza un aviso con tipo desconocido o campos mal tipados', () => {
    expect(esAvisosPanel(conAviso({ tipo: 'otro' }))).toBe(false);
    expect(esAvisosPanel(conAviso({ titulo: 3 }))).toBe(false);
    expect(esAvisosPanel(conAviso({ fecha: 12 }))).toBe(false);
    expect(esAvisosPanel(conAviso({ fecha: null }))).toBe(true);
    expect(esAvisosPanel(con({ avisos: [null] }))).toBe(false);
  });

  it.each(['https://ejemplo.com/admin/x', '//host/admin/x', 'javascript:alert(1)', '/otra/ruta', '/administrador', ''])(
    'rechaza un href que no es del panel: %s',
    (href) => {
      expect(esAvisosPanel(conAviso({ href }))).toBe(false);
    },
  );
});
