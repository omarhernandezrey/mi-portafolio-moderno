/** Correcciones de la revisión: lead, gasto, uso e historial, sobre Supabase falso y en memoria. */
import { crearRepositorioSupabase, type DatosLead, type RepositorioBot } from '@/lib/bot/repositorio';
import { crearRepositorioMemoria } from '@/lib/bot/repositorioMemoria';
import { nuevaConversacion } from '../helpers/bot';
import { crearDbFalsa, type TablasFalsas } from '../helpers/dbFalsa';

const AHORA = '2026-03-10T15:00:00.000Z';

function lead(parcial: Partial<DatosLead> = {}): DatosLead {
  return {
    conversacionId: 'conv-nueva',
    nombre: 'Nombre Nuevo',
    telefono: '3001234567',
    correo: 'ana@example.com',
    consentAt: AHORA,
    notas: 'nota nueva',
    ...parcial,
  };
}

describe('guardarLead: un lead del robot por conversación (Supabase)', () => {
  const VIEJO = {
    id: 'L1',
    name: 'Ana Vieja',
    email: 'ana@example.com',
    phone: '3000000000',
    conversation_id: 'conv-vieja',
    consent_at: '2026-01-01T00:00:00.000Z',
    notes: 'nota previa',
    source: 'contact_form',
    status: 'contacted',
    // 02:00 UTC del día 3 es todavía el día 2 en Bogotá.
    created_at: '2026-02-03T02:00:00.000Z',
  };

  function armar(leads: Array<Record<string, unknown>> = [{ ...VIEJO }]) {
    const tablas: TablasFalsas = { leads };
    return { tablas, repo: crearRepositorioSupabase(crearDbFalsa(tablas)) };
  }
  const nuevos = (tablas: TablasFalsas) => tablas.leads.filter((l) => l.source === 'sales_bot');

  it('con un lead viejo de otra fuente y el mismo celular nace un lead sales_bot/new y el viejo queda idéntico', async () => {
    const { tablas, repo } = armar();
    const copia = structuredClone(tablas.leads[0]);
    const r = await repo.guardarLead(lead({ correo: null, telefono: '3000000000' }));
    expect(r.creado).toBe(true);
    expect(r.id).not.toBe('L1');
    expect(tablas.leads[0]).toEqual(copia);
    const [nuevo] = nuevos(tablas);
    expect(nuevo).toMatchObject({
      id: r.id,
      source: 'sales_bot',
      status: 'new',
      conversation_id: 'conv-nueva',
      phone: '3000000000',
    });
    expect(nuevo.notes).toBe('nota nueva\nContacto recurrente: ya había 1 lead(s) con este correo o celular (el más reciente, del 2026-02-02).');
  });

  // La nota es un adorno: una fecha que no se entiende no puede impedir que el contacto se guarde.
  it('si la fecha del lead previo no se puede interpretar, el lead nace igual y la nota va sin fecha', async () => {
    const { tablas, repo } = armar([{ ...VIEJO, created_at: 'no-es-una-fecha' }]);
    const r = await repo.guardarLead(lead({ correo: null, telefono: '3000000000' }));
    expect(r.creado).toBe(true);
    expect(nuevos(tablas)[0].notes).toBe('nota nueva\nContacto recurrente: ya había 1 lead(s) con este correo o celular.');
  });

  it('sin coincidencias previas: lead nuevo sin la línea de contacto recurrente', async () => {
    const { tablas, repo } = armar([]);
    const r = await repo.guardarLead(lead());
    expect(r.creado).toBe(true);
    expect(nuevos(tablas)[0].notes).toBe('nota nueva');
  });

  it('el correo coincide aunque cambie la capitalización', async () => {
    const { tablas, repo } = armar();
    await repo.guardarLead(lead({ correo: 'ANA@Example.COM', telefono: null }));
    expect(nuevos(tablas)[0].notes).toContain('ya había 1 lead(s)');
  });

  it('un lead que coincide por correo y por celular cuenta una sola vez', async () => {
    const { tablas, repo } = armar();
    await repo.guardarLead(lead({ correo: 'ana@example.com', telefono: '3000000000' }));
    expect(nuevos(tablas)[0].notes).toContain('ya había 1 lead(s)');
  });

  it('cuenta leads distintos y toma la fecha del más reciente', async () => {
    const { tablas, repo } = armar([
      { ...VIEJO },
      { ...VIEJO, id: 'L2', email: 'otro@example.com', created_at: '2026-03-01T15:00:00.000Z' },
    ]);
    await repo.guardarLead(lead({ correo: 'ana@example.com', telefono: '3000000000' }));
    expect(nuevos(tablas)[0].notes).toContain('ya había 2 lead(s) con este correo o celular (el más reciente, del 2026-03-01).');
  });

  it('los comodines del correo no coinciden con otros leads', async () => {
    const { tablas, repo } = armar();
    await repo.guardarLead(lead({ correo: '%@example.com', telefono: null }));
    expect(nuevos(tablas)[0].notes).toBe('nota nueva');
  });

  it('si algún criterio llega al tope de 50 escribe «al menos N»', async () => {
    const muchos = Array.from({ length: 60 }, (_, i) => ({
      ...VIEJO,
      id: `M${i}`,
      email: null,
      created_at: new Date(Date.parse('2026-02-03T12:00:00.000Z') + i * 1000).toISOString(),
    }));
    const { tablas, repo } = armar(muchos);
    await repo.guardarLead(lead({ correo: null, telefono: '3000000000' }));
    expect(nuevos(tablas)[0].notes).toContain('ya había al menos 50 lead(s)');
  });

  it('una segunda llamada en la misma conversación actualiza el mismo lead y no lo duplica', async () => {
    const { tablas, repo } = armar([]);
    const primero = await repo.guardarLead(lead({ telefono: '3000000001', servicio: 'Web', presupuesto: '$1' }));
    // Omar ya lo gestionó: ni el estado ni el consentimiento cambian.
    tablas.leads[0].status = 'contacted';
    const antes = { created_at: tablas.leads[0].created_at, consent_at: tablas.leads[0].consent_at };
    const segundo = await repo.guardarLead(
      lead({ telefono: '3000000002', correo: null, nombre: null, servicio: null, consentAt: '2030-01-01T00:00:00.000Z', notas: 'nota nueva\notra' }),
    );
    expect(segundo).toEqual({ id: primero.id, creado: false });
    expect(nuevos(tablas)).toHaveLength(1);
    const f = tablas.leads[0];
    expect(f.phone).toBe('3000000002');
    expect(f.email).toBe('ana@example.com');
    expect(f.name).toBe('Nombre Nuevo');
    expect(f.service_requested).toBe('Web');
    expect(f.status).toBe('contacted');
    expect(f.source).toBe('sales_bot');
    expect(f.created_at).toBe(antes.created_at);
    expect(f.consent_at).toBe(antes.consent_at);
    expect(f.notes).toBe('nota nueva\nnota nueva\notra');
  });

  it('no repite la nota idéntica y rellena consent_at solo si estaba vacío', async () => {
    const { tablas, repo } = armar([]);
    await repo.guardarLead(lead({ consentAt: null }));
    await repo.guardarLead(lead({ consentAt: AHORA }));
    expect(tablas.leads).toHaveLength(1);
    expect(tablas.leads[0].consent_at).toBe(AHORA);
    expect(tablas.leads[0].notes).toBe('nota nueva');
  });

  it('un lead viejo de otra fuente con la misma conversación no cuenta como el de la conversación', async () => {
    const { tablas, repo } = armar([{ ...VIEJO, conversation_id: 'conv-nueva', email: null, phone: null }]);
    const r = await repo.guardarLead(lead({ correo: null, telefono: null }));
    expect(r.creado).toBe(true);
    expect(nuevos(tablas)).toHaveLength(1);
  });

  it('con más de un lead de la conversación, actualiza el más antiguo', async () => {
    const base = { ...VIEJO, source: 'sales_bot', conversation_id: 'conv-nueva', email: null, phone: null };
    const { repo } = armar([
      { ...base, id: 'B2', created_at: '2026-02-05T00:00:00.000Z' },
      { ...base, id: 'B1', created_at: '2026-02-04T00:00:00.000Z' },
    ]);
    const r = await repo.guardarLead(lead({ correo: null, telefono: null }));
    expect(r).toEqual({ id: 'B1', creado: false });
  });
});

