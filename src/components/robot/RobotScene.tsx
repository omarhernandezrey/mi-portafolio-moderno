'use client';

import { Component, Suspense, useCallback, useEffect, useRef, useState, type ErrorInfo, type MutableRefObject, type ReactNode, type RefObject } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import { ACESFilmicToneMapping } from 'three';
import { RobotModel, type RobotApi } from './RobotModel';
import { TabletScreenAnchor } from './TabletScreenAnchor';
import { TabletTablero, type TableroProps } from './TabletTablero';
import { detectarWebGL } from '@/lib/robot/webgl';
import { chatCentrado } from '@/lib/robot/companion/elegirPosicion';
import { usePunteroTactil } from './punteroTactil';

/**
 * Caja del robot medida en el navegador sobre la malla deformada (Reposo_Flotar):
 * Y 0.065 → 1.861 (antena incluida), X ±0.71. Y arriba, mira a +Z. Con Tablet_Sostener (reposo
 * actual) la tablet queda dentro de la caja: comprobado en el navegador a 1093 y 457 px de ancho.
 */
const CAJA = { centroY: 0.96, medioAlto: 0.92, medioAncho: 0.74 } as const;
/** Holgura para gestos que abren los brazos y para la flotación. */
const MARGEN = 1.12;
const FOV = 30;
/** Exposición del mapeo de tonos ACES del renderer. Sin composer ni bloom: hacían parpadear al robot. */
const EXPOSICION = 1.05;
const CAMARA_INICIAL: [number, number, number] = [0, CAJA.centroY, 4.2];

/**
 * Primer plano "tablet + cara", dictado por la tablet (v07, medida en Tablet_Conversar:
 * pantalla 0.549 m de ancho, Y 0.30 → 0.637, plano z≈0.35; muñecas en x ±0.36). Ancho visible
 * fijo en ese plano para que la pantalla ocupe ~76 % del escenario y se vean las manos en los
 * cantos; el encuadre se apoya bajo la tablet y muestra encima toda la cara que quepa
 * (completa en escenarios verticales). `medioAltoMinimo` evita que en apaisados bajos (móvil en
 * horizontal, escritorio con zoom alto) el ajuste por ancho deje la cabecera de la tablet fuera:
 * el plano llega al menos a 0.27 + 2·0.21 = 0.69 m, por encima del borde superior (0.637).
 * En teléfonos en vertical (`anchoVisibleMovil`) la cámara se acerca más: la pantalla ocupa ~91 %
 * del ancho para que la conversación tenga altura legible; a cambio, las manos quedan recortadas en
 * los cantos. Entre `aspectoTelefono` y `aspectoTablet` vuelve poco a poco a `anchoVisible`: una
 * tablet vertical ya tiene sitio de sobra y conserva la cara.
 */
const PRIMER_PLANO = { anchoVisible: 0.72, anchoVisibleMovil: 0.6, aspectoTelefono: 0.56, aspectoTablet: 0.75, planoZ: 0.35, baseY: 0.27, techoCentroY: 0.85, medioAltoMinimo: 0.21 } as const;
/**
 * Fuera de escritorio y en vertical el chat ocupa la pantalla del teléfono: si la tablet se apoya justo en el
 * borde inferior del lienzo, la barra de gestos, las esquinas redondeadas y la barra inferior del
 * navegador tapan el campo de texto. Se deja por debajo de `baseY` esta fracción del alto visible.
 */
const AIRE_INFERIOR_MOVIL = 0.14;
/**
 * En escritorio el lienzo ocupa toda la pantalla (apaisado): el primer plano se ajusta por alto
 * como en un escenario de aspecto `aspecto` (el robot queda entero a los lados). La tablet manda:
 * se apoya en `baseY` (con aire por debajo) y encima se ve la cara; el casco puede recortarse
 * arriba para que la pantalla del chat se lea grande.
 */
const ESCRITORIO = { aspecto: 0.7, baseY: 0.17 } as const;
/*
 * Escritorio con ratón: con el encuadre por alto la conversación medía 164 px a 1366×768 y 211 px a
 * 1920×1080. La cámara se acerca lo justo para que la pantalla de la tablet (`altoPantalla` m) mida
 * `altoMinPx` px de alto: el diálogo ocupa 0,848 de ese alto y su cabecera, aviso y formulario suman
 * 90 px, así que la conversación visible mide ~334 px (falla 3: ≥320). Si el canto superior del marco
 * se saldría del lienzo, la vista sube lo justo (ver `AIRE_MARCO_TACTIL`); el casco queda fuera. Por
 * encima de ~1530 px de alto no actúa y vuelve a verse la cara.
 */
