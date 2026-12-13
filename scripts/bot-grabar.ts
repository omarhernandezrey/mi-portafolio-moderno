/**
 * Graba respuestas REALES de Claude Haiku para las entradas de visitante de
 * las conversaciones de prueba (9.14) y las guarda en
 * `__tests__/fixtures/bot/grabadas/`. Sirve para revisar a ojo cómo responde el
 * modelo de verdad (filas 8, 11, 15, 17 y 18 solo significan algo así).
 *
 *   BOT_ULTIMOS_PRECIOS='{"landing":211000,"landingPremium":433000,"corporativo":611000,"ecommerce":877000}' \
 *   ANTHROPIC_API_KEY=... npm run bot:grabar
 *
 * Reglas:
 *  - Exige un BOT_ULTIMOS_PRECIOS SINTÉTICO en el entorno. Si es igual al de
 *    `.env.local` (el real), se niega a correr: el repo es público y lo grabado
 *    se versiona.
 *  - ANTHROPIC_API_KEY sale del entorno o, si falta, de `.env.local`.
 *  - Imprime solo conteos de tokens y costo; nunca la clave ni los precios.
 *  - Gasta dinero real (centavos). La fila 19 no se graba: no usa el modelo.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { leerUltimosPrecios } from '../src/lib/bot/negociacion';
import { MODELO_BOT, costoUsd, crearClienteAnthropic, type ClienteModelo, type RespuestaModelo } from '../src/lib/bot/modelo';
import { crearRepositorioMemoria } from '../src/lib/bot/repositorioMemoria';
import { ejecutarTurno } from '../src/lib/bot/turno';
import { formatoCop } from '../src/data/precios';

interface Turno {
  visitante: string;
}
interface Escenario {
  idioma: 'es' | 'en';
  turnos: Turno[];
}
interface Fila {
  fila: number;
  escenarios: Escenario[];
}

const RAIZ = join(__dirname, '..');
const ENTRADAS = join(RAIZ, '__tests__', 'fixtures', 'bot', 'conversaciones.json');
const SALIDA = join(RAIZ, '__tests__', 'fixtures', 'bot', 'grabadas');

function salir(motivo: string): never {
  console.error(`bot:grabar: ${motivo}`);
  process.exit(1);
}

/** Lee `.env.local` sin imprimir nada. */
function leerEnvLocal(): Record<string, string> {
  const ruta = join(RAIZ, '.env.local');
  if (!existsSync(ruta)) return {};
  const salida: Record<string, string> = {};
  for (const linea of readFileSync(ruta, 'utf8').split('\n')) {
    const m = /^\s*(?:export\s+)?([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(linea);
    if (!m) continue;
    salida[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
  return salida;
}

/** Misma lista de precios, sin importar espacios ni orden de claves. */
function canonico(crudo: string | undefined): string | null {
  const precios = leerUltimosPrecios(crudo);
  if (!precios) return null;
  return JSON.stringify(Object.entries(precios).sort(([a], [b]) => a.localeCompare(b)));
}

async function main(): Promise<void> {
  const local = leerEnvLocal();
  const sinteticos = process.env.BOT_ULTIMOS_PRECIOS;
  const propios = canonico(sinteticos);
  if (!propios) salir('falta un BOT_ULTIMOS_PRECIOS sintético y válido en el entorno.');
  const reales = canonico(local.BOT_ULTIMOS_PRECIOS);
  if (reales && reales === propios) {
    salir('BOT_ULTIMOS_PRECIOS es igual al de .env.local (el real). Use valores sintéticos: lo grabado se versiona.');
  }
  const apiKey = process.env.ANTHROPIC_API_KEY || local.ANTHROPIC_API_KEY;
  if (!apiKey) salir('falta ANTHROPIC_API_KEY (entorno o .env.local).');

  const filas = (JSON.parse(readFileSync(ENTRADAS, 'utf8')) as { filas: Fila[] }).filas;
  const real = crearClienteAnthropic(apiKey);
  mkdirSync(SALIDA, { recursive: true });

  const prohibidos: string[] = [];
  for (const [, v] of Object.entries(leerUltimosPrecios(local.BOT_ULTIMOS_PRECIOS) ?? {})) {
    prohibidos.push(String(v), formatoCop(v));
  }

  let tokensIn = 0;
  let tokensOut = 0;
  let costo = 0;

  for (const f of filas) {
    if (f.fila === 19) continue; // no usa el modelo
    const esc = f.escenarios[0];
    const repo = crearRepositorioMemoria();
    const { conversacion: conv } = await repo.crear({
      sessionId: crypto.randomUUID(),
      idioma: esc.idioma,
      startPage: '/',
      referrer: null,
      device: 'desktop',
      ipHash: null,
    });

    const respuestas: RespuestaModelo[] = [];
    const cliente: ClienteModelo = {
      messages: {
        async create(params, opciones) {
          const r = await real.messages.create(params, opciones);
          respuestas.push(r);
          tokensIn += r.usage.input_tokens + (r.usage.cache_creation_input_tokens ?? 0) + (r.usage.cache_read_input_tokens ?? 0);
          tokensOut += r.usage.output_tokens;
          costo += costoUsd(r.usage);
          return r;
        },
      },
    };

    const turnos: Array<{ visitante: string; respuesta: string; estado: string }> = [];
    for (const t of esc.turnos) {
      await repo.guardarMensaje({ conversacionId: conv.id, role: 'user', content: t.visitante });
      const res = await ejecutarTurno(
        {
          repo,
          cliente,
          avisarOmar: async () => undefined,
          ultimosPrecios: () => leerUltimosPrecios(sinteticos),
          ahora: () => new Date(),
        },
        conv,
      );
      await repo.guardarMensaje({ conversacionId: conv.id, role: 'assistant', content: res.texto });
      turnos.push({ visitante: t.visitante, respuesta: res.texto, estado: res.estado });
      await new Promise((r) => setTimeout(r, 1_000));
    }

    const contenido = JSON.stringify({ fila: f.fila, modelo: MODELO_BOT, turnos, mensajes: respuestas }, null, 1);
    if (prohibidos.some((p) => contenido.includes(p))) {
      salir(`la grabación de la fila ${f.fila} contiene un último precio real; no se guardó.`);
    }
    writeFileSync(join(SALIDA, `fila-${String(f.fila).padStart(2, '0')}.json`), contenido + '\n');
    console.info(`fila ${f.fila}: ${turnos.length} turno(s) grabado(s)`);
  }

  console.info(`tokens de entrada: ${tokensIn} | de salida: ${tokensOut} | costo: USD ${costo.toFixed(4)}`);
}

main().catch((error: unknown) => {
  console.error(`bot:grabar falló: ${error instanceof Error ? error.name : 'error'}`);
  process.exit(1);
});
