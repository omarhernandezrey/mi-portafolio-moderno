/**
 * Falla 2 (segunda ronda): las pruebas de Omar desde su sesión del panel gastaban el cupo de 3 conversaciones
 * por IP y llegaban como avisos de clientes reales. Ahora una conversación que empieza con la sesión del dueño
 * se marca de prueba (`is_test`): no cuenta para el cupo de la IP, no avisa (salvo el gasto, que es dinero real)
 * y no crea lead. La sesión la decide el servidor; nada que mande el navegador la activa.
 */
import { AVISO_AUTORIZACION } from '@/data/bot-ventas';
import { soloAvisosDeGasto, type AvisarOmar, type EventoAviso } from '@/lib/bot/avisos';
import { ejecutarHerramienta } from '@/lib/bot/herramientas';
import { TOPE_DIARIO_USD } from '@/lib/bot/limites';
import { manejarChat } from '@/lib/bot/manejador';
import { aConversacion, crearRepositorioSupabase } from '@/lib/bot/repositorio';
import { crearRepositorioMemoria } from '@/lib/bot/repositorioMemoria';
import { crearDetectorDueno, tieneCookieDeSesion } from '@/lib/bot/sesionDueno';

import {
  crearClienteFalso,
  crearContexto,
  crearDependencias,
  cuerpoValido,
  herramienta,
  nuevoTurno,
  peticion,
  texto,
} from '../helpers/bot';

// Nombre real de la cookie de @supabase/ssr; el valor es de mentira.
const COOKIE = 'sb-ozftxfwkhomnbvicjtae-auth-token=base64-falso';
let n = 0;
const ipNueva = () => `198.51.100.${++n}`;
const sesion = (i: number) => `00000000-0000-4000-8000-0000000002${String(i).padStart(2, '0')}`;
const esDueno = async () => true;

describe('tieneCookieDeSesion', () => {
  it.each([
    [COOKIE, true],
    ['tema=oscuro; sb-abc-auth-token=x', true],
    ['sb-abc-auth-token.0=x; sb-abc-auth-token.1=y', true],
    ['sb-abc-auth-token-code-verifier=x', false],
    ['otra=sb-abc-auth-token', false],
    ['', false],
    [null, false],
  ])('%s → %s', (cookie, esperado) => {
    expect(tieneCookieDeSesion(cookie)).toBe(esperado);
  });
});

describe('crearDetectorDueno', () => {
  const con = (cookie?: string) =>
    new Request('https://omarhernandezrey.com/api/bot/chat', { method: 'POST', headers: cookie ? { cookie } : {} });

  it('sin cookie de sesión no pregunta a Supabase: es un visitante', async () => {
    const verificar = jest.fn(async () => true);
    expect(await crearDetectorDueno(verificar)(con())).toBe(false);
    expect(verificar).not.toHaveBeenCalled();
  });

  it('con cookie, decide la verificación del servidor', async () => {
    expect(await crearDetectorDueno(async () => true)(con(COOKIE))).toBe(true);
    expect(await crearDetectorDueno(async () => false)(con(COOKIE))).toBe(false);
  });

  it('si la verificación lanza, es un visitante y no tumba nada', async () => {
    const detector = crearDetectorDueno(async () => {
      throw new Error('auth caída');
    });
    await expect(detector(con(COOKIE))).resolves.toBe(false);
  });

  it('si la verificación tarda más que el plazo, es un visitante', async () => {
    const detector = crearDetectorDueno(() => new Promise<boolean>(() => undefined), 20);
    await expect(detector(con(COOKIE))).resolves.toBe(false);
  });
});

describe('soloAvisosDeGasto', () => {
  it('deja pasar los avisos de gasto y calla los demás', async () => {
    const recibidos: EventoAviso[] = [];
    const base: AvisarOmar = (evento) => void recibidos.push(evento);
    const filtrado = soloAvisosDeGasto(base);
    const todos: EventoAviso[] = ['conversacion_nueva', 'contacto_guardado', 'escalado', 'cifra_bloqueada', 'gasto_70', 'gasto_90'];
    for (const e of todos) await filtrado(e, { conversacionId: 'c' });
    expect(recibidos).toEqual(['gasto_70', 'gasto_90']);
  });
});