const ESCRITORIO_BAJO = { altoPantalla: 0.337, altoMinPx: 500 } as const;
/*
 * Escritorio táctil (tablet en horizontal, ≥1024 px): sin ratón no hace falta ver el robot
 * entero, así que el ancho visible es el del primer plano (la tablet llena ~80 % del alto en
 * apaisados bajos) y la base es la de escritorio, porque en esa pose la tablet queda más abajo.
 * En tablets grandes (iPad Pro) la pantalla no pasa de `anchoMaxPx` px de ancho: el chat no se
 * estira a 1000 px y por encima vuelve a verse la cara.
 */
const TACTIL = { anchoMaxPx: 780, anchoPantalla: 0.549 } as const;

/**
 * Primer plano con la tablet en RETRATO (clips `*_Vertical`, teléfonos y tablets en vertical). Se encuadra el
 * MARCO completo de la tablet, no la pantalla. Medidas del GLB v13 en `Tablet_Conversar_Vertical`
 * (coordenadas glTF Y-up): marco x -0.189 → 0.191 (0.380 m de ancho), y 0.164 → 0.752 (0.588 m de alto),
 * cara frontal en z 0.425; la pantalla útil (x ±0.1442, y 0.209 → 0.707, z 0.4005) queda dentro. La cámara se
 * acerca hasta que el marco ocupe `ocupacionAncho` del ancho visible (en 375×812, ~92 %: la pantalla mide ~260 px
 * de ancho) y el chat siga el marco por la proyección de las esquinas de la pantalla.
 * Si el lienzo es poco alto (375×667, tablet 768×1024) manda el alto: el marco debe caber con
 * `AIRE_INFERIOR_MOVIL` bajo su base (barra de gestos) y `margenSuperior` arriba, es decir que el alto visible
 * es al menos 0.588 / (1 − 0.14 − 0.035) = 0.71 m. La cabeza del robot queda fuera del encuadre si hace falta.
 */
const RETRATO = { medioAnchoMarco: 0.191, altoMarco: 0.588, baseMarco: 0.164, planoZ: 0.425, ocupacionAncho: 0.92, margenSuperior: 0.035 } as const;
/**
 * Teléfono en horizontal (fuera de escritorio, aspecto ≥ 1). Marco de la tablet apaisada en `Tablet_Conversar`
 * (x ±0.294, y 0.309 → 0.674, cara frontal z 0.419): el alto visible deja `margen` del lienzo arriba y abajo y se
 * centra en el marco. Hace falta porque con baseY 0.27 y medio alto 0.21 el canto superior quedaba a ~2 % del borde.
 */
const APAISADO_MOVIL = { altoMarco: 0.365, centroY: 0.4915, planoZ: 0.419, margen: 0.04 } as const;

/** Aire (fracción del alto visible) sobre el marco de la tablet apaisada en escritorio (táctil o con ratón); cubre la perspectiva del marco, más cercano que el plano. */
const AIRE_MARCO_TACTIL = 0.032;

/*
 * Falla 4 (cara cortada). Con el chat abierto la cabeza se inclina hacia la cámara (`inclinarEnMundo`) para que los
 * ojos asomen por encima del marco. Grados por familia de encuadre, medidos en el GLB v13 con el banco de
 * `scripts/robot/ojos-cara/` (peor caso en tres instantes del clip, sin que la cara cruce el bisel): en escritorio la
 * ventana es 49–57° a 1440×900, 36–57° a 1920×1080 y 56–57° a 1024×768 táctil; en retrato, 40–42° de 375 a 430 px.
 * En móvil en horizontal no hay ángulo que baste (parcial: hace falta bajar la cabeza en Blender).
 */
const ASOMAR_GRADOS = { escritorio: 56, retrato: 41, apaisadoMovil: 56 } as const;
/**
 * En escritorio la vista sube, con la misma distancia (la falla 3 no cambia), hasta dejar el canto inferior del marco a
 * esta fracción del alto del lienzo: encima queda sitio para los ojos.
 */
