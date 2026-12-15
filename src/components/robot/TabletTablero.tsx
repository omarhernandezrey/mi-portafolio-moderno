'use client';

import { useEffect, useRef, type MutableRefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  BufferAttribute,
  CanvasTexture,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  type Object3D,
} from 'three';
import { mallasUi } from '@/lib/robot/clipPrep';
import { contrato } from '@/lib/robot/contract';
import { PANTALLA } from '@/lib/robot/tabletScreen';
import { cargarActividad } from '@/lib/robot/tablero/datos';
import { dibujarTablero, TAMANO_APAISADO, TAMANO_RETRATO, type TableroTextos } from '@/lib/robot/tablero/dibujar';
import type { Actividad } from '@/lib/robot/tablero/esquema';
import { esRetratoPorPeso, pesosUiVertical } from '@/lib/robot/tablero/orientacion';
import { leerTemaDelDocumento, type Tema } from '@/lib/robot/tablero/tema';
import type { RobotApi } from './RobotModel';

/** Un poco por delante de los decorados del GLB (z máx. 0.0112) y por detrás del HTML (PANTALLA.z). */
const Z_TABLERO = PANTALLA.z - 0.0003;
/** Con el hueso por debajo de esta escala la tablet está (casi) guardada. */
const ESCALA_MINIMA = 0.5;
const FPS_MAXIMOS = 30;
/** Tras el revelado solo se mueven el pulso y el ticker: no merece repintar y subir la textura a 30 fps. */
const FPS_REPOSO = 15;
const DURACION_REVELADO = 1.1;
const BASE_ANIMADA = /^Tablet_(Presentar|Conversar|Retirar)(_Vertical)?$/;
const BASE_PRESENTAR = /^Tablet_Presentar(_Vertical)?$/;

export interface TableroProps {
  textos: TableroTextos;
  locale: string;
}

interface Props extends TableroProps {
  apiRef: MutableRefObject<RobotApi | null>;
  /** `true` mientras el diálogo HTML cubre la tablet: no se redibuja. */
  cubiertaRef: MutableRefObject<boolean>;
}

interface Lienzo {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  textura: CanvasTexture;
  malla: Mesh;
}

/** Plano con las UV giradas 90° para el retrato: la pantalla va girada en su hueso (`esquinasLocales(true)`). */
function crearGeometria(retrato: boolean): PlaneGeometry {
  const g = new PlaneGeometry(PANTALLA.width, PANTALLA.height);
  if (retrato) {
    const pos = g.getAttribute('position');
    const uv = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      // x local baja por el lienzo vertical (de -hx arriba a +hx abajo); y local avanza hacia su derecha.
      uv[i * 2] = (pos.getY(i) + PANTALLA.height / 2) / PANTALLA.height;
      uv[i * 2 + 1] = 1 - (pos.getX(i) + PANTALLA.width / 2) / PANTALLA.width;
    }
    g.setAttribute('uv', new BufferAttribute(uv, 2));
  }
  return g;
}

function crearLienzo(retrato: boolean, anisotropia: number): Lienzo | null {
  const { ancho, alto } = retrato ? TAMANO_RETRATO : TAMANO_APAISADO;
  const canvas = document.createElement('canvas');
  canvas.width = ancho;
  canvas.height = alto;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const textura = new CanvasTexture(canvas);
  textura.colorSpace = SRGBColorSpace;
  textura.anisotropy = anisotropia;
  const material = new MeshBasicMaterial({ map: textura, toneMapped: false });
  const malla = new Mesh(crearGeometria(retrato), material);
  malla.name = retrato ? 'TableroRetrato' : 'TableroApaisado';
  malla.position.z = Z_TABLERO;
  malla.frustumCulled = false;
  malla.visible = false;
  return { canvas, ctx, textura, malla };
}

function liberar(l: Lienzo): void {
  l.malla.removeFromParent();
  l.malla.geometry.dispose();
  (l.malla.material as MeshBasicMaterial).dispose();
  l.textura.dispose();
}

interface Montaje {
  escena: Object3D;
  hueso: Object3D;
  ui: Object3D | null;
  uiVisibleAntes: boolean;
  mallasUi: Mesh[];
  apaisado: Lienzo;
  retrato: Lienzo;
}

/**
 * Tablero de actividad de GitHub sobre la pantalla de la tablet: un plano hijo del hueso `tablet`
 * con una `CanvasTexture` que se redibuja con datos reales. Sustituye a la geometría fija `TB_UI`
 * del GLB (que se oculta pero sigue en la escena para que el mixer siga moviendo su morph, del
 * que se lee la orientación). Vive dentro del Canvas y no renderiza nada en React.
 */

