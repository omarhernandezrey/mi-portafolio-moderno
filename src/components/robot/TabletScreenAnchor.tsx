'use client';

import { useRef, type MutableRefObject, type RefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import { Vector3, type Object3D } from 'three';
import {
  PANTALLA,
  aspectoCoherente,
  esquinasLocales,
  orientacionDeBase,
  estaDeFrente,
  homografiaMatrix3d,
  ndcAPixeles,
  tamanoNatural,
  type Cuadrilatero,
  type Punto,
} from '@/lib/robot/tabletScreen';
import { chatCentrado } from '@/lib/robot/companion/elegirPosicion';
import type { RobotApi } from './RobotModel';
import { densidadDeEscritorio, usePunteroTactil } from './punteroTactil';

/** Zoom suavizado a partir del cual la pantalla está asentada y se congela el tamaño natural. */
const ZOOM_ASENTADO = 0.98;
/** Con el hueso por debajo de esta escala la tablet está (casi) guardada. */
const ESCALA_MINIMA = 0.5;
/** Estimación del ancho natural (fracción del alto del canvas) antes de congelarlo. */
const ESTIMACION_ANCHO = 0.4;
/** Igual en retrato (móvil vertical): el ancho natural es ~90 % del ancho del canvas (ver `RETRATO` en RobotScene). */
const ESTIMACION_ANCHO_VERTICAL = 0.9;
/**
 * En escritorio el contenido se maqueta más grande y la homografía lo reduce a la pantalla:
 * cabe más (mensajes, entrada) y el texto no se ve ampliado. En móvil y tablet, 1:1. Con pantalla
 * táctil (tablet apaisada ≥1024 px) también 1:1: reducir dejaría los controles por debajo de 44 px.
 */
const DENSIDAD_ESCRITORIO = 0.8;

interface Props {
  apiRef: MutableRefObject<RobotApi | null>;
  zoomSuaveRef: MutableRefObject<number>;
  pantallaRef?: RefObject<HTMLDivElement | null>;
  /** Modo escritorio impuesto desde fuera (ver `RobotScene`); sin valor se deduce del lienzo. */
  escritorioRef?: MutableRefObject<boolean | undefined>;
  /** Tablet en retrato (móvil o tablet en vertical): esquinas, aspecto y estimación cambian. */
  verticalRef?: MutableRefObject<boolean>;
}

/**
 * Dentro del Canvas: cada fotograma proyecta las 4 esquinas de la pantalla de la tablet con la
 * cámara real y escribe la homografía (`matrix3d`) directamente en el DOM, sin re-render de React.
 * Se monta después de `Encuadre` (prioridad 0: así no desactiva el render automático).
 */
export function TabletScreenAnchor({ apiRef, zoomSuaveRef, pantallaRef, escritorioRef, verticalRef }: Props) {
  const hueso = useRef<Object3D | null>(null);
  const escenaVista = useRef<Object3D | null>(null);
  const ancho = useRef<{ w: number; h: number; ancho: number; alto: number; vertical: boolean } | null>(null);
  const esquinas = useRef(esquinasLocales().map(() => new Vector3()));
  const locales = useRef(esquinasLocales());
  const orientacion = useRef(false);
  const orientacionInicial = useRef(false);
  /** Cambió la orientación y el quad aún no tiene la forma de la nueva pantalla (el hueso hace el fundido). */
  const girando = useRef(false);
  const enCamara = useRef(new Vector3());
  // Última escritura en el DOM: solo se toca el estilo cuando cambia.
  const escrito = useRef({ transform: '', width: '', height: '' });
  // El tipo de puntero puede cambiar (tablet con teclado y ratón): se sigue con la media query.
  const tactil = usePunteroTactil();

  useFrame(({ camera, size }) => {
    const el = pantallaRef?.current;
    if (!el) return;
    const ocultar = () => {
      if (el.style.visibility !== 'hidden') el.style.visibility = 'hidden';
    };
    const api = apiRef.current;
    if (!api || !size.width || !size.height) return ocultar();
    if (escenaVista.current !== api.scene) {
      escenaVista.current = api.scene;
      hueso.current = api.scene.getObjectByName(PANTALLA.bone) ?? null;
    }
    const bone = hueso.current;
    if (!bone) return ocultar();
    // La orientación sale de la base REALMENTE activa, no de la pedida: así las esquinas cambian cuando
    // el rig empieza el clip de la otra orientación. `verticalRef` solo siembra el estado inicial.
    if (!orientacionInicial.current) {
      orientacionInicial.current = true;
      orientacion.current = verticalRef?.current ?? false;
      locales.current = esquinasLocales(orientacion.current);
    }
    const vertical = orientacionDeBase(api.ctrl.baseActiva, orientacion.current);
    if (vertical !== orientacion.current) {
      orientacion.current = vertical;
      locales.current = esquinasLocales(vertical);
      girando.current = true;
    }

    // Las matrices del mundo solo se refrescan en el render: se actualizan aquí antes de proyectar.
    camera.updateMatrixWorld();
    bone.updateWorldMatrix(true, false);
    if (bone.matrixWorld.getMaxScaleOnAxis() < ESCALA_MINIMA) return ocultar();

    const proyectar = (i: number): Punto | null => {
      const v = esquinas.current[i];
      const [x, y, z] = locales.current[i];
      v.set(x, y, z).applyMatrix4(bone.matrixWorld);
      // Detrás de la cámara (espacio de cámara: -Z es hacia delante).
      if (enCamara.current.copy(v).applyMatrix4(camera.matrixWorldInverse).z >= -camera.near) return null;
      v.project(camera);
      return ndcAPixeles(v.x, v.y, size.width, size.height);
    };
    const p0 = proyectar(0);
    const p1 = proyectar(1);
    const p2 = proyectar(2);
    const p3 = proyectar(3);
    if (!p0 || !p1 || !p2 || !p3) return ocultar();
    const quad: Cuadrilatero = [p0, p1, p2, p3];
    if (!estaDeFrente(quad)) return ocultar();
    // Con el giro a medias (fundido entre poses) el quad está deformado: ni se muestra ni se congela
    // hasta que su relación de aspecto es la de la orientación. Desde el reposo en retrato también.
    const coherente = aspectoCoherente(quad, vertical);
    if (coherente) girando.current = false;
    else if (girando.current || vertical) return ocultar();

    // Tamaño natural: se congela con la pantalla asentada y se recalcula si cambia el canvas.
    let congelado = ancho.current;
    if (congelado && (congelado.w !== size.width || congelado.h !== size.height || congelado.vertical !== vertical)) congelado = ancho.current = null;
    if (!congelado && coherente && zoomSuaveRef.current >= ZOOM_ASENTADO) {
      const t = tamanoNatural(quad, vertical);
      if (t.width > 1) congelado = ancho.current = { w: size.width, h: size.height, ancho: t.width, alto: t.height, vertical };
    }
    const densidad = densidadDeEscritorio(escritorioRef?.current ?? chatCentrado(size.width), tactil.current) ? DENSIDAD_ESCRITORIO : 1;
    const anchoBase = congelado?.ancho ?? (vertical ? size.width * ESTIMACION_ANCHO_VERTICAL : size.height * ESTIMACION_ANCHO);
    const altoBase = congelado?.alto ?? tamanoNatural([{ x: 0, y: 0 }, { x: anchoBase, y: 0 }, { x: anchoBase, y: 1 }, { x: 0, y: 1 }], vertical).height;
    const anchoNat = Math.round(anchoBase / densidad);
    const altoNat = Math.round(altoBase / densidad);

    const matriz = homografiaMatrix3d(anchoNat, altoNat, quad);
    if (!matriz) return ocultar();
    const anchoPx = `${anchoNat}px`;
    const altoPx = `${altoNat}px`;
    const ult = escrito.current;
    if (ult.width !== anchoPx) el.style.width = ult.width = anchoPx;
    if (ult.height !== altoPx) el.style.height = ult.height = altoPx;
    if (ult.transform !== matriz) el.style.transform = ult.transform = matriz;
    if (el.style.visibility !== 'visible') el.style.visibility = 'visible';
  });
  return null;
}
