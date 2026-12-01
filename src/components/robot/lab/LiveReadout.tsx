'use client';

import type { ControllerSnapshot } from '@/lib/robot/animationController';
import type { MachineState, RobotEstado } from '@/lib/robot/robotMachine';

export interface Lectura {
  estado: RobotEstado;
  restante: number | null;
  emocion: string;
  intensidad: number;
  giroGrados: number;
  inclinacionGrados: number;
  empuje: number;
  scrollAbajo: number;
  scrollArriba: number;
  reducir: boolean;
  secuencia: MachineState['secuencia'];
  chatAbierto: boolean;
  zoom: number;
}

export function LiveReadout({ lectura, snap }: { lectura: Lectura | null; snap: ControllerSnapshot | null }) {
  return (
    <>
      {lectura && (
        <>
          <p>
            Estado: <span className="text-text-main">{lectura.estado}</span> {lectura.restante === null ? '' : ` (${lectura.restante.toFixed(1)} s)`}
            {lectura.reducir ? ' · reducir movimiento' : ''}
          </p>
          <p>
            Secuencia:{' '}
            <span className="text-text-main">
              {lectura.secuencia ? `${lectura.secuencia.fase} (${lectura.secuencia.restante.toFixed(2)} s)` : '-'}
            </span>{' '}
            · Chat: {lectura.chatAbierto ? 'abierto' : 'cerrado'} · zoom {lectura.zoom.toFixed(2)}
          </p>
          <p>
            Emoción: <span className="text-text-main">{lectura.emocion}</span> x{lectura.intensidad.toFixed(2)} ·
            empuje {lectura.empuje.toFixed(2)}
          </p>
          <p>
            Giro {lectura.giroGrados.toFixed(1)} grados · inclinación {lectura.inclinacionGrados.toFixed(1)} grados
          </p>
          <p>
            Scroll abajo {lectura.scrollAbajo.toFixed(2)} · arriba {lectura.scrollArriba.toFixed(2)}
          </p>
        </>
      )}
      {snap && (
        <>
          <p>
            Base: <span className="text-text-main">{snap.base ?? '-'}</span>
            {snap.manoOcupada ? ' (mano ocupada: @sinBrazo)' : ''} · t={snap.tiempo.toFixed(2)} s
          </p>
          <ul className="mt-1">
            {snap.acciones.map((a) => (
              <li key={a.clip + (a.sinBrazo ? '@' : '')}>
                {a.clip}
                {a.sinBrazo ? '@sinBrazo' : ''} [{a.capa}] peso {a.peso.toFixed(2)} · {a.tiempo.toFixed(2)} s
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