describe('manejarChat con la sesión del dueño', () => {
  it('el dueño abre una cuarta conversación desde una IP sin cupo: 200 y queda marcada de prueba', async () => {
    const dep = crearDependencias({ cliente: crearClienteFalso(Array.from({ length: 4 }, () => texto('Hola.'))), esSesionDueno: async (req) => req.headers.has('cookie') });
    const ip = ipNueva();
    for (let i = 0; i < 3; i++) {
      expect((await manejarChat(peticion(cuerpoValido('Hola', { sessionId: sesion(i) }), { ip }), dep)).status).toBe(200);
    }
    expect((await manejarChat(peticion(cuerpoValido('Hola', { sessionId: sesion(3) }), { ip }), dep)).status).toBe(429);
    const r = await manejarChat(peticion(cuerpoValido('Hola', { sessionId: sesion(4) }), { ip, cookie: COOKIE }), dep);
    expect(r.status).toBe(200);
    const prueba = dep.repo.conversaciones.find((c) => c.sessionId === sesion(4));
    expect(prueba?.esPrueba).toBe(true);
    expect(dep.repo.conversaciones.filter((c) => c.esPrueba)).toHaveLength(1);
  });

  it('las conversaciones de prueba no gastan el cupo de la IP para los visitantes', async () => {
    const dep = crearDependencias({ cliente: crearClienteFalso(Array.from({ length: 6 }, () => texto('Hola.'))), esSesionDueno: async (req) => req.headers.has('cookie') });
    const ip = ipNueva();
    for (let i = 0; i < 3; i++) {
      await manejarChat(peticion(cuerpoValido('Hola', { sessionId: sesion(10 + i) }), { ip, cookie: COOKIE }), dep);
    }
    for (let i = 0; i < 3; i++) {
      expect((await manejarChat(peticion(cuerpoValido('Hola', { sessionId: sesion(20 + i) }), { ip }), dep)).status).toBe(200);
    }
    expect(dep.repo.conversaciones.filter((c) => !c.esPrueba)).toHaveLength(3);
  });

  it('solo se pregunta al abrir la conversación, no en cada mensaje', async () => {
    const detector = jest.fn(esDueno);
    let t = Date.parse('2027-01-02T12:00:00.000Z');
    const repo = crearRepositorioMemoria(() => t);
    const dep = crearDependencias({ repo, cliente: crearClienteFalso([texto('Hola.'), texto('Claro.')]), esSesionDueno: detector });
    const ip = ipNueva();
    await manejarChat(peticion(cuerpoValido('Hola'), { ip, cookie: COOKIE }), dep);
    t += 5_000;
    expect((await manejarChat(peticion(cuerpoValido('Quiero una tienda'), { ip, cookie: COOKIE }), dep)).status).toBe(200);
    expect(detector).toHaveBeenCalledTimes(1);
  });

  it('si la detección falla, la conversación es de visitante y el cupo se aplica', async () => {
    const dep = crearDependencias({
      cliente: crearClienteFalso([texto('Hola.')]),
      esSesionDueno: async () => {
        throw new Error('auth caída');
      },
    });
    const r = await manejarChat(peticion(cuerpoValido('Hola'), { ip: ipNueva(), cookie: COOKIE }), dep);
    expect(r.status).toBe(200);
    expect(dep.repo.conversaciones[0].esPrueba).toBeFalsy();
  });

  it('una conversación de prueba no avisa de conversación nueva', async () => {
    const dep = crearDependencias({ cliente: crearClienteFalso([texto('Hola.')]), esSesionDueno: esDueno });
    await manejarChat(peticion(cuerpoValido('hola'), { ip: ipNueva(), cookie: COOKIE }), dep);
    expect(dep.avisos).toEqual([]);
  });

  it('el gasto sí avisa aunque la conversación sea de prueba: es dinero real', async () => {
    const dep = crearDependencias({ cliente: crearClienteFalso([texto('Hola.')]), esSesionDueno: esDueno });
    dep.repo.gastoExtraUsd = 0.7 * TOPE_DIARIO_USD - 0.00001;
    await manejarChat(peticion(cuerpoValido('hola'), { ip: ipNueva(), cookie: COOKIE }), dep);
    expect(dep.avisos).toEqual(['gasto_70']);
  });

  it('escalar en una conversación de prueba no avisa a Omar', async () => {
    const dep = crearDependencias({
      cliente: crearClienteFalso([herramienta('escalar_a_omar', { motivo: 'Pide hablar con una persona' }), texto('Le aviso a Omar.')]),
      esSesionDueno: esDueno,
    });
    await manejarChat(peticion(cuerpoValido('Quiero hablar con Omar'), { ip: ipNueva(), cookie: COOKIE }), dep);
    expect(dep.avisos).toEqual([]);
    expect(dep.repo.conversaciones[0].botStatus).toBe('escalated');
  });

  it('un visitante con la misma petición sí avisa (control)', async () => {
    const dep = crearDependencias({ cliente: crearClienteFalso([texto('Hola.')]) });
    await manejarChat(peticion(cuerpoValido('hola'), { ip: ipNueva(), cookie: COOKIE }), dep);
    expect(dep.avisos).toEqual(['conversacion_nueva']);
  });
});