export function TabletTablero({ apiRef, cubiertaRef, textos, locale }: Props) {
  const gl = useThree((s) => s.gl);
  const montaje = useRef<Montaje | null>(null);
  const datos = useRef<Actividad | null | undefined>(undefined);
  const tema = useRef<Tema | null>(null);
  const sucio = useRef(true);
  const textosRef = useRef(textos);
  const localeRef = useRef(locale);
  const retrato = useRef(false);
  const basePrevia = useRef<string | null>(null);
  const inicio = useRef(0);
  const ultimoDibujo = useRef(-1);

  useEffect(() => {
    textosRef.current = textos;
    localeRef.current = locale;
    sucio.current = true;
  }, [textos, locale]);

  // Datos: una sola petición, cancelable. Cualquier fallo deja el estado vacío neutro.
  useEffect(() => {
    const control = new AbortController();
    const t = window.setTimeout(() => {
      void cargarActividad(control.signal).then((d) => {
        if (control.signal.aborted) return;
        datos.current = d;
        sucio.current = true;
      });
    }, 0);
    return () => {
      window.clearTimeout(t);
      control.abort();
    };
  }, []);

  // Tema: se lee tras cargar la fuente y se relee al cambiar de paleta (clase de <html>).
  useEffect(() => {
    const leer = () => {
      tema.current = leerTemaDelDocumento();
      sucio.current = true;
    };
    leer();
    let vivo = true;
    // El canvas no dispara la carga de una fuente de next/font hasta que se usa: se pide a mano
    // (los pesos que dibuja el tablero) y se redibuja cuando llega.
    void document.fonts?.ready
      .then(() => Promise.all([500, 600, 700, 800].map((peso) => document.fonts.load(`${peso} 16px ${tema.current?.fuente ?? 'sans-serif'}`))))
      .then(() => {
        if (vivo) leer();
      })
      .catch(() => undefined);
    const obs = new MutationObserver(leer);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme'] });
    return () => {
      vivo = false;
      obs.disconnect();
    };
  }, []);

  // Al desmontar se devuelve la escena como estaba y se liberan texturas y geometrías.
  useEffect(
    () => () => {
      const m = montaje.current;
      if (!m) return;
      liberar(m.apaisado);
      liberar(m.retrato);
      if (m.ui) m.ui.visible = m.uiVisibleAntes;
      montaje.current = null;
    },
    [],
  );

  useFrame(({ clock }) => {
    const api = apiRef.current;
    if (!api) return;
    let m = montaje.current;
    if (m && m.escena !== api.scene) {
      liberar(m.apaisado);
      liberar(m.retrato);
      if (m.ui) m.ui.visible = m.uiVisibleAntes;
      m = montaje.current = null;
    }
    if (!m) {
      const hueso = api.scene.getObjectByName(PANTALLA.bone);
      if (!hueso) return;
      const max = gl.capabilities.getMaxAnisotropy();
      const a = crearLienzo(false, max);
      const r = crearLienzo(true, max);
      if (!a || !r) {
        if (a) liberar(a);
        if (r) liberar(r);
        return;
      }
      const ui = api.scene.getObjectByName(contrato.ui_vertical.malla) ?? null;
      m = montaje.current = {
        escena: api.scene,
        hueso,
        ui,
        uiVisibleAntes: ui?.visible ?? true,
        mallasUi: mallasUi(api.scene, contrato.ui_vertical.malla),
        apaisado: a,
        retrato: r,
      };
      hueso.add(a.malla, r.malla);
      if (ui) ui.visible = false;
      sucio.current = true;
    }

    const ahora = clock.elapsedTime;
    m.hueso.updateWorldMatrix(true, false);
    const visible = m.hueso.matrixWorld.getMaxScaleOnAxis() >= ESCALA_MINIMA;
    const vertical = esRetratoPorPeso(pesosUiVertical(m.mallasUi, contrato.ui_vertical.morph), retrato.current);
    if (vertical !== retrato.current) {
      retrato.current = vertical;
      sucio.current = true;
    }
    m.apaisado.malla.visible = visible && !vertical;
    m.retrato.malla.visible = visible && vertical;
    if (!visible) return;

    const base = api.ctrl.baseActiva;
    if (base !== basePrevia.current) {
      if (base && BASE_PRESENTAR.test(base)) inicio.current = ahora;
      basePrevia.current = base;
      sucio.current = true;
    }
    const t = tema.current;
    if (!t) return;
    if (cubiertaRef.current) return;

    const reducir = api.estado().reducir || (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    const animando = !reducir && base !== null && BASE_ANIMADA.test(base);
    if (!animando && !sucio.current) return;
    const revelado = ahora - inicio.current >= DURACION_REVELADO;
    const fps = revelado ? FPS_REPOSO : FPS_MAXIMOS;
    if (animando && !sucio.current && ultimoDibujo.current >= 0 && ahora - ultimoDibujo.current < 1 / fps) return;
    ultimoDibujo.current = ahora;
    sucio.current = false;

    const progreso = animando ? Math.min(1, (ahora - inicio.current) / DURACION_REVELADO) : 1;
    const lienzo = vertical ? m.retrato : m.apaisado;
    dibujarTablero(
      lienzo.ctx,
      lienzo.canvas.width,
      lienzo.canvas.height,
      datos.current ?? null,
      t,
      textosRef.current,
      { retrato: vertical, progreso, tiempo: animando ? ahora : 0 },
      localeRef.current,
    );
    lienzo.textura.needsUpdate = true;
  });

  return null;
}