const AIRE_MARCO_ABAJO = 0.015;
/**
 * Retrato: en 375×812 la cara asomada cabe de alto sobre la tablet (de ancho no: la cabeza es más ancha que un
 * teléfono y un 30 % de los ojos queda fuera por los lados; ver docs/bot-ventas.md, fila 46). En lienzos más anchos o altos (768×1024) la cámara no se
 * acerca más que en 375×812, siempre que la pantalla útil (0.2884 m de ancho, plano z 0.4005) mida al menos
 * `pantallaMinPx` de ancho, lo que mide en 375×812. En teléfonos bajos (375×667, 320×568) manda la legibilidad del chat.
 */
const CARA_RETRATO = { aspecto: 375 / 812, anchoPantalla: 0.2884, planoPantalla: 0.4005, pantallaMinPx: 256 } as const;
const GRADO = Math.PI / 180;

/** Modo del encuadre: escritorio (≥1024 px), puntero táctil, alto del lienzo en px y tablet en retrato. */
export interface ModoEncuadre {
  escritorio?: boolean;
  tactil?: boolean;
  altoPx?: number;
  /** Tablet en retrato. Solo actúa fuera de escritorio (ver `chatVertical`). */
  vertical?: boolean;
}
/** Profundidad extra (m) hacia la cámara del encuadre completo. */
const PROFUNDIDAD_COMPLETA = 0.55;

interface CajaEncuadre {
  centroY: number;
  medioAlto: number;
  medioAncho: number;
}

function distanciaCaja(caja: CajaEncuadre, profundidad: number, aspecto: number, fovGrados: number): number {
  const tan = Math.tan(((fovGrados * Math.PI) / 180) / 2);
  const porAlto = caja.medioAlto / tan;
  const porAncho = caja.medioAncho / (tan * Math.max(aspecto, 0.1));
  return Math.max(porAlto, porAncho) * MARGEN + profundidad;
}

/** Distancia mínima para que la caja completa quepa en alto y en ancho con el aspecto dado. */
export function distanciaEncuadre(aspecto: number, fovGrados = FOV): number {
  return distanciaCaja(CAJA, PROFUNDIDAD_COMPLETA, aspecto, fovGrados);
}

/** Rapidez (1/s) con la que el zoom suavizado sigue al objetivo. */
export const ZOOM_SUAVIZADO = 4;

const suave = (t: number): number => {
  const x = Math.min(Math.max(t, 0), 1);
  return x * x * (3 - 2 * x);
};

/**
 * Posición de la cámara (mira al punto (0, y, 0)) para un aspecto y un zoom 0..1:
 * interpola con smoothstep entre el encuadre completo y el primer plano tablet + cara.
 */
