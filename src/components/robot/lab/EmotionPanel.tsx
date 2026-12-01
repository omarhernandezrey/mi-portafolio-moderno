'use client';

import { useState } from 'react';
import { EMOCIONES, type EmocionId } from '@/lib/robot/emotionDefs';
import { BTN, BTN_ACTIVO, Deslizador, Grupo } from './LabUi';

export function EmotionPanel({
  actual,
  onExpresar,
  onLimpiar,
}: {
  actual: EmocionId | null;
  onExpresar: (id: EmocionId, intensidad: number) => void;
  onLimpiar: () => void;
}) {
  const [intensidad, setIntensidad] = useState(1);
  return (
    <Grupo titulo="Emociones (cara + gesto + empuje)">
      <Deslizador etiqueta="intensidad" valor={intensidad} onChange={setIntensidad} />
      {EMOCIONES.map((id) => (
        <button
          key={id}
          type="button"
          className={`${BTN} ${actual === id ? BTN_ACTIVO : ''}`}
          aria-pressed={actual === id}
          onClick={() => onExpresar(id, intensidad)}
        >
          {id}
        </button>
      ))}
      <button type="button" className={BTN} onClick={onLimpiar}>
        Limpiar
      </button>
    </Grupo>
  );
}
