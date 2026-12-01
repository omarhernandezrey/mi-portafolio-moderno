'use client';

import {
  ESTADOS,
  ESTADOS_CONVERSACION,
  ESTADOS_EMOCION,
  type EstadoEmocion,
  type RobotEstado,
  type RobotEvent,
} from '@/lib/robot/robotMachine';
import { BTN, BTN_ACTIVO, Grupo } from './LabUi';

/** Evento que lleva a cada estado; `null` si solo se alcanza solo (INITIALIZING, IDLE, OBSERVING, CURIOUS). */
export function eventoParaEstado(e: RobotEstado): RobotEvent | null {
  if ((ESTADOS_EMOCION as readonly string[]).includes(e)) return { tipo: 'EMOCION', estado: e as EstadoEmocion };
  if ((ESTADOS_CONVERSACION as readonly string[]).includes(e)) {
    const fase = { LISTENING: 'escuchar', THINKING: 'pensar', SPEAKING: 'hablar' } as const;
    return { tipo: 'CONVERSACION', fase: fase[e as keyof typeof fase] };
  }
  if (e === 'PRESENTING_TABLET') return { tipo: 'INTERACCION', fase: 'presentar' };
  if (e === 'INTERACTING') return { tipo: 'INTERACCION', fase: 'interactuar' };
  if (e === 'CURIOUS') return { tipo: 'SECCION', id: `lab-${Math.round(performance.now())}` };
  if (e === 'OBSERVING') return { tipo: 'CURSOR_ACTIVO' };
  return null;
}

const SECCIONES_REALES = ['hero', 'about', 'education', 'contact'] as const;

export function MachinePanel({
  actual,
  onEvento,
}: {
  actual: RobotEstado | null;
  onEvento: (ev: RobotEvent) => void;
}) {
  return (
    <>
      <Grupo titulo="Estados de la máquina">
        {ESTADOS.map((e) => {
          const ev = eventoParaEstado(e);
          return (
            <button
              key={e}
              type="button"
              disabled={!ev}
              className={`${BTN} ${actual === e ? BTN_ACTIVO : ''} disabled:opacity-40`}
              aria-pressed={actual === e}
              onClick={() => ev && onEvento(ev)}
            >
              {e}
            </button>
          );
        })}
      </Grupo>
      <Grupo titulo="Secuencia de clic">
        <button type="button" className={BTN} onClick={() => onEvento({ tipo: 'CLIC' })}>
          Clic en el robot
        </button>
        <button type="button" className={BTN} onClick={() => onEvento({ tipo: 'CLIC', directo: true })}>
          Abrir chat (botón accesible)
        </button>
        <button type="button" className={BTN} onClick={() => onEvento({ tipo: 'INTERACCION', fase: 'fin' })}>
          Cerrar / cancelar
        </button>
      </Grupo>
      <Grupo titulo="Eventos">
        <button type="button" className={BTN} onClick={() => onEvento({ tipo: 'CURSOR_INACTIVO' })}>
          CURSOR_INACTIVO
        </button>
        <button type="button" className={BTN} onClick={() => onEvento({ tipo: 'SCROLL_BRUSCO' })}>
          SCROLL_BRUSCO
        </button>
        <button type="button" className={BTN} onClick={() => onEvento({ tipo: 'CONVERSACION', fase: 'fin' })}>
          Fin conversación
        </button>
        <button type="button" className={BTN} onClick={() => onEvento({ tipo: 'INTERACCION', fase: 'fin' })}>
          Fin interacción
        </button>
        {SECCIONES_REALES.map((id) => (
          <button key={id} type="button" className={BTN} onClick={() => onEvento({ tipo: 'SECCION', id })}>
            Sección {id}
          </button>
        ))}
      </Grupo>
    </>
  );
}
