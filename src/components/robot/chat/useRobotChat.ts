'use client';

import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import type { ClaveEstado } from '@/lib/bot/tarjetas';
import { chatInicial, chatReducer, ultimoDelUsuario } from '@/lib/robot/chat/chatReducer';
import {
  almacenSesion,
  borrarHistorial,
  cargarHistorial,
  cargarLimite,
  guardarHistorial,
  guardarLimite,
  type AlmacenChat,
} from '@/lib/robot/chat/persistencia';
import { clasificarErrorChat, consumirTransporte } from '@/lib/robot/chat/transporte';
import type { ChatTransport, CodigoErrorChat, EstadoChat, MensajeChat } from '@/lib/robot/chat/types';
import { historialParaTransporte, validarTextoUsuario } from '@/lib/robot/chat/validation';
import type { FaseConversacion } from '@/lib/robot/robotMachine';
import { useLatest } from '../hooks/useLatest';
import type { RobotApi } from '../RobotModel';

/** Pausa (ms) de escritura tras la que el robot "escucha" (no se despacha en cada tecla). */
export const DEBOUNCE_ESCUCHA_MS = 350;

export interface OpcionesRobotChat {
  transporte: ChatTransport;
  /** `null` si no hay robot (sin WebGL, oculto): el chat funciona igual. */
  robot: RobotApi | null;
  /** Solo para pruebas: almacén alternativo a `sessionStorage`. */
  almacen?: AlmacenChat | null;
  debounceMs?: number;
}

export interface RobotChat {
  /** El chat está abierto (la tablet está fuera o saliendo). */
  abierto: boolean;
  /** Chat abierto y primer plano asentado: la UI de la pantalla ya se puede mostrar y usar. */
  pantallaLista: boolean;
  mensajes: readonly MensajeChat[];
  estado: EstadoChat;
  error: CodigoErrorChat | null;
  /** Lo que el servidor dice que está haciendo mientras el chat piensa (`null` sin dato). */
  actividad: ClaveEstado | null;
  desarrollo: boolean;
  borrador: string;
  cambiarBorrador: (valor: string) => void;
  /** Valida y envía el borrador. Devuelve el motivo si no se envió. */
  /** Envía el borrador, o `texto` si se da (botones de arranque): en ese caso el borrador no se toca. */
  enviar: (texto?: string) => 'enviado' | 'vacio' | 'largo' | 'invalido' | 'ocupado';
  cancelar: () => void;
  reintentar: () => void;
  limpiar: () => void;
  /** Botón "Hablar con el asistente": CLIC al robot, o apertura directa sin robot. */
  abrir: () => void;
  /** Botón X o Escape: cierra el chat (el robot guarda la tablet). */
  cerrar: () => void;
}

/** Zoom suavizado a partir del cual la pantalla de la tablet está asentada. */
export const ZOOM_LISTO = 0.98;
const SONDEO_ZOOM_MS = 50;

let contador = 0;
const nuevoId = (): string => `m${Date.now().toString(36)}-${(contador++).toString(36)}`;

