/**
 * Mide al vendedor contra la API REAL con escenarios sintéticos
 * (`__tests__/fixtures/bot/escenarios-venta.json`) y los evalúa con la rúbrica
 * pura de `__tests__/helpers/botRubrica.ts`. Gasta dinero real (centavos).
 *
 *   BOT_ULTIMOS_PRECIOS='{"landing":211000,"landingPremium":433000,"corporativo":611000,"ecommerce":877000}' \
 *   npm run bot:medir -- [--pasadas 3] [--perfil <nombre>] [--escenario <id>]... [--salida ruta.json] [--tope-usd 0.5] [--calentar]
 *
 * Mismas reglas que `bot:grabar`: precios sintéticos obligatorios, clave del
 * entorno o de `.env.local`, y nunca se imprime la clave, los textos del bot ni
 * los precios. Con `--salida` el archivo se rechaza si contiene un último
 * precio real, y se dice en qué campo (nunca el valor). La latencia y el coste
 * se guardan redondeados: el ruido de coma flotante coincidía por azar con
 * cifras redondas y hacía saltar ese control.
 *
 * `--calentar` (sin valor) hace antes un turno desechable («Hola») para escribir la caché
 * del prompt: no entra en `turnos` ni en `resumen`, pero su coste cuenta para `--tope-usd`.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { z } from 'zod';

import {
  agregar,
  crudoDeLlamadas,
  medirLlamadas,
  redondearMs,
  redondearUsd,
  rutasConTexto,
  tablaPorEscenario,
  type LlamadaCruda,
  type MedidaLlamadas,
  type ResultadoTurno,
} from '../__tests__/helpers/botResumen';
import {
  evaluarTurno,
  herramientasQueQuedan,
  medirTexto,
  type EsperaTurno,
  type Fallo,
  type MedidasTexto,
} from '../__tests__/helpers/botRubrica';
import { PERFILES, PERFIL_BOT, type NombrePerfil, type PerfilModelo, type UsoModelo } from '../src/lib/bot/modelo';
import type { ConversacionBot, RepositorioBot } from '../src/lib/bot/repositorio';
import { crearRepositorioMemoria } from '../src/lib/bot/repositorioMemoria';

import {
  RAIZ,
  crearClienteMedido,
  ejecutarTurnoMedido,
  prepararEntorno,
  type ClienteMedido,
  type EntornoArnes,
  salir as salirConMotivo,
} from './bot-arnes';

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
  perfil: NombrePerfil;
  calentar: boolean;
}

const esNombrePerfil = (v: string): v is NombrePerfil => Object.prototype.hasOwnProperty.call(PERFILES, v);

function leerOpciones(argv: string[]): Opciones {
  const o: Opciones = { pasadas: 3, escenarios: [], salida: null, topeUsd: 0.5, perfil: PERFIL_BOT.nombre, calentar: false };
  for (let i = 0; i < argv.length; ) {
    const clave = argv[i];
    if (clave === '--calentar') {
      o.calentar = true;
      i += 1;
      continue;
    }
    const valor = argv[i + 1];
    i += 2;
    if (valor === undefined || valor.startsWith('--')) salir(`falta el valor de ${clave}.`);
    if (clave === '--pasadas') o.pasadas = Number(valor);
    else if (clave === '--escenario') o.escenarios.push(valor);
    else if (clave === '--salida') o.salida = valor;
    else if (clave === '--perfil') {
      // Se valida antes de crear el cliente o llamar a la API.
      if (!esNombrePerfil(valor)) salir(`perfil desconocido: ${valor}. Perfiles válidos: ${Object.keys(PERFILES).join(', ')}.`);
      o.perfil = valor as NombrePerfil;
    } else if (clave === '--tope-usd') o.topeUsd = Number(valor);
    else salir(`opción desconocida: ${clave}.`);
  }
  if (!Number.isInteger(o.pasadas) || o.pasadas < 1) salir('--pasadas debe ser un entero positivo.');
  if (!Number.isFinite(o.topeUsd) || o.topeUsd <= 0) salir('--tope-usd debe ser un número positivo.');
  return o;
}

interface DetalleTurno extends Omit<ResultadoTurno, 'cortada'>, MedidaLlamadas {
  visitante: string;
  texto: string;
  herramientas: string[];
  /** Servicio que quedó fijado tras el turno (`conv.quotedService`): el archivo solo guarda nombres de herramientas, no sus entradas. */
  cotizado: string | null;
  modelo: string;
  motivo?: string;
  metricas: MedidasTexto;
  uso: UsoModelo;
  /** Solo en turnos anómalos (respaldo, corte o marca interna): las llamadas sin limpiar. */
  crudo?: LlamadaCruda[];
}

