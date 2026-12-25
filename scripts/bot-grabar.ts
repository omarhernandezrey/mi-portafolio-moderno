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
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { PERFIL_BOT } from '../src/lib/bot/modelo';
import { crearRepositorioMemoria } from '../src/lib/bot/repositorioMemoria';
import { ejecutarTurno } from '../src/lib/bot/turno';

import { RAIZ, crearClienteMedido, prepararEntorno, salir as salirConMotivo } from './bot-arnes';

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

const ENTRADAS = join(RAIZ, '__tests__', 'fixtures', 'bot', 'conversaciones.json');
const SALIDA = join(RAIZ, '__tests__', 'fixtures', 'bot', 'grabadas');

const salir = (motivo: string): never => salirConMotivo('bot:grabar', motivo);

async function main(): Promise<void> {
  const { apiKey, ultimosPrecios, prohibidos } = prepararEntorno('bot:grabar');

  const filas = (JSON.parse(readFileSync(ENTRADAS, 'utf8')) as { filas: Fila[] }).filas;
  const medido = crearClienteMedido(apiKey);
  mkdirSync(SALIDA, { recursive: true });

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

    medido.reiniciar();

    const turnos: Array<{ visitante: string; respuesta: string; estado: string }> = [];
    for (const t of esc.turnos) {
      await repo.guardarMensaje({ conversacionId: conv.id, role: 'user', content: t.visitante });
      const res = await ejecutarTurno(
        {
          repo,
          cliente: medido.cliente,
          avisarOmar: async () => undefined,
          ultimosPrecios,
          ahora: () => new Date(),
        },
        conv,
      );
      await repo.guardarMensaje({ conversacionId: conv.id, role: 'assistant', content: res.texto });
      turnos.push({ visitante: t.visitante, respuesta: res.texto, estado: res.estado });
      await new Promise((r) => setTimeout(r, 1_000));
    }

    const contenido = JSON.stringify({ fila: f.fila, modelo: PERFIL_BOT.id, turnos, mensajes: medido.respuestas }, null, 1);
    if (prohibidos.some((p) => contenido.includes(p))) {
      salir(`la grabación de la fila ${f.fila} contiene un último precio real; no se guardó.`);
    }
    writeFileSync(join(SALIDA, `fila-${String(f.fila).padStart(2, '0')}.json`), contenido + '\n');
    console.info(`fila ${f.fila}: ${turnos.length} turno(s) grabado(s)`);
  }

  console.info(`tokens de entrada: ${medido.tokensIn} | de salida: ${medido.tokensOut} | costo: USD ${medido.costo.toFixed(4)}`);
}

main().catch((error: unknown) => {
  console.error(`bot:grabar falló: ${error instanceof Error ? error.name : 'error'}`);
  process.exit(1);
});
