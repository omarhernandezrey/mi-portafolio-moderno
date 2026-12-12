/**
 * Controlador de la cara: escribe `morphTargetInfluences` de la malla con
 * morphs (EX_Cara). Reglas del LEEME §Cara:
 *  - un solo morph de forma de ojos y uno de boca (los demás tienden a 0);
 *  - `boca_abierta` y `boca_sonrisa` nunca a la vez: el que entra espera a que el otro baje;
 *  - `mirada_*` vienen de la mirada y se SUMAN, salvo en el eje que la emoción fija (manda la emoción);
 *  - no se escribe un morph mientras un clip de cara en curso lo anima;
 *  - mientras suena `Hablar_Boca`, los `boca_*` de la emoción van a 0;
 *  - parpadeo natural por código (cierre 70 ms, pausa 40 ms, apertura 160 ms, a veces doble) y a demanda
 *    (`parpadear()`, lo llama la mirada tras una sacada grande);
 *  - ataque rápido y relajación lenta; al cambiar de emoción los morphs que suben dan un pequeño "pop".
 * El tiempo avanza solo con `apply(dt)`; el azar es inyectable.
 */
import type { AnimationController } from './animationController';
import { clipsDeCapa } from './contract';
import { BOCAS, OJOS_FORMA, definicionEmocion, type EmocionId } from './emotionDefs';
import { clamp, clamp01, entre, suavizar, type Rng } from './mathUtil';
import { Resorte } from './resorte';

/** Subida de un morph (1/s): ataque rápido (~95 % en 0.14 s). */
export const SUBIDA_CARA = 22;
/** Bajada de un morph (1/s): relajación lenta (~95 % en 0.33 s). */
export const BAJADA_CARA = 9;
/** Suavizado de la mezcla de la mirada (1/s). */
const SUAVIZADO_MEZCLA = 15;
/** "Pop" al cambiar de emoción: resorte de los morphs que suben. */
export const POP_F = 4.5;
export const POP_ZETA = 0.65;
/** Tope de un morph con pop. */
export const POP_MAX = 1.06;
/** Un morph sube "de verdad" (activa el pop) si su objetivo crece más que esto. */
const POP_SALTO = 0.05;
/** Un morph "sigue vivo" para la regla abierta/sonrisa por encima de este peso. */
const UMBRAL_EXCLUSION = 0.02;
/** Por debajo de este valor, con objetivo 0, se fija a 0 exacto. */
const CIERRE_A_CERO = 0.005;
export const PARPADEO_MIN_S = 1.8;
export const PARPADEO_MAX_S = 6;
export const PARPADEO_CIERRE_S = 0.07;
export const PARPADEO_PAUSA_S = 0.04;
export const PARPADEO_APERTURA_S = 0.16;
const PARPADEO_TOTAL_S = PARPADEO_CIERRE_S + PARPADEO_PAUSA_S + PARPADEO_APERTURA_S;
/** Probabilidad de un doble parpadeo y pausa entre el final del primero y el inicio del segundo. */
export const PARPADEO_DOBLE_P = 0.15;
export const PARPADEO_DOBLE_ESPERA_S = 0.2;
/** Mínimo entre dos parpadeos cuando se piden a demanda. */
export const PARPADEO_REFRACTARIO_S = 0.8;
const OJO_CERRADO = 'ojos_cerrado';
/** Formas de ojos que ya están cerradas/entrecerradas: no se parpadea encima. */
const OJOS_CERRADOS: ReadonlySet<string> = new Set(['ojos_cerrado', 'ojos_entrecerrado', 'guino_L', 'guino_R']);
const CLIP_PARPADEO = 'Parpadeo';
const ease = (u: number): number => {
  const x = clamp01(u);
  return x * x * (3 - 2 * x);
};
const CLIP_HABLAR = 'Hablar_Boca';

export interface PesosMirada {
  izquierda: number;
  derecha: number;
  arriba: number;
  abajo: number;
}
export const SIN_MIRADA: PesosMirada = { izquierda: 0, derecha: 0, arriba: 0, abajo: 0 };

/** Lo mínimo que se necesita de la malla de la cara. */
export interface CaraMalla {
  morphTargetInfluences?: number[];
  morphTargetDictionary?: { [nombre: string]: number };
}
export type FaceCtrl = Pick<AnimationController, 'playFace' | 'isFaceRunning'>;