export function useRobotChat({ transporte, robot, almacen, debounceMs = DEBOUNCE_ESCUCHA_MS }: OpcionesRobotChat): RobotChat {
  // El historial se hidrata tras montar: el servidor no ve sessionStorage y el primer
  // render debe coincidir con su HTML (el chat está siempre montado en la tablet).
  const [state, dispatch] = useReducer(chatReducer, undefined, chatInicial);
  const [hidratado, setHidratado] = useState(false);
  const [abierto, setAbierto] = useState(() => robot?.estado().chatAbierto ?? false);
  const [zoomListo, setZoomListo] = useState(false);
  const [borrador, setBorrador] = useState('');

  const estadoRef = useLatest(state);
  const robotRef = useLatest(robot);
  const transporteRef = useLatest(transporte);
  const borradorRef = useLatest(borrador);
  const ejecucion = useRef<AbortController | null>(null);
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);

  const conversar = useCallback((fase: FaseConversacion) => {
    robotRef.current?.dispatch({ tipo: 'CONVERSACION', fase });
  }, [robotRef]);

  const pararEscucha = useCallback(() => {
    if (temporizador.current !== null) clearTimeout(temporizador.current);
    temporizador.current = null;
  }, []);

  useEffect(() => {
    const a = almacen === undefined ? almacenSesion() : almacen;
    const mensajes = cargarHistorial(a);
    // Si la conversación terminó en el límite, vuelve con su aviso: el mensaje del visitante no queda solo.
    const limite = cargarLimite(a);
    if (mensajes.length > 0 || limite) dispatch({ tipo: 'hidratar', mensajes, ...(limite ? { error: 'limite' as const } : {}) });
    setHidratado(true);
  }, [almacen]);

  // Persistencia: solo con el chat en reposo o en error (no por token) y tras hidratar,
  // para no pisar el historial guardado con el estado vacío inicial.
  useEffect(() => {
    if (!hidratado) return;
    if (state.estado === 'inactivo' || state.estado === 'error') {
      const a = almacen === undefined ? almacenSesion() : almacen;
      guardarHistorial(state.mensajes, a);
      // La marca sigue al último desenlace: se pone con el límite y se quita con cualquier otro.
      guardarLimite(state.estado === 'error' && state.error === 'limite', a);
    }
  }, [hidratado, state.estado, state.error, state.mensajes, almacen]);

  /** Lanza una petición y la consume; mapea el progreso al robot. */
  const ejecutar = useCallback(
    async (historial: ReturnType<typeof historialParaTransporte>) => {
      const ctl = new AbortController();
      ejecucion.current = ctl;
      const vigente = () => ejecucion.current === ctl && !ctl.signal.aborted;
      let hablando = false;
      try {
        for await (const trozo of consumirTransporte(transporteRef.current, historial, { signal: ctl.signal })) {
          if (!vigente()) return;
          if (typeof trozo !== 'string') {
            // Evento del servidor. `fin` no hace nada: el cierre lo da el fin del iterador.
            if (trozo.t === 'estado') dispatch({ tipo: 'actividad', clave: trozo.clave });
            else if (trozo.t === 'tarjetas') dispatch({ tipo: 'tarjetas', tarjetas: trozo.v });
            else if (trozo.t === 'reiniciar') {
              // El texto a medias se retira: el robot vuelve a pensar y el siguiente trozo lo hace hablar otra vez.
              dispatch({ tipo: 'reiniciar' });
              if (hablando) {
                hablando = false;
                conversar('pensar');
              }
            }
            continue;
          }
          if (!hablando && trozo !== '') {
            hablando = true;
            conversar('hablar');
          }
          dispatch({ tipo: 'token', texto: trozo });
        }
        if (vigente()) dispatch({ tipo: 'terminado' });
      } catch (e) {
        if (vigente()) dispatch({ tipo: 'error', codigo: clasificarErrorChat(e, typeof navigator === 'undefined' || navigator.onLine) });
      } finally {
        // Si la cancelaron o la sustituyó otra, quien lo hizo ya se ocupó del robot.
        if (ejecucion.current === ctl) {
          ejecucion.current = null;
          conversar('fin');
        }
      }
    },
    [conversar, transporteRef],
  );

  /** Aborta la petición en curso (si la hay) y deja el chat en reposo. */
  const abortarEnCurso = useCallback(() => {
    const ctl = ejecucion.current;
    if (!ctl) return false;
    ejecucion.current = null;
    ctl.abort();
    dispatch({ tipo: 'cancelar' });
    conversar('fin');
    return true;
  }, [conversar]);

  // Apertura/cierre dirigidos por la máquina (suscripción, sin polling).
  useEffect(() => {
    if (!robot) return;
    const sincronizar = (chatAbierto: boolean) => {
      setAbierto(chatAbierto);
      if (!chatAbierto) {
        pararEscucha();
        abortarEnCurso();
      }
    };
    const m = robot.estado();
    if (m.chatAbierto) setAbierto(true);
    return robot.machine.subscribe((previo, actual) => {
      if (previo.chatAbierto !== actual.chatAbierto) sincronizar(actual.chatAbierto);
    });
  }, [robot, abortarEnCurso, pararEscucha]);

  // La UI se muestra cuando el primer plano está asentado (se sondea solo mientras el chat está abierto).
  useEffect(() => {
    if (!abierto) {
      const id = setTimeout(() => setZoomListo(false), 0);
      return () => clearTimeout(id);
    }
    const leer = () => setZoomListo((robotRef.current?.zoomSuave?.() ?? 1) >= ZOOM_LISTO);
    const inicial = setTimeout(leer, 0);
    const id = setInterval(leer, SONDEO_ZOOM_MS);
    return () => {
      clearTimeout(inicial);
      clearInterval(id);
    };
  }, [abierto, robotRef]);

  // Al desmontar: nada queda en vuelo ni programado.
  useEffect(
    () => () => {
      if (temporizador.current !== null) clearTimeout(temporizador.current);
      ejecucion.current?.abort();
      ejecucion.current = null;
    },
    [],
  );

  const cambiarBorrador = useCallback(
    (valor: string) => {
      setBorrador(valor);
      pararEscucha();
      if (valor.trim() === '') {
        if (robotRef.current?.estado().estado === 'LISTENING') conversar('fin');
        return;
      }
      const e = estadoRef.current.estado;
      if (e === 'pensando' || e === 'respondiendo') return;
      temporizador.current = setTimeout(() => {
        temporizador.current = null;
        const ahora = estadoRef.current.estado;
        if (ahora !== 'pensando' && ahora !== 'respondiendo') conversar('escuchar');
      }, debounceMs);
    },
    [conversar, debounceMs, estadoRef, pararEscucha, robotRef],
  );

  const enviar = useCallback((texto?: string): ReturnType<RobotChat['enviar']> => {
    if (ejecucion.current !== null) return 'ocupado';
    const r = validarTextoUsuario(texto ?? borradorRef.current);
    if (!r.ok) return r.motivo;
    pararEscucha();
    const usuario: MensajeChat = { id: nuevoId(), rol: 'usuario', texto: r.texto, estado: 'ok' };
    const historial = historialParaTransporte([...estadoRef.current.mensajes, usuario]);
    dispatch({ tipo: 'enviar', texto: r.texto, idUsuario: usuario.id, idAsistente: nuevoId() });
    if (texto === undefined) setBorrador('');
    conversar('pensar');
    void ejecutar(historial);
    return 'enviado';
  }, [borradorRef, conversar, ejecutar, estadoRef, pararEscucha]);

  const cancelar = useCallback(() => {
    abortarEnCurso();
  }, [abortarEnCurso]);

  const reintentar = useCallback(() => {
    const actual = estadoRef.current;
    if (actual.estado !== 'error' || ejecucion.current !== null) return;
    const ultimo = actual.mensajes[actual.mensajes.length - 1];
    const base = ultimo?.rol === 'asistente' ? actual.mensajes.slice(0, -1) : actual.mensajes;
    if (!ultimoDelUsuario(base)) return;
    dispatch({ tipo: 'reintentar', idAsistente: nuevoId() });
    conversar('pensar');
    void ejecutar(historialParaTransporte(base));
  }, [conversar, ejecutar, estadoRef]);

  const limpiar = useCallback(() => {
    pararEscucha();
    const ctl = ejecucion.current;
    ejecucion.current = null;
    ctl?.abort();
    dispatch({ tipo: 'limpiar' });
    borrarHistorial(almacen === undefined ? almacenSesion() : almacen);
    // Conversación nueva también en el servidor: si no, seguiría la anterior.
    transporteRef.current.reiniciarSesion?.();
    setBorrador('');
    conversar('fin');
  }, [almacen, conversar, pararEscucha, transporteRef]);

  const abrir = useCallback(() => {
    if (abierto) return;
    if (robotRef.current) robotRef.current.dispatch({ tipo: 'CLIC' });
    else setAbierto(true);
  }, [abierto, robotRef]);

  const cerrar = useCallback(() => {
    pararEscucha();
    abortarEnCurso();
    setAbierto(false);
    robotRef.current?.dispatch({ tipo: 'INTERACCION', fase: 'fin' });
  }, [abortarEnCurso, pararEscucha, robotRef]);

  return {
    abierto,
    pantallaLista: abierto && zoomListo,
    mensajes: state.mensajes,
    estado: state.estado,
    error: state.error,
    actividad: state.actividad,
    desarrollo: transporte.desarrollo === true,
    borrador,
    cambiarBorrador,
    enviar,
    cancelar,
    reintentar,
    limpiar,
    abrir,
    cerrar,
  };
}
