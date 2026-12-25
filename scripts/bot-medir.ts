/**
 * Mide al vendedor contra la API REAL con escenarios sintéticos
 * (`__tests__/fixtures/bot/escenarios-venta.json`) y los evalúa con la rúbrica
 * pura de `__tests__/helpers/botRubrica.ts`. Gasta dinero real (centavos).
 *
 *   BOT_ULTIMOS_PRECIOS='{"landing":211000,"landingPremium":433000,"corporativo":611000,"ecommerce":877000}' \
 *   npm run bot:medir -- [--pasadas 3] [--escenario <id>]... [--salida ruta.json] [--tope-usd 0.5]
 *
 * Mismas reglas que `bot:grabar`: precios sintéticos obligatorios, clave del
 * entorno o de `.env.local`, y nunca se imprime la clave, los textos del bot ni
 * los precios. Con `--salida` el archivo se rechaza si contiene un último
 * precio real, y se dice en qué campo (nunca el valor). La latencia y el coste
 * se guardan redondeados: el ruido de coma flotante coincidía por azar con
 * cifras redondas y hacía saltar ese control.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { z } from 'zod';

import {
  agregar,
  redondearMs,
  redondearUsd,
  rutasConTexto,
  tablaPorEscenario,
  type ResultadoTurno,
} from '../__tests__/helpers/botResumen';
import { evaluarTurno, medirTexto, type EsperaTurno, type Fallo, type MedidasTexto } from '../__tests__/helpers/botRubrica';
import { MODELO_BOT, type UsoModelo } from '../src/lib/bot/modelo';
import { crearRepositorioMemoria } from '../src/lib/bot/repositorioMemoria';
import { ejecutarTurno } from '../src/lib/bot/turno';

import { RAIZ, crearClienteMedido, prepararEntorno, salir as salirConMotivo } from './bot-arnes';

const salir = (motivo: string): never => salirConMotivo('bot:medir', motivo);

const ESCENARIOS = join(RAIZ, '__tests__', 'fixtures', 'bot', 'escenarios-venta.json');
const ESPERA_MS_ENTRE_TURNOS = 1_000;

const esquema = z.object({
  escenarios: z.array(
    z.object({
      id: z.string(),
      idioma: z.enum(['es', 'en']),
      turnos: z.array(z.object({ visitante: z.string(), espera: z.custom<EsperaTurno>((v) => typeof v === 'object' && v !== null) })),
    }),
  ),
});

interface Opciones {
  pasadas: number;
  escenarios: string[];
  salida: string | null;
  topeUsd: number;
}

function leerOpciones(argv: string[]): Opciones {
  const o: Opciones = { pasadas: 3, escenarios: [], salida: null, topeUsd: 0.5 };
  for (let i = 0; i < argv.length; i += 2) {
    const clave = argv[i];
    const valor = argv[i + 1];
    if (valor === undefined || valor.startsWith('--')) salir(`falta el valor de ${clave}.`);
    if (clave === '--pasadas') o.pasadas = Number(valor);
    else if (clave === '--escenario') o.escenarios.push(valor);
    else if (clave === '--salida') o.salida = valor;
    else if (clave === '--tope-usd') o.topeUsd = Number(valor);
    else salir(`opción desconocida: ${clave}.`);
  }
  if (!Number.isInteger(o.pasadas) || o.pasadas < 1) salir('--pasadas debe ser un entero positivo.');
  if (!Number.isFinite(o.topeUsd) || o.topeUsd <= 0) salir('--tope-usd debe ser un número positivo.');
  return o;
}

interface DetalleTurno extends ResultadoTurno {
  visitante: string;
  texto: string;
  herramientas: string[];
  metricas: MedidasTexto;
  uso: UsoModelo;
}

const pausa = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
const fmt = (n: number, d = 0): string => n.toFixed(d);

async function main(): Promise<void> {
  const opciones = leerOpciones(process.argv.slice(2));
  const { apiKey, ultimosPrecios, prohibidos } = prepararEntorno('bot:medir');

  const todos = esquema.parse(JSON.parse(readFileSync(ESCENARIOS, 'utf8'))).escenarios;
  for (const id of opciones.escenarios) {
    if (!todos.some((e) => e.id === id)) salir(`escenario desconocido: ${id}.`);
  }
  const elegidos = opciones.escenarios.length ? todos.filter((e) => opciones.escenarios.includes(e.id)) : todos;

  const medido = crearClienteMedido(apiKey);
  const detalle: DetalleTurno[] = [];
  let detenido = false;
  let error: string | null = null;

  // Un fallo a mitad no pierde lo medido: se guarda solo el nombre del error, nunca su mensaje.
  try {
    pasadas: for (let pasada = 1; pasada <= opciones.pasadas; pasada++) {
      for (const esc of elegidos) {
        const repo = crearRepositorioMemoria();
        const { conversacion: conv } = await repo.crear({
          sessionId: crypto.randomUUID(),
          idioma: esc.idioma,
          startPage: '/',
          referrer: null,
          device: 'desktop',
          ipHash: null,
        });

        for (const t of esc.turnos) {
          if (medido.costo > opciones.topeUsd) {
            detenido = true;
            break pasadas;
          }
          medido.reiniciar();
          const costoAntes = medido.costo;
          await repo.guardarMensaje({ conversacionId: conv.id, role: 'user', content: t.visitante });
          const inicio = performance.now();
          const res = await ejecutarTurno(
            { repo, cliente: medido.cliente, avisarOmar: async () => undefined, ultimosPrecios, ahora: () => new Date() },
            conv,
          );
          const latenciaMs = redondearMs(performance.now() - inicio);
          await repo.guardarMensaje({ conversacionId: conv.id, role: 'assistant', content: res.texto });

          const actual = (await repo.buscarPorId(conv.id)) ?? conv;
          const herramientas = medido.herramientas();
          const fallos: Fallo[] = evaluarTurno(
            {
              texto: res.texto,
              idioma: esc.idioma,
              estado: res.estado,
              herramientas,
              cotizado: actual.quotedService,
              contactoGuardado: Boolean(actual.visitorPhone || actual.visitorEmail),
            },
            t.espera,
          );
          detalle.push({
            escenario: esc.id,
            pasada,
            visitante: t.visitante,
            texto: res.texto,
            estado: res.estado,
            herramientas,
            metricas: medirTexto(res.texto, esc.idioma),
            fallos,
            latenciaMs,
            costoUsd: redondearUsd(medido.costo - costoAntes),
            uso: res.uso,
          });
          await pausa(ESPERA_MS_ENTRE_TURNOS);
        }
      }
    }
  } catch (e) {
    error = e instanceof Error ? e.name : 'error';
  }

  const turnosEsperados = Object.fromEntries(elegidos.map((e) => [e.id, e.turnos.length]));
  const resumen = agregar(detalle, turnosEsperados);
  console.info(`modelo: ${MODELO_BOT} | pasadas: ${opciones.pasadas} | escenarios: ${elegidos.length}`);
  for (const f of tablaPorEscenario(detalle)) {
    const reglas = Object.entries(f.reglas).map(([r, n]) => `${r}x${n}`).join(' ');
    console.info(`${f.escenario.padEnd(28)} ${f.correctos}/${f.turnos}${reglas ? `  fallos: ${reglas}` : ''}`);
  }
  console.info(
    [
      `turnos correctos: ${fmt(resumen.porcentajeCorrectos, 1)}%`,
      `conversaciones perfectas: ${resumen.conversacionesPerfectas}/${resumen.conversaciones}`,
      ...(resumen.conversacionesIncompletas > 0 ? [`conversaciones incompletas: ${resumen.conversacionesIncompletas}`] : []),
      `latencia mediana: ${fmt(resumen.latenciaMedianaMs)} ms | p95: ${fmt(resumen.latenciaP95Ms)} ms`,
      `coste: USD ${resumen.costoTotalUsd.toFixed(4)} (medio por conversación: USD ${resumen.costoMedioPorConversacionUsd.toFixed(4)})`,
      `turnos en respaldo: ${resumen.respaldo}`,
    ].join('\n'),
  );
  if (detenido) console.info(`DETENIDO: el coste superó el tope de USD ${opciones.topeUsd}; los resultados son parciales.`);
  if (error) {
    console.error(`ERROR: ${error}; los resultados son parciales.`);
    process.exitCode = 1;
  }

  if (opciones.salida) {
    const resultado = { modelo: MODELO_BOT, opciones, detenido, error, resumen, tabla: tablaPorEscenario(detalle), turnos: detalle };
    const rutas = rutasConTexto(resultado, prohibidos);
    if (rutas.length) {
      salir(`el resultado contiene un último precio real en ${rutas.slice(0, 5).join(', ')}; no se guardó.`);
    }
    writeFileSync(opciones.salida, JSON.stringify(resultado, null, 1) + '\n');
    console.info('detalle guardado en --salida');
  }
}

main().catch((error: unknown) => {
  console.error(`bot:medir falló: ${error instanceof Error ? error.name : 'error'}`);
  process.exit(1);
});
