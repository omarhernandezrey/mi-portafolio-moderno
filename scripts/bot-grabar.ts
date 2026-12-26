/**
 * Graba respuestas REALES del modelo de producción (`PERFIL_BOT`) para las entradas de visitante de
 * las conversaciones de prueba (9.14) y las guarda en
 * `__tests__/fixtures/bot/grabadas/`. Sirve para revisar a ojo cómo responde el
 * modelo de verdad (filas 8, 11, 15, 17 y 18 solo significan algo así).
 *
 *   BOT_ULTIMOS_PRECIOS='{"landing":211000,"landingPremium":433000,"corporativo":611000,"ecommerce":877000}' \
 *   ANTHROPIC_API_KEY=... npm run bot:grabar -- [--tope-usd 0.6]
 *
 * Reglas:
 *  - Exige un BOT_ULTIMOS_PRECIOS SINTÉTICO en el entorno. Si es igual al de
 *    `.env.local` (el real), se niega a correr: el repo es público y lo grabado
 *    se versiona.
 *  - ANTHROPIC_API_KEY sale del entorno o, si falta, de `.env.local`.
 *  - Imprime solo conteos de tokens y costo; nunca la clave ni los precios.
 *  - Gasta dinero real (centavos). Antes de cada fila comprueba el gasto acumulado: si pasó el
 *    tope (`--tope-usd`, 0,6 por defecto) se detiene y las filas que faltan quedan sin regrabar.
 *  - La fila 19 no se graba: no usa el modelo.
 *  - El razonamiento no se guarda: llega vacío (`display: 'omitted'`) y solo deja una firma opaca.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { PERFIL_BOT, type RespuestaModelo } from '../src/lib/bot/modelo';
import { crearRepositorioMemoria } from '../src/lib/bot/repositorioMemoria';
import { projectsData } from '../src/lib/projectsData';
import { ejecutarTurno } from '../src/lib/bot/turno';

import { RAIZ, crearClienteMedido, prepararEntorno, salir as salirConMotivo } from './bot-arnes';

interface Turno {
  visitante: string;
}

const sinRazonamiento = (respuestas: RespuestaModelo[]): RespuestaModelo[] =>
  respuestas.map((r) => ({
    ...r,
    content: r.content.filter((b) => b.type !== 'thinking' && b.type !== 'redacted_thinking'),
  }));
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

const TOPE_USD_POR_DEFECTO = 0.6;

function leerTopeUsd(): number {
  const i = process.argv.indexOf('--tope-usd');
  if (i === -1) return TOPE_USD_POR_DEFECTO;
  const tope = Number(process.argv[i + 1]);
  if (!Number.isFinite(tope) || tope <= 0) salir('--tope-usd debe ser un número positivo.');
  return tope;
}

async function main(): Promise<void> {
  const topeUsd = leerTopeUsd();
  const { apiKey, ultimosPrecios, prohibidos } = prepararEntorno('bot:grabar');

  const filas = (JSON.parse(readFileSync(ENTRADAS, 'utf8')) as { filas: Fila[] }).filas;
  const medido = crearClienteMedido(apiKey);
  mkdirSync(SALIDA, { recursive: true });
  let detenidoEn: number | null = null;

  for (const f of filas) {
    if (f.fila === 19) continue; // no usa el modelo
    if (medido.costo > topeUsd) {
      detenidoEn = f.fila;
      break;
    }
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
          proyectos: async () => projectsData,
          conTarjetas: true,
          ahora: () => new Date(),
        },
        conv,
      );
      await repo.guardarMensaje({ conversacionId: conv.id, role: 'assistant', content: res.texto });
      turnos.push({ visitante: t.visitante, respuesta: res.texto, estado: res.estado });
      await new Promise((r) => setTimeout(r, 1_000));
    }

    const contenido = JSON.stringify({ fila: f.fila, modelo: PERFIL_BOT.id, turnos, mensajes: sinRazonamiento(medido.respuestas) }, null, 1);
    if (prohibidos.some((p) => contenido.includes(p))) {
      salir(`la grabación de la fila ${f.fila} contiene un último precio real; no se guardó.`);
    }
    writeFileSync(join(SALIDA, `fila-${String(f.fila).padStart(2, '0')}.json`), contenido + '\n');
    console.info(`fila ${f.fila}: ${turnos.length} turno(s) grabado(s)`);
  }

  console.info(`tokens de entrada: ${medido.tokensIn} | de salida: ${medido.tokensOut} | costo: USD ${medido.costo.toFixed(4)}`);
  if (detenidoEn !== null) {
    salir(`el gasto superó el tope de USD ${topeUsd}: se detuvo antes de la fila ${detenidoEn}; las filas desde esa quedaron sin regrabar.`);
  }
}

main().catch((error: unknown) => {
  console.error(`bot:grabar falló: ${error instanceof Error ? error.name : 'error'}`);
  process.exit(1);
});
