'use client';

import { Component, useEffect, useState, type ReactNode } from 'react';
import { Bloom, EffectComposer, ToneMapping } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import { HalfFloatType } from 'three';
import { useThree } from '@react-three/fiber';

/** Bloom sutil: solo lo que supera el umbral (visor, ojos, propulsor) brilla. */
export const BLOOM = { umbral: 0.9, intensidad: 0.7, radio: 0.6 } as const;

/** Si el composer no se puede crear, el robot sigue renderizando sin bloom (con el tone mapping de `gl`). */
class SinBloom extends Component<{ children: ReactNode }, { fallido: boolean }> {
  state = { fallido: false };
  static getDerivedStateFromError() {
    return { fallido: true };
  }
  componentDidCatch(error: Error) {
    console.warn('[RobotScene] bloom desactivado:', error.message);
  }
  render() {
    return this.state.fallido ? null : this.props.children;
  }
}

/** Ancho mínimo (px) para el bloom: el `lg` de Tailwind, donde empieza el escritorio. */
export const ANCHO_BLOOM = 1024;

const CONSULTAS = ['(hover: hover) and (pointer: fine)', '(any-pointer: coarse)', '(pointer: coarse)'] as const;

/**
 * Escritorio de verdad: ratón fino, ningún puntero táctil, sin puntos táctiles y ancho de escritorio.
 * No basta con `(pointer: coarse)`: varios móviles (Samsung, con lápiz, «sitio de escritorio»)
 * responden `fine` y con eso el bloom seguía activo y el robot parpadeaba en el celular.
 */
export function esEscritorio(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  const fino = window.matchMedia(CONSULTAS[0]).matches;
  const tactil =
    window.matchMedia(CONSULTAS[1]).matches ||
    window.matchMedia(CONSULTAS[2]).matches ||
    (window.navigator?.maxTouchPoints ?? 0) > 0;
  return fino && !tactil && window.innerWidth >= ANCHO_BLOOM;
}

function useEscritorio(): boolean {
  const [escritorio, setEscritorio] = useState(esEscritorio);
  useEffect(() => {
    const alCambiar = () => setEscritorio(esEscritorio());
    alCambiar();
    const listas = CONSULTAS.map((c) => window.matchMedia(c));
    listas.forEach((mq) => mq.addEventListener('change', alCambiar));
    window.addEventListener('resize', alCambiar);
    return () => {
      listas.forEach((mq) => mq.removeEventListener('change', alCambiar));
      window.removeEventListener('resize', alCambiar);
    };
  }, []);
  return escritorio;
}

/** Renderizar a un búfer half float exige una de estas extensiones; sin ellas, sin bloom. */
export function admiteHalfFloat(gl: { extensions: { has(nombre: string): boolean } }): boolean {
  return gl.extensions.has('EXT_color_buffer_float') || gl.extensions.has('EXT_color_buffer_half_float');
}

/**
 * Bloom + ACES. Búfer HalfFloat para conservar el alfa del lienzo transparente y el HDR del
 * umbral. Solo en escritorio (`esEscritorio`): en GPU móviles el composer HalfFloat hacía parpadear
 * al robot (12 dic 2026); allí se renderiza sin composer, con el ACES del propio renderer. Montar
 * solo con el bucle activo.
 */
export function PostProceso() {
  const escritorio = useEscritorio();
  const gl = useThree((s) => s.gl);
  if (!escritorio || !admiteHalfFloat(gl)) return null;
  return (
    <SinBloom>
      <EffectComposer
        frameBufferType={HalfFloatType}
        multisampling={4}
        enableNormalPass={false}
      >
        <Bloom
          mipmapBlur
          luminanceThreshold={BLOOM.umbral}
          intensity={BLOOM.intensidad}
          radius={BLOOM.radio}
        />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      </EffectComposer>
    </SinBloom>
  );
}
