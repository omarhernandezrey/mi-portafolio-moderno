'use client';

import { Component, useEffect, useState, type ReactNode } from 'react';
import { Bloom, EffectComposer, ToneMapping } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import { HalfFloatType } from 'three';
import { useThree } from '@react-three/fiber';

/** Bloom sutil: solo lo que supera el umbral (visor, ojos, propulsor) brilla. */
export const BLOOM = { umbral: 0.9, intensidad: 0.7, radio: 0.6 } as const;
/** En táctil el bloom (solo el bloom) se calcula a media resolución: menos relleno de píxeles y batería. */
export const ESCALA_TACTIL = 0.5;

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

/** Lectura síncrona (con guarda SSR) para que el composer no se cree dos veces al montar. */
const leerTactil = (): boolean => typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches;

function useTactil(): boolean {
  const [tactil, setTactil] = useState(leerTactil);
  useEffect(() => {
    const mq = window.matchMedia('(pointer: coarse)');
    const alCambiar = () => setTactil(mq.matches);
    alCambiar();
    mq.addEventListener('change', alCambiar);
    return () => mq.removeEventListener('change', alCambiar);
  }, []);
  return tactil;
}

/** Renderizar a un búfer half float exige una de estas extensiones; sin ellas, sin bloom. */
export function admiteHalfFloat(gl: { extensions: { has(nombre: string): boolean } }): boolean {
  return gl.extensions.has('EXT_color_buffer_float') || gl.extensions.has('EXT_color_buffer_half_float');
}

/**
 * Bloom + ACES. Búfer HalfFloat para conservar el alfa del lienzo transparente y el HDR del
 * umbral. En táctil: sin multisampling y bloom Kawase a media resolución (`resolutionScale` del
 * efecto; con `mipmapBlur` esa propiedad no aplica, y la del composer escalaría toda la escena).
 * Montar solo con el bucle activo.
 */
export function PostProceso() {
  const tactil = useTactil();
  const gl = useThree((s) => s.gl);
  if (!admiteHalfFloat(gl)) return null;
  return (
    <SinBloom>
      <EffectComposer
        frameBufferType={HalfFloatType}
        multisampling={tactil ? 0 : 4}
        enableNormalPass={false}
      >
        <Bloom
          mipmapBlur={!tactil}
          resolutionScale={tactil ? ESCALA_TACTIL : undefined}
          luminanceThreshold={BLOOM.umbral}
          intensity={BLOOM.intensidad}
          radius={BLOOM.radio}
        />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      </EffectComposer>
    </SinBloom>
  );
}