interface Calentamiento {
  latenciaMs: number;
  costoUsd: number;
  estado: 'ok' | 'respaldo';
  cacheLeida: number;
  cacheEscrita: number;
}

interface TurnoEjecutado {
  res: Awaited<ReturnType<typeof ejecutarTurnoMedido>>['resultado'];
  modelo: string;
  motivo: string | undefined;
  latenciaMs: number;
  costoUsd: number;
  herramientas: string[];
  llamadas: MedidaLlamadas;
  crudo: LlamadaCruda[];
  actual: ConversacionBot;
}

/** Un turno completo contra la API: guarda el mensaje del visitante y la respuesta, y mide latencia, coste y llamadas. */
async function ejecutarMedido(
  medido: ClienteMedido,
  repo: RepositorioBot,
  conv: ConversacionBot,
  entorno: EntornoArnes,
  perfil: PerfilModelo,
  visitante: string,
): Promise<TurnoEjecutado> {
  medido.reiniciar();
  const costoAntes = medido.costo;
  await repo.guardarMensaje({ conversacionId: conv.id, role: 'user', content: visitante });
  const inicio = performance.now();
  const { resultado: res, modelo, motivo } = await ejecutarTurnoMedido(medido, repo, conv, entorno, perfil);
  const latenciaMs = redondearMs(performance.now() - inicio);
  await repo.guardarMensaje({ conversacionId: conv.id, role: 'assistant', content: res.texto });
  return {
    res,
    modelo,
    motivo,
    latenciaMs,
    costoUsd: redondearUsd(medido.costo - costoAntes),
    herramientas: medido.herramientas(),
    llamadas: medirLlamadas(medido.respuestas),
    crudo: crudoDeLlamadas(medido.respuestas),
    actual: (await repo.buscarPorId(conv.id)) ?? conv,
  };
}

const pausa = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
const fmt = (n: number, d = 0): string => n.toFixed(d);