export interface FaceOptions {
  ctrl: FaceCtrl;
  cara: CaraMalla;
  /** Morphs que anima cada clip de cara (de `prepararClips`). Sin dato, un clip activo bloquea el parpadeo. */
  morphsDeClip?: Readonly<Record<string, readonly string[]>>;
  rng?: Rng;
  parpadeoAuto?: boolean;
}

const EJE_H = ['mirada_izquierda', 'mirada_derecha'] as const;
const EJE_V = ['mirada_arriba', 'mirada_abajo'] as const;
const CLAVE_MIRADA: Record<string, { eje: 0 | 1; clave: keyof PesosMirada }> = {
  mirada_izquierda: { eje: 0, clave: 'izquierda' },
  mirada_derecha: { eje: 0, clave: 'derecha' },
  mirada_arriba: { eje: 1, clave: 'arriba' },
  mirada_abajo: { eje: 1, clave: 'abajo' },
};

/** Deja solo el morph de mayor peso del grupo (empate: el primero). */
function dejarUno(pesos: Record<string, number>, grupo: readonly string[]): void {
  let ganador: string | null = null;
  for (const m of grupo) {
    if ((pesos[m] ?? 0) > 0 && (ganador === null || pesos[m] > pesos[ganador])) ganador = m;
  }
  for (const m of grupo) if (m !== ganador) delete pesos[m];
}

export class FaceController {
  private readonly ctrl: FaceCtrl;
  private readonly infl: number[];
  private readonly indice: Record<string, number>;
  private readonly nombres: string[];
  private readonly morphsDeClip: [string, readonly string[]][];
  private readonly clipsCara = clipsDeCapa('cara');
  private readonly rng: Rng;
  private parpadeoAuto: boolean;
  /** Movimiento reducido: sin pop ni doble parpadeo. */
  private reducido = false;
  /** Valor suavizado de la emoción (sin mirada) por morph. */
  private readonly valores: Record<string, number> = {};
  private readonly resortes: Record<string, Resorte> = {};
  /** Morphs con "pop" en curso. */
  private readonly pop = new Set<string>();
  private readonly objetivo: Record<string, number> = {};
  private readonly bloqueados = new Set<string>();
  /** Peso con el que la mirada se suma en cada eje (0 si manda la emoción). */
  private readonly mezcla: [number, number] = [1, 1];
  private base: Record<string, number> = {};
  private id: EmocionId = 'neutra';
  private pulso: { morph: string; restante: number } | null = null;
  private espera: number;
  /** Parpadeo en curso: segundos desde su inicio (-1 = ninguno) y cierre (0..1) que se aplica. */
  private blinkT = -1;
  private cierre = 0;
  /** Cuenta atrás (s) del segundo parpadeo de un doble; -1 = no hay. */
  private dobleEn = -1;
  private reloj = 0;
  private ultimoParpadeo = -Infinity;

  constructor(opts: FaceOptions) {
    const { cara } = opts;
    if (!cara.morphTargetInfluences || !cara.morphTargetDictionary) {
      throw new Error('FaceController: la malla de la cara no tiene morph targets');
    }
    this.ctrl = opts.ctrl;
    this.infl = cara.morphTargetInfluences;
    this.indice = cara.morphTargetDictionary;
    this.nombres = Object.keys(this.indice);
    this.morphsDeClip = Object.entries(opts.morphsDeClip ?? {});
    this.rng = opts.rng ?? Math.random;
    this.parpadeoAuto = opts.parpadeoAuto ?? true;
    for (const n of this.nombres) {
      this.valores[n] = 0;
      this.objetivo[n] = 0;
      this.resortes[n] = new Resorte({ f: POP_F, zeta: POP_ZETA });
    }
    this.espera = entre(this.rng, PARPADEO_MIN_S, PARPADEO_MAX_S);
  }

  get emocion(): EmocionId {
    return this.id;
  }

  setParpadeoAuto(activo: boolean): void {
    this.parpadeoAuto = activo;
  }

  /** Movimiento reducido: subida exponencial normal (sin pop) y sin doble parpadeo. */
  setReducido(reducido: boolean): void {
    this.reducido = reducido;
    if (reducido) this.pop.clear();
  }