describe('guardarLead: un lead del robot por conversación (memoria)', () => {
  it('una conversación nueva con el mismo celular crea otro lead y marca el contacto recurrente', async () => {
    const repo = crearRepositorioMemoria();
    await repo.guardarLead(lead({ conversacionId: 'c0', telefono: '3000000000', correo: null, notas: 'previa' }));
    const copia = structuredClone(repo.leads[0]);
    const r = await repo.guardarLead(lead({ conversacionId: 'c1', telefono: '3000000000', correo: null }));
    expect(r.creado).toBe(true);
    expect(repo.leads).toHaveLength(2);
    expect(repo.leads[0]).toEqual(copia);
    expect(repo.leads[1].notas).toMatch(/^nota nueva\nContacto recurrente: ya había 1 lead\(s\) con este correo o celular \(el más reciente, del \d{4}-\d{2}-\d{2}\)\.$/);
  });

  it('el correo coincide sin distinguir mayúsculas y cuenta una sola vez aunque coincida también el celular', async () => {
    const repo = crearRepositorioMemoria();
    await repo.guardarLead(lead({ conversacionId: 'c0', correo: 'Ana@Example.com', telefono: '3000000000' }));
    await repo.guardarLead(lead({ conversacionId: 'c1', correo: 'ana@example.com', telefono: '3000000000' }));
    expect(repo.leads[1].notas).toContain('ya había 1 lead(s)');
  });

  it('sin coincidencias, sin la línea de recurrente', async () => {
    const repo = crearRepositorioMemoria();
    await repo.guardarLead(lead({ conversacionId: 'c0', correo: 'otra@example.com', telefono: '3000000009' }));
    await repo.guardarLead(lead({ conversacionId: 'c1', telefono: '3000000001' }));
    expect(repo.leads[1].notas).toBe('nota nueva');
  });

  it('una segunda llamada de la misma conversación actualiza el lead y no lo duplica', async () => {
    const repo = crearRepositorioMemoria();
    const a = await repo.guardarLead(lead({ telefono: '3000000001', servicio: 'Web' }));
    const b = await repo.guardarLead(lead({ telefono: '3000000002', nombre: null, consentAt: '2030-01-01T00:00:00.000Z', notas: 'otra', servicio: null }));
    expect(b).toEqual({ id: a.id, creado: false });
    expect(repo.leads).toHaveLength(1);
    const f = repo.leads[0];
    expect(f.telefono).toBe('3000000002');
    expect(f.nombre).toBe('Nombre Nuevo');
    expect(f.servicio).toBe('Web');
    expect(f.consentAt).toBe(AHORA);
    expect(f.notas).toBe('nota nueva\notra');
  });
});

