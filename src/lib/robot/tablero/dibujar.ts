/**
 * Dibujo del tablero de actividad de la tablet del robot. Funciones puras sobre un contexto 2D:
 * no tocan el DOM ni three, así que se prueban con un contexto falso.
 *
 * Jerarquía pensada para dos tamaños: a ~100-200 px de ancho (la tablet recién presentada) solo se
 * leen la cifra grande y la curva con brillo; a ~440 px (antes de que el chat la cubra) se ven
 * además los ejes, las tarjetas, las velas y el ticker.
 */
import { assignSeriesColors, CHART_VARS } from '@/lib/charts/palette';
import type { Actividad } from './esquema';
import { rgba, mezclar, NEGRO, type Color } from './color';
import type { Tema } from './tema';
import { mediaMovil, velasSemanales } from './velas';

export type Ctx2D = CanvasRenderingContext2D;

export interface TableroTextos {
  enVivo: string;
  titulo: string;
  commits30: string;
  frente: string;
  sinBase: string;
  mediaMovil: string;
  porDia: string;
  ultimos30: string;
  racha: string;
  rachaMaxima: string;
  dias: string;
  reposActivos: string;
  reposActivosPie: string;
  lenguajePrincipal: string;
  commitsSemana: string;
  lenguajes: string;
  sinDatos: string;
  sinDatosDetalle: string;
  /** Texto accesible-equivalente de «por día» al etiquetar el último punto. */
  porDiaCorto: string;
}

export interface EstadoDibujo {
  retrato: boolean;
  /** Revelado 0..1 (la curva se traza y las cifras cuentan). */
  progreso: number;
  /** Segundos: pulso del punto «en vivo» y desplazamiento del ticker. */
  tiempo: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Maqueta {
  barra: Rect;
  cifra: Rect;
  grafica: Rect;
  kpis: Rect[];
  velas: Rect;
  lenguajes: Rect;
  ticker: Rect;
}

export const TAMANO_APAISADO = { ancho: 1024, alto: 592 } as const;
export const TAMANO_RETRATO = { ancho: 592, alto: 1024 } as const;

/** Rectángulos de cada pieza, en píxeles del canvas de esa orientación. */
export function maqueta(retrato: boolean): Maqueta {
  if (retrato) {
    const p = 24;
    const w = 592 - p * 2;
    const k = (w - 20) / 3;
    return {
      barra: { x: p, y: 24, w, h: 28 },
      cifra: { x: p, y: 62, w, h: 188 },
      grafica: { x: p, y: 256, w, h: 366 },
      kpis: [0, 1, 2].map((i) => ({ x: p + i * (k + 10), y: 640, w: k, h: 100 })),
      velas: { x: p, y: 752, w, h: 150 },
      lenguajes: { x: p, y: 920, w, h: 14 },
      ticker: { x: 0, y: 968, w: 592, h: 56 },
    };
  }
  const p = 28;
  return {
    barra: { x: p, y: 22, w: 968, h: 30 },
    cifra: { x: p, y: 60, w: 640, h: 122 },
    grafica: { x: p, y: 188, w: 640, h: 300 },
    kpis: [0, 1, 2].map((i) => ({ x: 692, y: 62 + i * 96, w: 304, h: 88 })),
    velas: { x: 692, y: 350, w: 304, h: 138 },
    lenguajes: { x: p, y: 504, w: 640, h: 14 },
    ticker: { x: 0, y: 540, w: 1024, h: 52 },
  };
}

const limitar = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));
const salida = (t: number) => 1 - (1 - limitar(t, 0, 1)) ** 3;

export type DireccionVariacion = 'sube' | 'baja' | 'igual' | 'sinBase';

/** Semántica del chip: sube (▲, éxito), baja (▼, peligro), igual o sin base de comparación (neutro). */
export function direccionDeVariacion(v: number | null): DireccionVariacion {
  if (v === null || !Number.isFinite(v)) return 'sinBase';
  const r = Math.round(v * 10) / 10;
  if (r > 0) return 'sube';
  if (r < 0) return 'baja';
  return 'igual';
}

