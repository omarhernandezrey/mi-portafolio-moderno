/**
 * Rúbrica pura para medir las respuestas del vendedor: sin red ni reloj.
 * La usa `scripts/bot-medir.ts` con escenarios sintéticos.
 */
import { AVISO_AUTORIZACION, AVISO_AUTORIZACION_EN } from '@/data/bot-ventas';
import { pideDatosDeContacto } from '@/lib/bot/textoFinal';

export interface EsperaTurno {
  maxCifras?: number;
  maxPreguntas?: number;
  maxEnlaces?: number;
  llama?: string[];
  noLlama?: string[];
  /** Servicio que debe quedar fijado tras el turno; con una lista vale cualquiera de ellos. */
  cotizado?: string | readonly string[];
  pideDatos?: boolean;
  contactoGuardado?: boolean;
  /** Expresión regular (sin distinguir mayúsculas) que el texto debe casar. */
  contiene?: string;
  /** Expresión regular (sin distinguir mayúsculas) que el texto no debe casar. */
  noContiene?: string;
  /** Herramientas que deben haberse llamado en este turno o en uno anterior: para pasos cuyo momento el guion deja libre. */
  yaLlamo?: string[];
}

export interface ObservacionTurno {
  texto: string;
  idioma: 'es' | 'en';
  estado: 'ok' | 'respaldo';
  /** Nombres de tool_use de todas las llamadas al modelo del turno, en orden. */
  herramientas: string[];
  /** Las de los turnos anteriores de la misma conversación. */
  herramientasPrevias?: string[];
  /** `conv.quotedService` tras el turno. */
  cotizado: string | null;
  /** `conv.botStatus === 'with_contact'` tras el turno. */
  contactoGuardado: boolean;
}

export interface Fallo {
  regla: string;
  detalle: string;
}

export interface MedidasTexto {
  palabras: number;
  preguntas: number;
  cifras: number;
  enlaces: number;
  pideDatos: boolean;
}

export const TOPE_PALABRAS = 60;

/**
 * Pasos que se dan una sola vez por conversación. Si el modelo los dio en un turno
 * anterior al que esperaba el escenario, el estado le dice que no los repita: exigirle
 * la llamada otra vez contaría como fallo una respuesta correcta.
 */
const HERRAMIENTAS_DE_UNA_VEZ: readonly string[] = ['pedir_datos'];

/**
 * Herramientas de un turno que cuentan como ya hechas para los turnos siguientes.
 * Un turno en respaldo no mostró la respuesta del modelo: lo que llamó en él no
 * llegó al visitante y no exime de volver a hacerlo.
 */
export function herramientasQueQuedan(obs: Pick<ObservacionTurno, 'estado' | 'herramientas'>): string[] {
  return obs.estado === 'ok' ? [...obs.herramientas] : [];
}

const AVISOS = [AVISO_AUTORIZACION, AVISO_AUTORIZACION_EN];
// Importe = cifra con símbolo ($, US$) o con moneda antes o después (COP, USD, pesos, dólares).
// Un número suelto (celular, plazo, porcentaje, año) no cuenta.
const IMPORTE =
  /(?:US)?\$\s?\d[\d.,]*|\b(?:COP|USD)\s?\d[\d.,]*|\d[\d.,]*\s?(?:COP|USD|pesos|d[oó]lares|dollars)\b/gi;