describe('gastoUsdDesde (Supabase)', () => {
  const filas = (n: number) =>
    Array.from({ length: n }, (_, i) => ({
      id: `m${i}`,
      role: 'assistant',
      cost_usd: 0.001,
      created_at: new Date(Date.parse(AHORA) + i).toISOString(),
    }));

  it('suma bajo el tope de páginas', async () => {
    const repo = crearRepositorioSupabase(crearDbFalsa({ messages: filas(2500) }));
    expect(await repo.gastoUsdDesde(AHORA)).toBeCloseTo(2.5, 6);
  });

  it('falla cerrado (Infinity) si llega al tope de 10 páginas', async () => {
    const repo = crearRepositorioSupabase(crearDbFalsa({ messages: filas(10_500) }));
    expect(await repo.gastoUsdDesde(AHORA)).toBe(Infinity);
  });

  it('con exactamente 10 páginas llenas y una vacía no se pasa de largo', async () => {
    const repo = crearRepositorioSupabase(crearDbFalsa({ messages: filas(10_000) }));
    expect(await repo.gastoUsdDesde(AHORA)).toBe(Infinity);
  });
});

describe.each([
  ['Supabase', async () => {
    const tablas: TablasFalsas = {
      conversations: [{ id: 'C1', tokens_in: 0, tokens_out: 0, cost_usd: 0 }],
      messages: [],
    };
    return { repo: crearRepositorioSupabase(crearDbFalsa(tablas)) as RepositorioBot, id: 'C1', leer: () => tablas.conversations[0] };
  }],
  ['memoria', async () => {
    const mem = crearRepositorioMemoria();
    const conv = await nuevaConversacion(mem);
    return {
      repo: mem as RepositorioBot,
      id: conv.id,
      leer: () => ({ tokens_in: mem.conversaciones[0].tokensIn, tokens_out: mem.conversaciones[0].tokensOut, cost_usd: mem.conversaciones[0].costUsd }),
    };
  }],
])('sumarUso y historial (%s)', (_n, armar) => {
  it('sumarUso recalcula desde los mensajes: dos turnos solapados dejan el total correcto', async () => {
    const { repo, id, leer } = await armar();
    await repo.guardarMensaje({ conversacionId: id, role: 'user', content: 'hola' });
    await repo.guardarMensaje({ conversacionId: id, role: 'assistant', content: 'a', tokensIn: 100, tokensOut: 10, costUsd: 0.01 });
    await repo.guardarMensaje({ conversacionId: id, role: 'user', content: 'b' });
    await repo.guardarMensaje({ conversacionId: id, role: 'assistant', content: 'c', tokensIn: 200, tokensOut: 20, costUsd: 0.02 });
    // Ambos turnos llaman sumarUso con su propio parcial, en cualquier orden.
    await Promise.all([
      repo.sumarUso(id, { tokensIn: 200, tokensOut: 20, costUsd: 0.02 }),
      repo.sumarUso(id, { tokensIn: 100, tokensOut: 10, costUsd: 0.01 }),
    ]);
    const c = leer();
    expect(c.tokens_in).toBe(300);
    expect(c.tokens_out).toBe(30);
    expect(c.cost_usd).toBeCloseTo(0.03, 6);
    // Repetir no duplica.
    await repo.sumarUso(id, { tokensIn: 100, tokensOut: 10, costUsd: 0.01 });
    expect(leer().tokens_in).toBe(300);
  });

  it('historial: con 20 mensajes que empiezan en assistant, el primero es user y no hay roles repetidos', async () => {
    const { repo, id } = await armar();
    for (let i = 0; i < 20; i++) {
      await repo.guardarMensaje({ conversacionId: id, role: i % 2 === 0 ? 'assistant' : 'user', content: `m${i}` });
    }
    const h = await repo.historial(id, 20);
    expect(h[0].role).toBe('user');
    for (let i = 1; i < h.length; i++) expect(h[i].role).not.toBe(h[i - 1].role);
    expect(h.at(-1)?.content).toBe('m19');
  });

  it('historial: fusiona mensajes consecutivos del mismo rol', async () => {
    const { repo, id } = await armar();
    await repo.guardarMensaje({ conversacionId: id, role: 'user', content: 'uno' });
    await repo.guardarMensaje({ conversacionId: id, role: 'user', content: 'dos' });
    await repo.guardarMensaje({ conversacionId: id, role: 'assistant', content: 'resp' });
    const h = await repo.historial(id, 20);
    expect(h).toEqual([
      { role: 'user', content: 'uno\n\ndos' },
      { role: 'assistant', content: 'resp' },
    ]);
  });
});