async function main(): Promise<void> {
  const opciones = leerOpciones(process.argv.slice(2));
  const perfil = PERFILES[opciones.perfil];
  const entorno = prepararEntorno('bot:medir');
  const { apiKey, prohibidos } = entorno;

  const todos = esquema.parse(JSON.parse(readFileSync(ESCENARIOS, 'utf8'))).escenarios;
  for (const id of opciones.escenarios) {
    if (!todos.some((e) => e.id === id)) salir(`escenario desconocido: ${id}.`);
  }
  const elegidos = opciones.escenarios.length ? todos.filter((e) => opciones.escenarios.includes(e.id)) : todos;

  const medido = crearClienteMedido(apiKey);
  const detalle: DetalleTurno[] = [];
  let detenido = false;
  let error: string | null = null;
  let calentamiento: Calentamiento | null = null;

  // Un fallo a mitad no pierde lo medido: se guarda solo el nombre del error, nunca su mensaje.
  try {
    if (opciones.calentar) {
      const repo = crearRepositorioMemoria();
      const { conversacion: conv } = await repo.crear({
        sessionId: crypto.randomUUID(),
        idioma: 'es',
        startPage: '/',
        referrer: null,
        device: 'desktop',
        ipHash: null,
      });
      const c = await ejecutarMedido(medido, repo, conv, entorno, perfil, 'Hola');
      calentamiento = {
        latenciaMs: c.latenciaMs,
        costoUsd: c.costoUsd,
        estado: c.res.estado,
        cacheLeida: c.llamadas.cacheLeida,
        cacheEscrita: c.llamadas.cacheEscrita,
      };
      await pausa(ESPERA_MS_ENTRE_TURNOS);
    }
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

        const herramientasPrevias: string[] = [];
        for (const t of esc.turnos) {
          if (medido.costo > opciones.topeUsd) {
            detenido = true;
            break pasadas;
          }
          const { res, modelo, motivo, latenciaMs, costoUsd, herramientas, llamadas, crudo, actual } = await ejecutarMedido(
            medido,
            repo,
            conv,
            entorno,
            perfil,
            t.visitante,
          );
          const fallos: Fallo[] = evaluarTurno(
            {
              texto: res.texto,
              idioma: esc.idioma,
              estado: res.estado,
              herramientas,
              herramientasPrevias: [...herramientasPrevias],
              cotizado: actual.quotedService,
              contactoGuardado: Boolean(actual.visitorPhone || actual.visitorEmail),
            },
            t.espera,
          );
          herramientasPrevias.push(...herramientasQueQuedan({ estado: res.estado, herramientas }));
          detalle.push({
            escenario: esc.id,
            pasada,
            visitante: t.visitante,
            texto: res.texto,
            estado: res.estado,
            herramientas,
            cotizado: actual.quotedService,
            modelo,
            ...(motivo ? { motivo } : {}),
            metricas: medirTexto(res.texto, esc.idioma),
            fallos,
            latenciaMs,
            costoUsd,
            uso: res.uso,
            ...llamadas,
            // Solo en turnos anómalos: lo que devolvió el modelo antes de limpiarlo, para diagnosticar.
            ...(res.estado !== 'ok' || llamadas.cortada || llamadas.marcasInternas > 0 ? { crudo } : {}),
          });
          await pausa(ESPERA_MS_ENTRE_TURNOS);
        }
      }
    }
  } catch (e) {
    error = e instanceof Error ? e.name : 'error';
  }

  const turnosEsperados = Object.fromEntries(elegidos.map((e) => [e.id, e.turnos.length]));
  const resumen = agregar(detalle, turnosEsperados, perfil.id);
  console.info(`perfil: ${perfil.nombre} | modelo: ${perfil.id} | pasadas: ${opciones.pasadas} | escenarios: ${elegidos.length}`);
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
      // El calentamiento no entra en el resumen, pero sí se pagó: sin esta línea el gasto impreso queda corto.
      ...(calentamiento
        ? [`calentamiento, fuera del resumen: USD ${calentamiento.costoUsd.toFixed(4)} | gasto total de la corrida: USD ${medido.costo.toFixed(4)}`]
        : []),
      `turnos en respaldo: ${resumen.respaldo} | cortados por max_tokens: ${resumen.cortadas}`,
      `respuestas caídas: ${resumen.caidas} | repetibles (api): ${resumen.repetibles}`,
      `respaldo por plazo: ${resumen.respaldoPorMotivo.plazo ?? 0} | por sin_texto: ${resumen.respaldoPorMotivo.sin_texto ?? 0}`,
    ].join('\n'),
  );
  if (detenido) console.info(`DETENIDO: el coste superó el tope de USD ${opciones.topeUsd}; los resultados son parciales.`);
  if (resumen.modeloInesperado > 0) {
    console.error(`ERROR: ${resumen.modeloInesperado} turno(s) respondidos por un modelo distinto de ${perfil.id}.`);
    process.exitCode = 1;
  }
  if (error) {
    console.error(`ERROR: ${error}; los resultados son parciales.`);
    process.exitCode = 1;
  }

  if (opciones.salida) {
    const resultado = { perfil: perfil.nombre, modelo: perfil.id, opciones, detenido, error, calentamiento, resumen, tabla: tablaPorEscenario(detalle), turnos: detalle };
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