  /** Fija la emoción de la cara (los pesos se escalan por `intensidad`, 0–1). */
  setEmocion(id: EmocionId, intensidad = 1): void {
    const def = definicionEmocion(id);
    const k = clamp01(intensidad);
    const pesos: Record<string, number> = {};
    for (const [m, w] of Object.entries(def.morphs)) {
      if (m in this.indice) pesos[m] = clamp01(w * k);
    }
    dejarUno(pesos, OJOS_FORMA);
    dejarUno(pesos, BOCAS);
    for (const n of this.nombres) {
      if (!this.reducido && (pesos[n] ?? 0) > (this.base[n] ?? 0) + POP_SALTO) this.pop.add(n);
      else this.pop.delete(n);
    }
    this.base = pesos;
    this.id = id;
    this.pulso = def.pulso ? { morph: def.pulso.morph, restante: def.pulso.duracion } : null;
  }

  /** Valor suavizado actual de un morph (sin la mirada). Para el lab y los tests. */
  valor(morph: string): number {
    return this.valores[morph] ?? 0;
  }

  apply(dt: number, mirada: PesosMirada = SIN_MIRADA): void {
    this.avanzarPulso(dt);
    this.avanzarParpadeo(dt);

    const hablando = this.ctrl.isFaceRunning(CLIP_HABLAR);
    const bloqueados = this.morphsBloqueados();
    // Un clip de cara mueve la boca (boca_abierta/boca_o) vía mixer: la sonrisa se corta ya,
    // sin esperar al suavizado, para que la malla nunca muestre abierta + sonrisa a la vez.
    const clipMueveBoca = hablando || bloqueados.has('boca_abierta') || bloqueados.has('boca_o');
    const objetivo = this.objetivos(hablando);
    this.mezclarMirada(dt);
    this.suavizarValores(objetivo, dt);
    if (clipMueveBoca && 'boca_sonrisa' in this.valores) {
      this.valores.boca_sonrisa = 0;
      bloqueados.delete('boca_sonrisa');
    }

    for (const n of this.nombres) {
      if (bloqueados.has(n)) continue;
      let v = this.valores[n];
      if (clipMueveBoca && n === 'boca_sonrisa') v = 0;
      const info = CLAVE_MIRADA[n];
      if (info) v += mirada[info.clave] * this.mezcla[info.eje];
      // Parpadeo por código: cierra los ojos y apaga el otro morph de forma de ojos (uno a la vez).
      if (this.cierre > 0 && (OJOS_FORMA as readonly string[]).includes(n)) {
        v = n === OJO_CERRADO ? Math.max(v, this.cierre) : v * (1 - this.cierre);
      }
      this.infl[this.indice[n]] = clamp(v, 0, POP_MAX);
    }
  }

  // ---------- internos ----------

  private avanzarPulso(dt: number): void {
    if (!this.pulso) return;
    this.pulso.restante -= dt;
    if (this.pulso.restante <= 0) this.pulso = null;
  }

  private objetivos(hablando: boolean): Record<string, number> {
    const t = this.objetivo;
    for (const n of this.nombres) t[n] = this.base[n] ?? 0;
    if (this.pulso) {
      for (const o of OJOS_FORMA) t[o] = 0;
      t[this.pulso.morph] = 1;
    }
    if (hablando) for (const b of BOCAS) t[b] = 0;
    // abierta/sonrisa: el que entra espera a que el otro haya bajado
    if (t.boca_abierta > 0 && this.valores.boca_sonrisa > UMBRAL_EXCLUSION) t.boca_abierta = 0;
    if (t.boca_sonrisa > 0 && this.valores.boca_abierta > UMBRAL_EXCLUSION) t.boca_sonrisa = 0;
    return t;
  }

  private mezclarMirada(dt: number): void {
    const manda = (ejes: readonly string[]) => ejes.some((m) => (this.base[m] ?? 0) > 0);
    this.mezcla[0] = suavizar(this.mezcla[0], manda(EJE_H) ? 0 : 1, SUAVIZADO_MEZCLA, dt);
    this.mezcla[1] = suavizar(this.mezcla[1], manda(EJE_V) ? 0 : 1, SUAVIZADO_MEZCLA, dt);
  }