export function primerPlano(aspecto: number, fovGrados = FOV, { escritorio = false, tactil = false, altoPx, vertical = false }: ModoEncuadre = {}): { y: number; distancia: number } {
  const tan = Math.tan(((fovGrados * Math.PI) / 180) / 2);
  if (vertical && !escritorio) {
    const anchoMarco = RETRATO.medioAnchoMarco / RETRATO.ocupacionAncho;
    const porAncho = anchoMarco / Math.max(aspecto, 0.1);
    const porAltoRetrato = RETRATO.altoMarco / (2 * (1 - AIRE_INFERIOR_MOVIL - RETRATO.margenSuperior));
    // Falla 4: no más cerca que en 375×812 (la cara cabe), sin que la pantalla baje de `pantallaMinPx` de ancho.
    const topePantalla = altoPx
      ? (CARA_RETRATO.anchoPantalla * altoPx) / (2 * CARA_RETRATO.pantallaMinPx) - (RETRATO.planoZ - CARA_RETRATO.planoPantalla) * tan
      : 0;
    const porCara = Math.min(anchoMarco / CARA_RETRATO.aspecto, topePantalla);
    const medioAlto = Math.max(porAncho, porAltoRetrato, porCara);
    return {
      y: RETRATO.baseMarco - AIRE_INFERIOR_MOVIL * 2 * medioAlto + medioAlto,
      distancia: medioAlto / tan + RETRATO.planoZ,
    };
  }
  if (!escritorio && aspecto >= 1) {
    const { anchoVisible: lejos } = PRIMER_PLANO;
    const medioAlto = Math.max(lejos / 2 / aspecto, APAISADO_MOVIL.altoMarco / (2 * (1 - 2 * APAISADO_MOVIL.margen)));
    return { y: APAISADO_MOVIL.centroY, distancia: medioAlto / tan + APAISADO_MOVIL.planoZ };
  }
  const lejosEscritorio = escritorio && !tactil;
  const efectivo = lejosEscritorio ? Math.min(aspecto, ESCRITORIO.aspecto) : aspecto;
  const { anchoVisible: lejos, anchoVisibleMovil: cerca, aspectoTelefono, aspectoTablet } = PRIMER_PLANO;
  const haciaTablet = Math.min(Math.max((aspecto - aspectoTelefono) / (aspectoTablet - aspectoTelefono), 0), 1);
  const anchoVisible = lejosEscritorio ? lejos : cerca + (lejos - cerca) * haciaTablet;
  // Pantalla en px = anchoPantalla / (2·medioAlto·aspecto) · altoPx·aspecto: el tope solo depende del alto.
  const topeTactil = escritorio && tactil && altoPx ? (TACTIL.anchoPantalla * altoPx) / (2 * TACTIL.anchoMaxPx) : 0;
  const porAlto = Math.max(anchoVisible / 2 / Math.max(efectivo, 0.1), PRIMER_PLANO.medioAltoMinimo, topeTactil);
  // Con ratón y poco alto: medioAlto ≤ altoPantalla·altoPx / (2·altoMinPx), sin pasar del primer plano táctil.
  const cercaRaton = Math.max(lejos / 2 / Math.max(aspecto, 0.1), PRIMER_PLANO.medioAltoMinimo);
  const medioAltoVisible =
    lejosEscritorio && altoPx
      ? Math.max(Math.min(porAlto, (ESCRITORIO_BAJO.altoPantalla * altoPx) / (2 * ESCRITORIO_BAJO.altoMinPx)), cercaRaton)
      : porAlto;
  // Solo en vertical: en horizontal el alto visible apenas da para la tablet y las barras van a los lados.
  const aire = escritorio || aspecto >= 1 ? 0 : AIRE_INFERIOR_MOVIL * 2 * medioAltoVisible;
  const y = Math.min((escritorio ? ESCRITORIO.baseY : PRIMER_PLANO.baseY) - aire + medioAltoVisible, PRIMER_PLANO.techoCentroY);
  // Escritorio (p. ej. táctil a 1280×720, o con ratón y la pantalla a `altoMinPx`): el alto visible lo fija la pantalla y,
  // apoyado en `baseY`, el canto superior del marco rozaba o pasaba el borde del lienzo. Solo si hace falta, se sube la
  // vista lo justo para dejar `AIRE_MARCO_TACTIL` sobre el marco, medido a su profundidad (más cercano que `planoZ`).
  const medioAltoMarco = medioAltoVisible - (APAISADO_MOVIL.planoZ - PRIMER_PLANO.planoZ) * tan;
  const marcoArriba = APAISADO_MOVIL.centroY + APAISADO_MOVIL.altoMarco / 2;
  const yConAire = escritorio ? marcoArriba + 2 * AIRE_MARCO_TACTIL * medioAltoMarco - medioAltoMarco : y;
  // Falla 4: en escritorio la vista sube hasta dejar el canto inferior del marco a `AIRE_MARCO_ABAJO` del borde; encima asoman los ojos.
  const marcoAbajo = APAISADO_MOVIL.centroY - APAISADO_MOVIL.altoMarco / 2;
  const yOjos = escritorio ? Math.min(marcoAbajo + (1 - 2 * AIRE_MARCO_ABAJO) * medioAltoMarco, PRIMER_PLANO.techoCentroY) : y;
  return {
    y: Math.max(y, yConAire, yOjos),
    distancia: medioAltoVisible / tan + PRIMER_PLANO.planoZ,
  };
}

/**
 * Inclinación (rad) de la cabeza hacia la cámara en el primer plano (falla 4), por familia de encuadre, con las mismas
 * ramas que `primerPlano`. `Encuadre` la escala con el zoom suavizado. 0 si el aspecto no es válido.
 */
export function cabeceoAsomar(aspecto: number, { escritorio = false, vertical = false }: ModoEncuadre = {}): number {
  if (!Number.isFinite(aspecto) || aspecto <= 0) return 0;
  if (escritorio) return ASOMAR_GRADOS.escritorio * GRADO;
  if (vertical) return ASOMAR_GRADOS.retrato * GRADO;
  return aspecto >= 1 ? ASOMAR_GRADOS.apaisadoMovil * GRADO : 0;
}