export function formatearVariacion(v: number, locale: string): string {
  const abs = Math.abs(Math.round(v * 10) / 10);
  const n = new Intl.NumberFormat(locale, { maximumFractionDigits: 1, minimumFractionDigits: abs % 1 === 0 ? 0 : 1 }).format(abs);
  const signo = v > 0 ? '+' : v < 0 ? '−' : '';
  return `${signo}${n} %`;
}

const entero = (n: number, locale: string) => new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(Math.round(n));
const decimal = (n: number, locale: string) => new Intl.NumberFormat(locale, { maximumFractionDigits: 1, minimumFractionDigits: 1 }).format(n);

interface OpcTexto {
  px: number;
  peso?: number;
  color: string;
  align?: CanvasTextAlign;
  base?: CanvasTextBaseline;
  ancho?: number;
}

function texto(ctx: Ctx2D, tema: Tema, s: string, x: number, y: number, o: OpcTexto): number {
  ctx.font = `${o.peso ?? 500} ${o.px}px ${tema.fuente}`;
  ctx.fillStyle = o.color;
  ctx.textAlign = o.align ?? 'left';
  ctx.textBaseline = o.base ?? 'alphabetic';
  let t = s;
  if (o.ancho !== undefined) {
    while (t.length > 1 && ctx.measureText(t).width > o.ancho) t = t.slice(0, -1);
    if (t !== s) t = `${t.slice(0, -1)}…`;
  }
  ctx.fillText(t, x, y);
  return ctx.measureText(t).width;
}

function panel(ctx: Ctx2D, tema: Tema, r: Rect, radio = 14): void {
  ctx.beginPath();
  ctx.roundRect(r.x, r.y, r.w, r.h, radio);
  ctx.fillStyle = rgba(tema.superficie, 0.92);
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = rgba(tema.linea, 0.9);
  ctx.stroke();
}

function fondo(ctx: Ctx2D, tema: Tema, W: number, H: number): void {
  ctx.fillStyle = rgba(tema.fondo);
  ctx.fillRect(0, 0, W, H);
  const brillo = ctx.createRadialGradient(W * 0.18, 0, 0, W * 0.18, 0, Math.max(W, H) * 0.8);
  brillo.addColorStop(0, rgba(tema.primario, 0.16));
  brillo.addColorStop(1, rgba(tema.primario, 0));
  ctx.fillStyle = brillo;
  ctx.fillRect(0, 0, W, H);
  const vineta = ctx.createLinearGradient(0, H * 0.6, 0, H);
  vineta.addColorStop(0, rgba(NEGRO, 0));
  vineta.addColorStop(1, rgba(NEGRO, 0.28));
  ctx.fillStyle = vineta;
  ctx.fillRect(0, 0, W, H);
}

function barra(ctx: Ctx2D, tema: Tema, t: TableroTextos, r: Rect, enVivo: boolean, pie: string | null, est: EstadoDibujo): void {
  const cy = r.y + r.h / 2;
  let x = r.x;
  if (enVivo) {
    const pulso = 0.5 + 0.5 * Math.sin(est.tiempo * 2 * Math.PI * 0.9);
    ctx.beginPath();
    ctx.arc(x + 7, cy, 6 + 6 * pulso, 0, Math.PI * 2);
    ctx.fillStyle = rgba(tema.exito, 0.28 * (1 - pulso));
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x + 7, cy, 5, 0, Math.PI * 2);
    ctx.fillStyle = rgba(tema.exito);
    ctx.fill();
    x += 22;
    x += texto(ctx, tema, t.enVivo, x, cy, { px: 15, peso: 800, color: rgba(tema.exito), base: 'middle' }) + 14;
  }
  texto(ctx, tema, t.titulo, x, cy, { px: 17, peso: 600, color: rgba(tema.apagado), base: 'middle', ancho: r.x + r.w - x - (pie ? 110 : 0) });
  if (pie) texto(ctx, tema, pie, r.x + r.w, cy, { px: 14, peso: 500, color: rgba(tema.apagado), align: 'right', base: 'middle' });
}