  private suavizarValores(objetivo: Record<string, number>, dt: number): void {
    for (const n of this.nombres) {
      const actual = this.valores[n];
      const meta = objetivo[n];
      let v: number;
      if (!this.reducido && this.pop.has(n)) {
        // Subida con "pop": resorte con ζ<1 (se pasa un poco y asienta).
        const r = this.resortes[n];
        if (Math.abs(r.valor - actual) > 1e-4) r.reset(actual);
        v = clamp(r.update(dt, meta), 0, POP_MAX);
        if (Math.abs(v - meta) < 0.005 && Math.abs(r.velocidad) < 0.05) this.pop.delete(n);
      } else {
        this.pop.delete(n);
        v = suavizar(actual, meta, meta > actual ? SUBIDA_CARA : BAJADA_CARA, dt);
        this.resortes[n].reset(v);
      }
      this.valores[n] = meta === 0 && v < CIERRE_A_CERO ? 0 : v;
    }
  }

  /** Morphs que un clip de cara en curso está animando: no se escriben a mano. */
  private morphsBloqueados(): Set<string> {
    const s = this.bloqueados;
    s.clear();
    for (const [clip, morphs] of this.morphsDeClip) {
      if (this.ctrl.isFaceRunning(clip)) for (const m of morphs) s.add(m);
    }
    return s;
  }

  /**
   * Dispara un parpadeo ya (lo llama la mirada tras una sacada grande). Devuelve `true` si lo hizo:
   * no parpadea si hay uno en curso, si el último fue hace menos de 0.8 s o si los ojos no pueden.
   */
  parpadear(): boolean {
    if (this.blinkT >= 0 || this.reloj - this.ultimoParpadeo < PARPADEO_REFRACTARIO_S) return false;
    if (!this.puedeParpadear()) return false;
    this.iniciarParpadeo(false);
    return true;
  }

  private iniciarParpadeo(esSegundo: boolean): void {
    this.blinkT = 0;
    this.ultimoParpadeo = this.reloj;
    this.espera = entre(this.rng, PARPADEO_MIN_S, PARPADEO_MAX_S);
    this.dobleEn = !esSegundo && !this.reducido && this.rng() < PARPADEO_DOBLE_P ? PARPADEO_TOTAL_S + PARPADEO_DOBLE_ESPERA_S : -1;
  }

  private avanzarParpadeo(dt: number): void {
    this.reloj += dt;
    if (this.blinkT >= 0) {
      this.blinkT += dt;
      const t = this.blinkT;
      if (t >= PARPADEO_TOTAL_S) {
        this.blinkT = -1;
        this.cierre = 0;
      } else if (t < PARPADEO_CIERRE_S) {
        this.cierre = ease(t / PARPADEO_CIERRE_S);
      } else if (t < PARPADEO_CIERRE_S + PARPADEO_PAUSA_S) {
        this.cierre = 1;
      } else {
        this.cierre = 1 - ease((t - PARPADEO_CIERRE_S - PARPADEO_PAUSA_S) / PARPADEO_APERTURA_S);
      }
    }
    if (this.dobleEn >= 0) {
      this.dobleEn -= dt;
      if (this.dobleEn <= 0) {
        this.dobleEn = -1;
        if (this.blinkT < 0 && this.puedeParpadear()) this.iniciarParpadeo(true);
      }
    }
    this.espera -= dt;
    if (this.espera > 0) return;
    this.espera = entre(this.rng, PARPADEO_MIN_S, PARPADEO_MAX_S);
    if (this.blinkT < 0 && this.puedeParpadear()) this.iniciarParpadeo(false);
  }

  private puedeParpadear(): boolean {
    if (!this.parpadeoAuto || this.pulso) return false;
    if (OJOS_FORMA.some((o) => OJOS_CERRADOS.has(o) && (this.base[o] ?? 0) > 0.3)) return false;
    for (const clip of this.clipsCara) {
      if (!this.ctrl.isFaceRunning(clip)) continue;
      if (clip === CLIP_PARPADEO) return false;
      let morphs: readonly string[] | undefined;
      for (let i = 0; i < this.morphsDeClip.length; i++) {
        if (this.morphsDeClip[i][0] === clip) {
          morphs = this.morphsDeClip[i][1];
          break;
        }
      }
      // Hablar_Boca solo mueve la boca: se puede parpadear. Sin datos, otro clip de cara bloquea.
      if (!morphs || morphs.length === 0 || morphs.some((m) => (OJOS_FORMA as readonly string[]).includes(m))) return false;
    }
    return true;
  }
}