export function posicionCamara(aspecto: number, z: number, modo: ModoEncuadre = {}): { y: number; distancia: number } {
  const k = suave(z);
  const completa = distanciaEncuadre(aspecto);
  const cerca = primerPlano(aspecto, FOV, modo);
  return {
    y: CAJA.centroY + (cerca.y - CAJA.centroY) * k,
    distancia: completa + (cerca.distancia - completa) * k,
  };
}

/**
 * Coloca la cámara en cada fotograma a partir del tamaño actual (así el resize y el zoom
 * no se pelean) y suaviza el zoom hacia `api.zoom()`. Sin API (cargando) el zoom es 0.
 * Con movimiento reducido el zoom corta (sin transición). Publica el zoom suavizado.
 */
function Encuadre({
  apiRef,
  zoomSuaveRef,
  escritorioRef,
  verticalRef,
}: {
  apiRef: MutableRefObject<RobotApi | null>;
  zoomSuaveRef: MutableRefObject<number>;
  escritorioRef: MutableRefObject<boolean | undefined>;
  verticalRef: MutableRefObject<boolean>;
}) {
  const tactil = usePunteroTactil();
  useFrame(({ camera, size }, delta) => {
    if (!size.height) return;
    const api = apiRef.current;
    const objetivo = api?.zoom() ?? 0;
    const dt = Math.min(Math.max(delta, 0), 0.1);
    const z = zoomSuaveRef.current;
    zoomSuaveRef.current = api?.estado().reducir ? objetivo : z + (objetivo - z) * (1 - Math.exp(-ZOOM_SUAVIZADO * dt));
    const aspecto = size.width / size.height;
    const modo = { escritorio: escritorioRef.current ?? chatCentrado(size.width), tactil: tactil.current, altoPx: size.height, vertical: verticalRef.current };
    const { y, distancia } = posicionCamara(aspecto, zoomSuaveRef.current, modo);
    camera.position.set(0, y, distancia);
    camera.lookAt(0, y, 0);
    // Falla 4: la cabeza se asoma sobre la tablet a la par que se acerca la cámara.
    api?.setAsomar(cabeceoAsomar(aspecto, modo) * suave(zoomSuaveRef.current));
  });
  return null;
}

export { detectarWebGL };

interface BoundaryProps {
  children: ReactNode;
  fallback: ReactNode;
  onError?: (error: Error) => void;
}

/** Un fallo de WebGL o del GLB no debe romper la página. */
class SceneErrorBoundary extends Component<BoundaryProps, { fallido: boolean }> {
  state = { fallido: false };