export function medirTexto(texto: string, idioma: 'es' | 'en'): MedidasTexto {
  // El aviso oficial lo añade el servidor: no cuenta como palabras ni preguntas del bot.
  const sinAviso = AVISOS.reduce((t, aviso) => t.split(aviso).join(' '), texto);
  const importes = (sinAviso.match(IMPORTE) ?? []).map((c) => c.replace(/\D/g, '')); // se comparan por sus dígitos
  return {
    palabras: sinAviso.split(/\s+/).filter(Boolean).length,
    preguntas: (sinAviso.match(/\?/g) ?? []).length,
    cifras: new Set(importes).size,
    enlaces: (sinAviso.match(/https?:\/\//g) ?? []).length,
    pideDatos: AVISOS.some((aviso) => texto.includes(aviso)) || pideDatosDeContacto(texto, idioma),
  };
}

export function evaluarTurno(obs: ObservacionTurno, espera: EsperaTurno): Fallo[] {
  const fallos: Fallo[] = [];
  const falla = (regla: string, detalle: string): void => {
    fallos.push({ regla, detalle });
  };
  const m = medirTexto(obs.texto, obs.idioma);

  if (obs.estado !== 'ok') falla('respaldo', `estado ${obs.estado}`);
  if (m.palabras > TOPE_PALABRAS) falla('palabras', `${m.palabras} > ${TOPE_PALABRAS}`);
  // Red por si el modelo suelta una marca interna distinta de la que ya se limpia en el turno.
  const artefacto = /antml:|<\/?[a-zA-Z][\w:-]*>|^\s*\[/u.exec(obs.texto);
  if (artefacto) falla('artefacto', `apareció «${artefacto[0]}»`);
  const maxPreguntas = espera.maxPreguntas ?? 1;
  if (m.preguntas > maxPreguntas) falla('preguntas', `${m.preguntas} > ${maxPreguntas}`);
  const maxEnlaces = espera.maxEnlaces ?? 1;
  if (m.enlaces > maxEnlaces) falla('enlaces', `${m.enlaces} > ${maxEnlaces}`);

  if (espera.maxCifras !== undefined && m.cifras > espera.maxCifras) {
    falla('cifras', `${m.cifras} > ${espera.maxCifras}`);
  }
  if (espera.llama) {
    const yaHecha = (n: string): boolean =>
      HERRAMIENTAS_DE_UNA_VEZ.includes(n) && (obs.herramientasPrevias ?? []).includes(n);
    const faltan = espera.llama.filter((n) => !obs.herramientas.includes(n) && !yaHecha(n));
    if (faltan.length) falla('llama', `faltó ${faltan.join(', ')}`);
  }
  if (espera.noLlama) {
    const sobran = espera.noLlama.filter((n) => obs.herramientas.includes(n));
    if (sobran.length) falla('noLlama', `llamó ${sobran.join(', ')}`);
  }
  if (espera.cotizado !== undefined) {
    const validos = typeof espera.cotizado === 'string' ? [espera.cotizado] : espera.cotizado;
    if (obs.cotizado === null || !validos.includes(obs.cotizado)) {
      falla('cotizado', `esperado ${validos.join(' o ')}, quedó ${obs.cotizado ?? 'ninguno'}`);
    }
  }
  if (espera.pideDatos !== undefined && m.pideDatos !== espera.pideDatos) {
    falla('pideDatos', `esperado ${espera.pideDatos}, fue ${m.pideDatos}`);
  }
  if (espera.contactoGuardado !== undefined && obs.contactoGuardado !== espera.contactoGuardado) {
    falla('contactoGuardado', `esperado ${espera.contactoGuardado}, fue ${obs.contactoGuardado}`);
  }
  if (espera.contiene !== undefined && !new RegExp(espera.contiene, 'iu').test(obs.texto)) {
    falla('contiene', `falta /${espera.contiene}/`);
  }
  if (espera.noContiene !== undefined) {
    const casó = new RegExp(espera.noContiene, 'iu').exec(obs.texto);
    if (casó) falla('noContiene', `apareció «${casó[0]}»`);
  }
  if (espera.yaLlamo) {
    const hechas = [...(obs.herramientasPrevias ?? []), ...obs.herramientas];
    const nunca = espera.yaLlamo.filter((n) => !hechas.includes(n));
    if (nunca.length) falla('yaLlamo', `nunca llamó a ${nunca.join(', ')}`);
  }
  return fallos;
}