function triangulo(ctx: Ctx2D, cx: number, cy: number, lado: number, arriba: boolean, color: string): void {
  const h = lado * 0.86;
  ctx.beginPath();
  if (arriba) {
    ctx.moveTo(cx, cy - h / 2);
    ctx.lineTo(cx + lado / 2, cy + h / 2);
    ctx.lineTo(cx - lado / 2, cy + h / 2);
  } else {
    ctx.moveTo(cx, cy + h / 2);
    ctx.lineTo(cx + lado / 2, cy - h / 2);
    ctx.lineTo(cx - lado / 2, cy - h / 2);
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

/** Cifra grande + chip de variación con etiqueta; devuelve nada, pinta dentro de `r`. */
function cifra(ctx: Ctx2D, tema: Tema, t: TableroTextos, d: Actividad, r: Rect, est: EstadoDibujo, locale: string): void {
  const valor = d.commits30 * salida(est.progreso);
  const px = est.retrato ? 124 : 100;
  const base = r.y + px * 0.86;
  const w = texto(ctx, tema, entero(valor, locale), r.x - 2, base, { px, peso: 800, color: rgba(tema.texto) });
  texto(ctx, tema, t.commits30, r.x + 2, base + 28, { px: 18, peso: 600, color: rgba(tema.apagado) });

  const dir = direccionDeVariacion(d.variacion30);
  const color = dir === 'sube' ? tema.exito : dir === 'baja' ? tema.peligro : tema.apagado;
  const etiqueta = dir === 'sinBase' ? t.sinBase : formatearVariacion(d.variacion30 ?? 0, locale);
  const alto = 36;
  const pad = 12;
  const flecha = dir === 'sube' || dir === 'baja';
  ctx.font = `800 20px ${tema.fuente}`;
  const anchoTexto = ctx.measureText(etiqueta).width;
  const anchoChip = pad * 2 + (flecha ? 20 : 0) + anchoTexto;
  // Apaisado: a la derecha de la cifra; retrato: debajo, junto a la etiqueta.
  const cx = est.retrato ? r.x + 2 : Math.min(r.x + w + 22, r.x + r.w - anchoChip);
  const cy = est.retrato ? base + 44 : r.y + px * 0.86 - alto - 6;
  ctx.beginPath();
  ctx.roundRect(cx, cy, anchoChip, alto, alto / 2);
  ctx.fillStyle = rgba(color, 0.16);
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = rgba(color, 0.5);
  ctx.stroke();
  let tx = cx + pad;
  if (flecha) {
    triangulo(ctx, tx + 7, cy + alto / 2, 13, dir === 'sube', rgba(color));
    tx += 20;
  }
  texto(ctx, tema, etiqueta, tx, cy + alto / 2, { px: 20, peso: 800, color: rgba(color), base: 'middle' });
  const et = dir === 'sinBase' ? '' : t.frente;
  if (et) {
    texto(ctx, tema, et, cx + anchoChip + 12, cy + alto / 2, { px: 16, peso: 500, color: rgba(tema.apagado), base: 'middle', ancho: r.x + r.w - (cx + anchoChip + 12) });
  }
}

/** Gráfica principal: área + media móvil con brillo, rejilla, barras por día y ejes. */
function grafica(ctx: Ctx2D, tema: Tema, t: TableroTextos, d: Actividad, r: Rect, est: EstadoDibujo, locale: string): void {
  const p = salida(est.progreso);
  const n = d.serie.length;
  const diarios = d.serie.map((s) => s.commits);
  const mm = mediaMovil(diarios, 7);
  const pico = Math.max(1, ...mm);
  const picoDia = Math.max(1, ...diarios);
  const retrato = est.retrato;

  // Leyenda
  const ly = r.y + 10;
  ctx.lineCap = 'round';
  ctx.strokeStyle = rgba(tema.primario);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(r.x, ly);
  ctx.lineTo(r.x + 18, ly);
  ctx.stroke();
  const wl = texto(ctx, tema, t.mediaMovil, r.x + 26, ly, { px: 15, peso: 600, color: rgba(tema.apagado), base: 'middle' });
  const bx = r.x + 26 + wl + 22;
  ctx.fillStyle = rgba(tema.acento, 0.7);
  ctx.fillRect(bx, ly - 6, 8, 12);
  texto(ctx, tema, t.porDia, bx + 16, ly, { px: 15, peso: 600, color: rgba(tema.apagado), base: 'middle', ancho: r.x + r.w - bx - 16 });

  const area: Rect = { x: r.x, y: r.y + 30, w: r.w - 2, h: retrato ? r.h - 126 : 178 };
  const vol: Rect = { x: r.x, y: area.y + area.h + 8, w: r.w - 2, h: retrato ? 64 : 58 };
  const ejeY = vol.y + vol.h + 6;
  const paso = area.w / (n - 1);

  // Franja de los últimos 30 días: es la ventana de la cifra grande.
  const x30 = r.x + (n - 30) * paso;
  ctx.fillStyle = rgba(tema.primario, 0.07);
  ctx.fillRect(x30, area.y - 4, r.x + r.w - 2 - x30, area.h + vol.h + 12);
  texto(ctx, tema, t.ultimos30, r.x + r.w - 6, area.y + 8, { px: 13, peso: 700, color: rgba(tema.apagado), align: 'right', base: 'middle' });

  // Rejilla horizontal sutil con valores
  ctx.lineWidth = 1;
  for (let i = 0; i <= 3; i++) {
    const y = area.y + (area.h * i) / 3;
    ctx.strokeStyle = rgba(tema.linea, i === 3 ? 0.9 : 0.55);
    ctx.beginPath();
    ctx.moveTo(area.x, Math.round(y) + 0.5);
    ctx.lineTo(area.x + area.w, Math.round(y) + 0.5);
    ctx.stroke();
  }
  const techo = pico * 1.12;
  texto(ctx, tema, entero(techo, locale), area.x + 4, area.y + 14, { px: 13, peso: 600, color: rgba(tema.apagado) });

  const px = (i: number) => area.x + i * paso;
  const py = (v: number) => area.y + area.h - (v / techo) * area.h;

  // Barras de volumen (commits por día), con aparición escalonada
  const bw = Math.max(2, paso * 0.62);
  for (let i = 0; i < n; i++) {
    const local = limitar(p * 1.5 - (i / n) * 0.5, 0, 1);
    const h = (diarios[i] / picoDia) * vol.h * salida(local);
    if (h < 0.5) continue;
    const reciente = i >= n - 30;
    ctx.fillStyle = rgba(tema.acento, reciente ? 0.72 : 0.38);
    ctx.fillRect(px(i) - bw / 2, vol.y + vol.h - h, bw, h);
  }

  // Curva: se revela de izquierda a derecha
  const hasta = (n - 1) * p;
  ctx.save();
  ctx.beginPath();
  ctx.rect(area.x - 4, area.y - 20, (hasta / (n - 1)) * area.w + 6, area.h + 40);
  ctx.clip();
  const relleno = ctx.createLinearGradient(0, area.y, 0, area.y + area.h);
  relleno.addColorStop(0, rgba(tema.primario, 0.42));
  relleno.addColorStop(1, rgba(tema.primario, 0));
  ctx.beginPath();
  ctx.moveTo(px(0), area.y + area.h);
  for (let i = 0; i < n; i++) ctx.lineTo(px(i), py(mm[i]));
  ctx.lineTo(px(n - 1), area.y + area.h);
  ctx.closePath();
  ctx.fillStyle = relleno;
  ctx.fill();
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let i = 0; i < n; i++) (i === 0 ? ctx.moveTo(px(i), py(mm[i])) : ctx.lineTo(px(i), py(mm[i])));
  ctx.shadowColor = rgba(tema.primario, 0.9);
  ctx.shadowBlur = retrato ? 22 : 18;
  ctx.strokeStyle = rgba(tema.primario);
  ctx.lineWidth = retrato ? 6 : 4.5;
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.shadowColor = 'transparent';
  ctx.lineWidth = retrato ? 3 : 2.5;
  ctx.strokeStyle = rgba(mezclar(tema.primario, tema.texto, 0.35));
  ctx.stroke();
  ctx.restore();

  // Cabeza de la curva: halo y etiqueta del valor
  const i0 = Math.min(n - 2, Math.floor(hasta));
  const f = hasta - i0;
  const vCab = mm[i0] + (mm[i0 + 1] - mm[i0]) * f;
  const hx = px(hasta);
  const hy = py(vCab);
  const halo = ctx.createRadialGradient(hx, hy, 0, hx, hy, 22);
  halo.addColorStop(0, rgba(tema.primario, 0.55));
  halo.addColorStop(1, rgba(tema.primario, 0));
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(hx, hy, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(hx, hy, 6.5, 0, Math.PI * 2);
  ctx.fillStyle = rgba(tema.texto);
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = rgba(tema.primario);
  ctx.stroke();
  if (p >= 0.995) {
    const et = `${decimal(vCab, locale)} ${t.porDiaCorto}`;
    ctx.font = `800 16px ${tema.fuente}`;
    const ew = ctx.measureText(et).width + 18;
    const ex = Math.min(hx - ew - 12, area.x + area.w - ew);
    const ey = limitar(hy - 40, area.y, area.y + area.h - 26);
    ctx.beginPath();
    ctx.roundRect(ex, ey, ew, 26, 8);
    ctx.fillStyle = rgba(tema.primario);
    ctx.fill();
    texto(ctx, tema, et, ex + ew / 2, ey + 13, { px: 16, peso: 800, color: rgba(tema.fondo), align: 'center', base: 'middle' });
  }

  // Eje X: cuatro fechas reales de la serie
  for (const k of [0, 1, 2, 3]) {
    const i = Math.round((k * (n - 1)) / 3);
    const [, mes, dia] = d.serie[i].fecha.split('-');
    texto(ctx, tema, `${dia}/${mes}`, k === 3 ? px(i) : px(i) + (k === 0 ? 0 : -14), ejeY + 12, {
      px: 13,
      peso: 600,
      color: rgba(tema.apagado),
      align: k === 3 ? 'right' : 'left',
      base: 'middle',
    });
  }
}

function kpi(ctx: Ctx2D, tema: Tema, r: Rect, etiqueta: string, valor: string, unidad: string, pie: string, color: Color, retrato: boolean): void {
  panel(ctx, tema, r);
  const pad = retrato ? 14 : 18;
  // La etiqueta se encoge antes que cortarse: «LENGUAJE PRINCIPAL» en una tarjeta estrecha.
  let pxe = retrato ? 13 : 14;
  ctx.font = `700 ${pxe}px ${tema.fuente}`;
  while (pxe > 10 && ctx.measureText(etiqueta).width > r.w - pad * 2) {
    pxe -= 0.5;
    ctx.font = `700 ${pxe}px ${tema.fuente}`;
  }
  texto(ctx, tema, etiqueta, r.x + pad, r.y + 24, { px: pxe, peso: 700, color: rgba(tema.apagado), ancho: r.w - pad * 2 });
  const pxv = retrato ? 38 : 32;
  const wv = texto(ctx, tema, valor, r.x + pad, r.y + (retrato ? 66 : 56), { px: pxv, peso: 800, color: rgba(color), ancho: r.w - pad * 2 });
  if (unidad) texto(ctx, tema, unidad, r.x + pad + wv + 6, r.y + (retrato ? 66 : 56), { px: 15, peso: 600, color: rgba(tema.apagado), ancho: r.w - pad * 2 - wv - 6 });
  if (pie) texto(ctx, tema, pie, r.x + pad, r.y + r.h - (retrato ? 12 : 9), { px: retrato ? 13 : 14, peso: 500, color: rgba(tema.apagado), ancho: r.w - pad * 2 });
}

function velas(ctx: Ctx2D, tema: Tema, t: TableroTextos, d: Actividad, r: Rect, est: EstadoDibujo): void {
  panel(ctx, tema, r);
  const pad = 16;
  texto(ctx, tema, t.commitsSemana, r.x + pad, r.y + 26, { px: 14, peso: 700, color: rgba(tema.apagado), ancho: r.w - pad * 2 });
  const lista = velasSemanales(d.serie, 12);
  if (lista.length === 0) return;
  const area: Rect = { x: r.x + pad, y: r.y + 42, w: r.w - pad * 2, h: r.h - 42 - 14 };
  const max = Math.max(1, ...lista.map((v) => v.maximo));
  const celda = area.w / lista.length;
  const cuerpo = Math.max(5, celda * 0.5);
  const y = (v: number) => area.y + area.h - (v / max) * area.h;
  lista.forEach((v, i) => {
    const local = salida(limitar(est.progreso * 1.6 - (i / lista.length) * 0.6, 0, 1));
    if (local <= 0) return;
    const cx = area.x + celda * i + celda / 2;
    const sube = v.cierre >= v.apertura;
    const baseY = area.y + area.h;
    const escala = (val: number) => baseY - (baseY - y(val)) * local;
    ctx.strokeStyle = rgba(tema.primario, 0.9);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, escala(v.maximo));
    ctx.lineTo(cx, escala(v.minimo));
    ctx.stroke();
    const top = escala(Math.max(v.apertura, v.cierre));
    const bot = escala(Math.min(v.apertura, v.cierre));
    const alto = Math.max(3, bot - top);
    // Cierre ≥ apertura: cuerpo relleno; cierre < apertura: hueco. Sin colores de estado.
    ctx.beginPath();
    ctx.roundRect(cx - cuerpo / 2, top, cuerpo, alto, 2);
    if (sube) {
      ctx.fillStyle = rgba(tema.primario);
      ctx.fill();
    } else {
      ctx.fillStyle = rgba(tema.superficie);
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = rgba(tema.primario);
      ctx.stroke();
    }
  });
}

function coloresDeLenguajes(d: Actividad, tema: Tema): Color[] {
  const asignados = assignSeriesColors(d.lenguajes, (l) => l.nombre);
  return asignados.map((a) => {
    const i = (CHART_VARS as readonly string[]).indexOf(a.color);
    return i >= 0 ? tema.serie[i] : tema.apagado;
  });
}

function barraLenguajes(ctx: Ctx2D, tema: Tema, d: Actividad, r: Rect, est: EstadoDibujo): void {
  const colores = coloresDeLenguajes(d, tema);
  const total = d.lenguajes.reduce((a, l) => a + l.porcentaje, 0);
  if (total <= 0) return;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(r.x, r.y, r.w * salida(est.progreso), r.h, r.h / 2);
  ctx.clip();
  let x = r.x;
  d.lenguajes.forEach((l, i) => {
    const w = (l.porcentaje / total) * r.w;
    ctx.fillStyle = rgba(colores[i] ?? tema.apagado);
    ctx.fillRect(x, r.y, w + 1, r.h);
    if (i > 0) {
      ctx.fillStyle = rgba(tema.fondo);
      ctx.fillRect(x - 1, r.y, 2, r.h);
    }
    x += w;
  });
  ctx.restore();
}

function ticker(ctx: Ctx2D, tema: Tema, d: Actividad, r: Rect, est: EstadoDibujo, locale: string): void {
  ctx.fillStyle = rgba(NEGRO, 0.32);
  ctx.fillRect(r.x, r.y, r.w, r.h);
  ctx.fillStyle = rgba(tema.linea, 0.9);
  ctx.fillRect(r.x, r.y, r.w, 1);
  if (d.lenguajes.length === 0) return;
  const colores = coloresDeLenguajes(d, tema);
  const px = est.retrato ? 22 : 20;
  const cy = r.y + r.h / 2 + 1;
  const sep = 46;
  // Anchura de una vuelta completa
  const medidas = d.lenguajes.map((l) => {
    ctx.font = `800 ${px}px ${tema.fuente}`;
    const a = ctx.measureText(l.nombre).width;
    ctx.font = `600 ${px}px ${tema.fuente}`;
    const b = ctx.measureText(`${decimal(l.porcentaje, locale)} %`).width;
    return { a, b, ancho: 16 + a + 12 + b + sep };
  });
  const vuelta = medidas.reduce((s, m) => s + m.ancho, 0);
  const desplaza = est.tiempo > 0 ? (est.tiempo * 38) % vuelta : 0;
  ctx.save();
  ctx.beginPath();
  ctx.rect(r.x, r.y + 1, r.w, r.h - 1);
  ctx.clip();
  let x = r.x + 20 - desplaza;
  const vueltas = Math.ceil(r.w / vuelta) + 1;
  for (let v = 0; v < vueltas; v++) {
    d.lenguajes.forEach((l, i) => {
      ctx.beginPath();
      ctx.arc(x + 6, cy, 6, 0, Math.PI * 2);
      ctx.fillStyle = rgba(colores[i] ?? tema.apagado);
      ctx.fill();
      texto(ctx, tema, l.nombre, x + 20, cy, { px, peso: 800, color: rgba(tema.texto), base: 'middle' });
      texto(ctx, tema, `${decimal(l.porcentaje, locale)} %`, x + 20 + medidas[i].a + 12, cy, { px, peso: 600, color: rgba(tema.apagado), base: 'middle' });
      x += medidas[i].ancho;
    });
  }
  ctx.restore();
  for (const [x0, x1] of [[r.x, r.x + 40], [r.x + r.w, r.x + r.w - 40]] as const) {
    const g = ctx.createLinearGradient(x0, 0, x1, 0);
    g.addColorStop(0, rgba(tema.fondo, 1));
    g.addColorStop(1, rgba(tema.fondo, 0));
    ctx.fillStyle = g;
    ctx.fillRect(Math.min(x0, x1), r.y + 1, 40, r.h - 1);
  }
}

function vacio(ctx: Ctx2D, tema: Tema, t: TableroTextos, W: number, H: number, m: Maqueta, est: EstadoDibujo): void {
  barra(ctx, tema, t, m.barra, false, null, est);
  const marco: Rect = { x: m.barra.x, y: m.barra.y + 52, w: W - m.barra.x * 2, h: H - m.barra.y - 52 - 40 };
  panel(ctx, tema, marco, 18);
  ctx.setLineDash([6, 8]);
  ctx.strokeStyle = rgba(tema.linea);
  ctx.beginPath();
  ctx.moveTo(marco.x + 24, marco.y + marco.h / 2 + 40);
  ctx.lineTo(marco.x + marco.w - 24, marco.y + marco.h / 2 + 40);
  ctx.stroke();
  ctx.setLineDash([]);
  const px = est.retrato ? 44 : 52;
  texto(ctx, tema, t.sinDatos, W / 2, marco.y + marco.h / 2 - 10, { px, peso: 800, color: rgba(tema.texto), align: 'center', base: 'middle', ancho: marco.w - 40 });
  texto(ctx, tema, t.sinDatosDetalle, W / 2, marco.y + marco.h / 2 + 100, { px: 18, peso: 500, color: rgba(tema.apagado), align: 'center', base: 'middle', ancho: marco.w - 40 });
}

/** Dibuja el tablero completo en un canvas de `ancho × alto` (usa las constantes `TAMANO_*`). */
export function dibujarTablero(
  ctx: Ctx2D,
  ancho: number,
  alto: number,
  datos: Actividad | null | undefined,
  tema: Tema,
  textos: TableroTextos,
  est: EstadoDibujo,
  locale: string,
): void {
  const m = maqueta(est.retrato);
  ctx.save();
  ctx.clearRect(0, 0, ancho, alto);
  fondo(ctx, tema, ancho, alto);
  // `undefined`: la petición sigue en curso. Solo el marco, sin «Sin datos» ni curva de relleno.
  if (datos === undefined) {
    barra(ctx, tema, textos, m.barra, false, null, est);
    ctx.restore();
    return;
  }
  if (!datos || datos.serie.length < 14) {
    vacio(ctx, tema, textos, ancho, alto, m, est);
    ctx.restore();
    return;
  }
  const [mes, dia] = [datos.hoy.slice(5, 7), datos.hoy.slice(8, 10)];
  barra(ctx, tema, textos, m.barra, true, `${dia}/${mes}`, est);
  cifra(ctx, tema, textos, datos, m.cifra, est, locale);
  grafica(ctx, tema, textos, datos, m.grafica, est, locale);
  const p = salida(est.progreso);
  const principal = datos.lenguajes[0];
  kpi(ctx, tema, m.kpis[0], textos.racha, entero(datos.rachaActual * p, locale), textos.dias, `${textos.rachaMaxima} ${entero(datos.rachaMaxima, locale)} ${textos.dias}`, tema.texto, est.retrato);
  kpi(ctx, tema, m.kpis[1], textos.reposActivos, entero(datos.reposActivos * p, locale), '', textos.reposActivosPie, tema.texto, est.retrato);
  kpi(
    ctx,
    tema,
    m.kpis[2],
    textos.lenguajePrincipal,
    principal ? `${entero(principal.porcentaje * p, locale)} %` : '—',
    '',
    principal ? principal.nombre : '',
    tema.texto,
    est.retrato,
  );
  velas(ctx, tema, textos, datos, m.velas, est);
  barraLenguajes(ctx, tema, datos, m.lenguajes, est);
  ticker(ctx, tema, datos, m.ticker, est, locale);
  ctx.restore();
}