  static getDerivedStateFromError() {
    return { fallido: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[RobotScene]', error, info.componentStack);
    this.props.onError?.(error);
  }

  render() {
    return this.state.fallido ? this.props.fallback : this.props.children;
  }
}

export interface RobotSceneProps {
  onReady?: (api: RobotApi | null) => void;
  /** Se avisa (una vez) cuando el navegador no tiene WebGL. */
  onUnsupported?: () => void;
  onError?: (error: Error) => void;
  className?: string;
  /** Superficie HTML que se proyecta sobre la pantalla de la tablet (la mueve el ancla cada frame). */
  pantallaRef?: RefObject<HTMLDivElement | null>;
  /**
   * Modo escritorio decidido por quien monta la escena con el ancho de la ventana (el mismo que
   * usan las clases `lg:`). Sin él se deduce del ancho del lienzo, que excluye la barra de
   * desplazamiento: con 1024 px de ventana el lienzo mide ~1013 y caería en el encuadre móvil.
   */
  escritorio?: boolean;
  /** Tablet en retrato (`chatVertical`): encuadre y proyección de la pantalla en vertical. */
  vertical?: boolean;
  /** Textos y idioma del tablero de actividad. Sin ellos se conservan las gráficas fijas del GLB. */
  tablero?: TableroProps;
  /** `true` mientras el chat HTML cubre la tablet: el tablero deja de redibujarse. */
  tableroCubierto?: boolean;
}

type Soporte = 'comprobando' | 'si' | 'no';

export default function RobotScene({ onReady, onUnsupported, onError, className, pantallaRef, escritorio, vertical = false, tablero, tableroCubierto = false }: RobotSceneProps) {
  const [soporte, setSoporte] = useState<Soporte>('comprobando');
  const [visible, setVisible] = useState(true);
  const apiRef = useRef<RobotApi | null>(null);
  const zoomSuaveRef = useRef(0);
  // La leen la cámara y el ancla en cada fotograma: una ref evita recrear nada al cambiar.
  const escritorioRef = useRef(escritorio);
  useEffect(() => {
    escritorioRef.current = escritorio;
  }, [escritorio]);
  const verticalRef = useRef(vertical);
  useEffect(() => {
    verticalRef.current = vertical;
  }, [vertical]);
  const cubiertaRef = useRef(tableroCubierto);
  useEffect(() => {
    cubiertaRef.current = tableroCubierto;
  }, [tableroCubierto]);
  const onReadyRef = useRef(onReady);
  useEffect(() => {
    onReadyRef.current = onReady;
  }, [onReady]);
  // Guarda la API para el zoom de cámara y reenvía al padre.
  const alListo = useCallback((api: RobotApi | null) => {
    apiRef.current = api;
    onReadyRef.current?.(api);
  }, []);

  useEffect(() => {
    const ok = detectarWebGL();
    setSoporte(ok ? 'si' : 'no');
    if (!ok) onUnsupported?.();
    // Solo al montar: onUnsupported no debe reiniciar la detección.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const alCambiar = () => setVisible(!document.hidden);
    alCambiar();
    document.addEventListener('visibilitychange', alCambiar);
    return () => document.removeEventListener('visibilitychange', alCambiar);
  }, []);

  const aviso = (texto: string) => (
    <p role="status" className="flex h-full items-center justify-center px-4 text-center text-sm text-text-muted">
      {texto}
    </p>
  );

  return (
    <div className={className}>
      {soporte === 'no' && aviso('Este navegador no tiene WebGL: el robot 3D no se puede mostrar.')}
      {soporte === 'si' && (
        <SceneErrorBoundary fallback={aviso('No se pudo cargar el robot 3D.')} onError={onError}>
          <Canvas
            dpr={[1, 1.5]}
            gl={{ antialias: true, powerPreference: 'low-power', toneMapping: ACESFilmicToneMapping, toneMappingExposure: EXPOSICION }}
            frameloop={visible ? 'always' : 'never'}
            camera={{ position: CAMARA_INICIAL, fov: FOV, near: 0.1, far: 50 }}
          >
            <Encuadre apiRef={apiRef} zoomSuaveRef={zoomSuaveRef} escritorioRef={escritorioRef} verticalRef={verticalRef} />
            <TabletScreenAnchor apiRef={apiRef} zoomSuaveRef={zoomSuaveRef} pantallaRef={pantallaRef} escritorioRef={escritorioRef} verticalRef={verticalRef} />
            {tablero && <TabletTablero apiRef={apiRef} cubiertaRef={cubiertaRef} textos={tablero.textos} locale={tablero.locale} />}
            <hemisphereLight args={['white', 'gray', 0.6]} />
            <directionalLight position={[2, 4, 3]} intensity={1.6} />
            {/* Luz de contorno trasera-superior: perfila el casco y los hombros contra el fondo. */}
            <directionalLight position={[-2.5, 3.5, -3]} intensity={1.1} color="white" />
            {/* Entorno generado en local con Lightformers: sin HDR externo. */}
            <Environment resolution={256} frames={1}>
              <Lightformer form="rect" intensity={2} position={[0, 5, -2]} scale={[10, 4, 1]} color="white" />
              <Lightformer form="rect" intensity={1.2} position={[-5, 1.5, 2]} rotation-y={Math.PI / 2} scale={[8, 3, 1]} color="white" />
              <Lightformer form="rect" intensity={0.8} position={[5, 1, 3]} rotation-y={-Math.PI / 2} scale={[8, 3, 1]} color="white" />
              {/* Franja frontal estrecha: da un brillo limpio y alargado al cristal del visor. */}
              <Lightformer form="rect" intensity={1.4} position={[0, 1.2, 4]} scale={[7, 0.5, 1]} color="white" />
              {/* Anillo suave sobre la cabeza: relleno cenital sin dureza. */}
              <Lightformer form="ring" intensity={1} position={[0, 4, 1]} rotation-x={Math.PI / 2} scale={3} color="white" />
            </Environment>
            <Suspense fallback={null}>
              <RobotModel onReady={alListo} zoomSuaveRef={zoomSuaveRef} />
            </Suspense>
          </Canvas>
        </SceneErrorBoundary>
      )}
    </div>
  );
}
