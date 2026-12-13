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

describe('guardarLead sobre un lead existente (Supabase)', () => {
  function armar() {
    const tablas: TablasFalsas = {
      leads: [
        {
          id: 'L1',
          name: 'Ana Real',
          email: 'ana@example.com',
          phone: null,
          conversation_id: 'conv-vieja',
          consent_at: '2026-01-01T00:00:00.000Z',
          notes: 'nota previa',
        },
      ],
    };
    return { tablas, repo: crearRepositorioSupabase(crearDbFalsa(tablas)) };
  }

  it('no sobrescribe nombre, consentimiento ni conversación; rellena el vacío y añade la nota', async () => {
    const { tablas, repo } = armar();
    const r = await repo.guardarLead(lead());
    expect(r).toEqual({ id: 'L1', creado: false });
    const f = tablas.leads[0];
    expect(f.name).toBe('Ana Real');
    expect(f.consent_at).toBe('2026-01-01T00:00:00.000Z');
    expect(f.conversation_id).toBe('conv-vieja');
    expect(f.phone).toBe('3001234567');
    expect(f.notes).toBe('nota previa\nnota nueva');
  });

  it('pone consent_at y conversation_id solo si estaban vacíos', async () => {
    const { tablas, repo } = armar();
    Object.assign(tablas.leads[0], { consent_at: null, conversation_id: null, name: null });
    await repo.guardarLead(lead());
    const f = tablas.leads[0];
    expect(f.consent_at).toBe(AHORA);
    expect(f.conversation_id).toBe('conv-nueva');
    expect(f.name).toBe('Nombre Nuevo');
  });
});

describe('guardarLead sobre un lead existente (memoria)', () => {
  it('no sobrescribe nombre ni consentimiento y añade la nota', async () => {
    const repo = crearRepositorioMemoria();
    await repo.guardarLead(lead({ conversacionId: 'c0', nombre: 'Ana Real', consentAt: '2026-01-01T00:00:00.000Z', notas: 'previa', telefono: null }));
    await repo.guardarLead(lead());
    const f = repo.leads[0];
    expect(f.nombre).toBe('Ana Real');
    expect(f.consentAt).toBe('2026-01-01T00:00:00.000Z');
    expect(f.conversacionId).toBe('c0');
    expect(f.telefono).toBe('3001234567');
    expect(f.notas).toBe('previa\nnota nueva');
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