describe('guardar_contacto en una conversación de prueba', () => {
  it('guarda los datos en la conversación pero no crea lead', async () => {
    const ctx = await crearContexto();
    ctx.conv.esPrueba = true;
    await ctx.repo.guardarMensaje({ conversacionId: ctx.conv.id, role: 'assistant', content: `¿A qué nombre le envío la muestra? ${AVISO_AUTORIZACION}` });
    nuevoTurno(ctx);
    const r = await ejecutarHerramienta('guardar_contacto', { nombre: 'Omar Prueba', celular: '+57 300 123 4567' }, ctx);
    expect(r.esError).toBe(false);
    expect(ctx.repo.leads).toHaveLength(0);
    expect(ctx.repo.conversaciones[0].visitorName).toBe('Omar Prueba');
  });
});

/* ------------------------------------------------------------------ */
/* Repositorio de Supabase: la columna `is_test`                       */
/* ------------------------------------------------------------------ */

type Llamada = [string, ...unknown[]];
interface Resultado {
  data?: unknown;
  error?: { code: string } | null;
  count?: number | null;
}

/** Cliente espía: registra cada cadena de llamadas y responde lo que diga `responder`. */
function dbEspia(responder: (tabla: string, llamadas: Llamada[]) => Resultado) {
  const consultas: { tabla: string; llamadas: Llamada[] }[] = [];
  const db = {
    from(tabla: string) {
      const q = { tabla, llamadas: [] as Llamada[] };
      consultas.push(q);
      const cadena: object = new Proxy(
        {},
        {
          get(_o, prop) {
            if (prop === 'then') {
              const r = { data: null, error: null, count: null, ...responder(tabla, q.llamadas) };
              return (ok: (v: unknown) => unknown, mal: (e: unknown) => unknown) => Promise.resolve(r).then(ok, mal);
            }
            return (...args: unknown[]) => {
              q.llamadas.push([String(prop), ...args]);
              return cadena;
            };
          },
        },
      );
      return cadena;
    },
  };
  return { db: db as unknown as Parameters<typeof crearRepositorioSupabase>[0], consultas };
}

const filaLeida = { id: 'c1', session_id: 's1', variant: 'sales_bot', language: 'es' };
const NUEVA = { sessionId: 's1', idioma: 'es' as const, startPage: '/', referrer: null, device: 'desktop' as const, ipHash: 'h' };
const upsertDe = (c: { llamadas: Llamada[] }) => c.llamadas.find(([m]) => m === 'upsert')?.[1] as Record<string, unknown> | undefined;

describe('repositorio Supabase y la marca de prueba', () => {
  it('aConversacion lee is_test', () => {
    expect(aConversacion({ ...filaLeida, is_test: true }).esPrueba).toBe(true);
    expect(aConversacion({ ...filaLeida, is_test: false }).esPrueba).toBeFalsy();
  });

  it('crear con esPrueba manda is_test: true; sin ella no nombra la columna', async () => {
    const { db, consultas } = dbEspia((_t, ll) => (ll.some(([m]) => m === 'upsert') ? { data: [{ id: 'c1' }] } : { data: filaLeida }));
    const repo = crearRepositorioSupabase(db);
    await repo.crear({ ...NUEVA, esPrueba: true });
    await repo.crear(NUEVA);
    const [conMarca, sinMarca] = consultas.filter((c) => upsertDe(c));
    expect(upsertDe(conMarca)).toMatchObject({ is_test: true });
    expect(upsertDe(sinMarca)).not.toHaveProperty('is_test');
  });

  it('crear: si la columna aún no existe, crea igual sin la marca y lo deja en el registro', async () => {
    const aviso = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { db, consultas } = dbEspia((_t, ll) => {
      const up = ll.find(([m]) => m === 'upsert')?.[1] as Record<string, unknown> | undefined;
      if (up) return 'is_test' in up ? { error: { code: 'PGRST204' } } : { data: [{ id: 'c1' }] };
      return { data: filaLeida };
    });
    const r = await crearRepositorioSupabase(db).crear({ ...NUEVA, esPrueba: true });
    expect(r.creada).toBe(true);
    expect(consultas.filter((c) => upsertDe(c))).toHaveLength(2);
    expect(aviso).toHaveBeenCalledWith(expect.stringContaining('is_test'));
    aviso.mockRestore();
  });

  it('el cupo de la IP cuenta solo conversaciones que no son de prueba', async () => {
    const { db, consultas } = dbEspia(() => ({ count: 2 }));
    expect(await crearRepositorioSupabase(db).contarConversacionesDeIp('h', '2027-01-01T00:00:00.000Z')).toBe(2);
    expect(consultas[0].llamadas).toContainEqual(['eq', 'is_test', false]);
  });

  it('si la columna aún no existe, el cupo cuenta como antes', async () => {
    const aviso = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { db, consultas } = dbEspia((_t, ll) =>
      ll.some(([m, c]) => m === 'eq' && c === 'is_test') ? { error: { code: '42703' } } : { count: 1 },
    );
    expect(await crearRepositorioSupabase(db).contarConversacionesDeIp('h', '2027-01-01T00:00:00.000Z')).toBe(1);
    expect(consultas).toHaveLength(2);
    aviso.mockRestore();
  });
});