describe('guardarLead: una cotización posterior no reemplaza servicio ni presupuesto (falla 10)', () => {
  const primero = () => lead({ servicio: 'Página de una vista', presupuesto: '$249.000 COP', notas: 'Servicio cotizado: Página de una vista.' });
  const posterior = () => lead({ servicio: 'Tienda en línea', presupuesto: '$990.000 COP', notas: 'Servicio cotizado: Tienda en línea.' });

  it('Supabase: conserva servicio y presupuesto, actualiza el contacto y anota la cotización', async () => {
    const tablas: TablasFalsas = { leads: [] };
    const repo = crearRepositorioSupabase(crearDbFalsa(tablas));
    await repo.guardarLead(primero());
    const r = await repo.guardarLead({ ...posterior(), telefono: '3009999999' });
    expect(r.creado).toBe(false);
    const f = tablas.leads[0];
    expect(f.service_requested).toBe('Página de una vista');
    expect(f.budget).toBe('$249.000 COP');
    expect(f.phone).toBe('3009999999');
    expect(String(f.notes)).toContain('Cotización posterior: Tienda en línea, $990.000 COP');
  });

  it('Supabase: repetir la misma cotización posterior no duplica la nota', async () => {
    const tablas: TablasFalsas = { leads: [] };
    const repo = crearRepositorioSupabase(crearDbFalsa(tablas));
    await repo.guardarLead(primero());
    await repo.guardarLead(posterior());
    await repo.guardarLead(posterior());
    expect(String(tablas.leads[0].notes).match(/Cotización posterior/g)).toHaveLength(1);
  });

  it('Supabase: misma cotización de siempre no añade nota; un lead sin servicio sí lo recibe', async () => {
    const tablas: TablasFalsas = { leads: [] };
    const repo = crearRepositorioSupabase(crearDbFalsa(tablas));
    await repo.guardarLead(lead({ servicio: null, presupuesto: null }));
    await repo.guardarLead(primero());
    expect(tablas.leads[0].service_requested).toBe('Página de una vista');
    expect(tablas.leads[0].budget).toBe('$249.000 COP');
    await repo.guardarLead(primero());
    expect(String(tablas.leads[0].notes)).not.toContain('Cotización posterior');
  });

  it('memoria: se comporta igual', async () => {
    const repo = crearRepositorioMemoria();
    await repo.guardarLead(primero());
    await repo.guardarLead({ ...posterior(), telefono: '3009999999' });
    const l = repo.leads[0];
    expect(l.servicio).toBe('Página de una vista');
    expect(l.presupuesto).toBe('$249.000 COP');
    expect(l.telefono).toBe('3009999999');
    expect(l.notas).toContain('Cotización posterior: Tienda en línea, $990.000 COP');
    await repo.guardarLead(posterior());
    expect(l.notas.match(/Cotización posterior/g)).toHaveLength(1);
  });

  it('memoria: un lead sin servicio recibe el primero sin nota', async () => {
    const repo = crearRepositorioMemoria();
    await repo.guardarLead(lead({ servicio: null, presupuesto: null }));
    await repo.guardarLead(primero());
    expect(repo.leads[0].servicio).toBe('Página de una vista');
    expect(repo.leads[0].notas).not.toContain('Cotización posterior');
  });
});
