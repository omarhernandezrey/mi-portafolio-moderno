/**
 * Supabase falso, en memoria, para las pruebas de la bandeja del bot
 * (`src/lib/bot/admin.ts` y `ajustes.ts`). Cubre lo que esas funciones
 * encadenan: select con conteo, filtros (también `or`), orden, rango,
 * maybeSingle, update, delete, upsert y las dos RPC de la migración
 * 20261213. Solo para pruebas: no toca la red.
 *
 * Reproduce lo que hace la base por su cuenta en esa migración:
 * - el trigger `bot_tocar_conversacion` (`last_user_message_at` = último
 *   mensaje del cliente) y la columna generada `no_leida`;
 * - borrar una conversación borra sus mensajes (cascade) y deja sus leads
 *   sin enlace (`on delete set null`).
 *
 * `fallar` permite forzar un error de la base en una tabla (o en todas).
 */
import type { SupabaseClient } from '@supabase/supabase-js';

export type Fila = Record<string, unknown>;
export type Tablas = Record<string, Fila[]>;

interface Resultado {
  data: unknown;
  error: { code: string } | null;
  count?: number | null;
}

export interface OpcionesDbFalsa {
  /** Tablas que responden con error (`'*'` = todas). */
  fallar?: readonly string[];
  /** Registro de cada consulta ejecutada, para comprobar N+1. */
  consultas?: { tabla: string; modo: string }[];
  /**
   * Columnas que la «base» todavía no tiene: un `select` que las nombra responde `42703`, como Postgres.
   * Cada `select` queda en `selects` con sus columnas, para comprobar el reintento.
   */
  columnasAusentes?: readonly string[];
  /** Código con que responde la columna ausente. Por defecto `42703`; PostgREST usa `PGRST204`. */
  codigoColumnaAusente?: string;
  selects?: { tabla: string; columnas: string; ok: boolean }[];
}

const ms = (v: unknown): number => (typeof v === 'string' ? Date.parse(v) : Number.NaN);

/** Lo que la base calcula sola: el trigger de mensajes, la columna generada `no_leida` y el `default false` de `is_test`. */
function derivar(tablas: Tablas): void {
  const ultimoCliente = new Map<unknown, string>();
  for (const m of tablas.messages ?? []) {
    if (m.role !== 'user' || typeof m.created_at !== 'string') continue;
    const previo = ultimoCliente.get(m.conversation_id);
    if (!previo || ms(m.created_at) > ms(previo)) ultimoCliente.set(m.conversation_id, m.created_at);
  }
  for (const c of tablas.conversations ?? []) {
    if (ultimoCliente.has(c.id)) c.last_user_message_at = ultimoCliente.get(c.id);
    const leido = c.read_at ?? null;
    const cliente = c.last_user_message_at ?? null;
    c.no_leida = leido === null || (cliente !== null && ms(leido) < ms(cliente));
    c.is_test ??= false;
  }
}

/**
 * `col.op.valor` de PostgREST: `eq`, `is` y `neq` (lo que usan admin.ts y los
 * filtros de leads por rol). `neq` sigue la semántica de SQL: una fila con la
 * columna nula o ausente NO lo cumple (`NULL <> 'x'` no es verdadero), por eso
 * el filtro real lo acompaña de `is.null`.
 */
function condicion(expr: string): (f: Fila) => boolean {
  const [col, op, crudo] = expr.split('.');
  const valor = crudo === 'null' ? null : crudo === 'true' ? true : crudo === 'false' ? false : crudo;
  if (op === 'is') return (f) => (f[col] ?? null) === valor;
  if (op === 'eq') return (f) => f[col] === valor;
  if (op === 'neq') return (f) => f[col] != null && f[col] !== valor;
  throw new Error(`dbBotAdmin: operador no soportado en or(): ${op}`);
}

class Consulta implements PromiseLike<Resultado> {
  private filtros: Array<(f: Fila) => boolean> = [];
  private modo: 'select' | 'update' | 'delete' | 'upsert' = 'select';
  private carga: Fila = {};
  private orden: { col: string; asc: boolean } | null = null;
  private rango: [number, number] | null = null;
  private tope: number | null = null;
  private pedirFilas = false;
  private contar = false;
  private soloCabecera = false;
  private unica = false;
  private columnas = '';

  constructor(
    private readonly tablas: Tablas,
    private readonly nombre: string,
    private readonly opciones: OpcionesDbFalsa,
  ) {}

  select(cols?: string, o?: { count?: 'exact'; head?: boolean }) {
    if (this.modo === 'select') {
      this.columnas = cols ?? '*';
      this.contar = o?.count === 'exact';
      this.soloCabecera = o?.head === true;
    } else {
      this.pedirFilas = true;
    }
    return this;
  }
  update(fila: Fila) {
    this.modo = 'update';
    this.carga = fila;
    return this;
  }
  delete() {
    this.modo = 'delete';
    return this;
  }
  upsert(fila: Fila, _o?: { onConflict?: string }) {
    this.modo = 'upsert';
    this.carga = fila;
    return this;
  }
  eq(col: string, v: unknown) {
    this.filtros.push((f) => f[col] === v);
    return this;
  }
  or(expr: string) {
    const partes = expr.split(',').map(condicion);
    this.filtros.push((f) => partes.some((p) => p(f)));
    return this;
  }
  neq(col: string, v: unknown) {
    this.filtros.push((f) => f[col] !== v);
    return this;
  }
  in(col: string, vs: unknown[]) {
    this.filtros.push((f) => vs.includes(f[col]));
    return this;
  }
  is(col: string, v: null) {
    this.filtros.push((f) => (f[col] ?? null) === v);
    return this;
  }
  not(col: string, _op: string, v: null) {
    this.filtros.push((f) => (f[col] ?? null) !== v);
    return this;
  }
  gt(col: string, v: string) {
    this.filtros.push((f) => String(f[col]) > v);
    return this;
  }
  gte(col: string, v: string) {
    this.filtros.push((f) => String(f[col]) >= v);
    return this;
  }
  lt(col: string, v: string) {
    this.filtros.push((f) => String(f[col]) < v);
    return this;
  }
  order(col: string, o?: { ascending?: boolean }) {
    this.orden = { col, asc: o?.ascending !== false };
    return this;
  }
  limit(n: number) {
    this.tope = n;
    return this;
  }
  range(a: number, b: number) {
    this.rango = [a, b];
    return this;
  }
  maybeSingle() {
    this.unica = true;
    return this;
  }

  then<A, B>(
    ok?: ((v: Resultado) => A | PromiseLike<A>) | null,
    ko?: ((e: unknown) => B | PromiseLike<B>) | null,
  ): Promise<A | B> {
    return Promise.resolve(this.ejecutar()).then(ok, ko);
  }

  private ejecutar(): Resultado {
    this.opciones.consultas?.push({ tabla: this.nombre, modo: this.modo });
    if (this.modo === 'select' && this.opciones.columnasAusentes?.length) {
      const nombradas = this.columnas.split(',').map((c) => c.trim());
      const ausente = this.opciones.columnasAusentes.some((c) => nombradas.includes(c));
      this.opciones.selects?.push({ tabla: this.nombre, columnas: this.columnas, ok: !ausente });
      if (ausente) return { data: null, error: { code: this.opciones.codigoColumnaAusente ?? '42703' } };
    }
    const fallar = this.opciones.fallar ?? [];
    if (fallar.includes('*') || fallar.includes(this.nombre)) {
      return { data: null, error: { code: 'XX000' } };
    }
    derivar(this.tablas);
    const tabla = (this.tablas[this.nombre] ??= []);

    if (this.modo === 'upsert') {
      const existente = tabla.find((f) => f.id === this.carga.id);
      if (existente) Object.assign(existente, this.carga);
      else tabla.push({ ...this.carga });
      return { data: null, error: null };
    }

    let filas = tabla.filter((f) => this.filtros.every((p) => p(f)));

    if (this.modo === 'update') {
      for (const f of filas) Object.assign(f, this.carga);
      derivar(this.tablas);
      return { data: this.pedirFilas ? filas.map((f) => ({ ...f })) : null, error: null };
    }
    if (this.modo === 'delete') {
      this.tablas[this.nombre] = tabla.filter((f) => !filas.includes(f));
      if (this.nombre === 'conversations') {
        const ids = new Set(filas.map((f) => f.id));
        if (this.tablas.messages) this.tablas.messages = this.tablas.messages.filter((m) => !ids.has(m.conversation_id));
        for (const l of this.tablas.leads ?? []) if (ids.has(l.conversation_id)) l.conversation_id = null;
      }
      return { data: this.pedirFilas ? filas.map((f) => ({ ...f })) : null, error: null };
    }

    const total = filas.length;
    if (this.orden) {
      const { col, asc } = this.orden;
      filas = [...filas].sort((a, b) => (String(a[col]) < String(b[col]) ? -1 : String(a[col]) > String(b[col]) ? 1 : 0) * (asc ? 1 : -1));
    }
    // PostgREST: un rango que empieza después de la última fila es un 416
    // (PGRST103), sin filas ni total. Desde 0 sobre una tabla vacía, no.
    if (this.rango && this.rango[0] > 0 && this.rango[0] >= total) {
      return { data: null, error: { code: 'PGRST103' }, count: null };
    }
    if (this.rango) filas = filas.slice(this.rango[0], this.rango[1] + 1);
    if (this.tope !== null) filas = filas.slice(0, this.tope);
    // Con `columnasAusentes` el doble también devuelve solo lo pedido, para que un `select` sin la columna no la entregue.
    const pedidas = this.opciones.columnasAusentes?.length && this.columnas !== '*' ? this.columnas.split(',').map((c) => c.trim()) : null;
    const copia = filas.map((f) => (pedidas ? Object.fromEntries(pedidas.filter((c) => c in f).map((c) => [c, f[c]])) : { ...f }));
    return {
      data: this.soloCabecera ? null : this.unica ? (copia[0] ?? null) : copia,
      error: null,
      count: this.contar ? total : null,
    };
  }
}

/** Las RPC de 20261213_bot_admin.sql, con la misma semántica que su SQL. */
function rpc(tablas: Tablas, opciones: OpcionesDbFalsa, nombre: string, args: Record<string, unknown>): Resultado {
  opciones.consultas?.push({ tabla: `rpc:${nombre}`, modo: 'rpc' });
  const fallar = opciones.fallar ?? [];
  if (fallar.includes('*') || fallar.includes(`rpc:${nombre}`)) return { data: null, error: { code: 'XX000' } };

  if (nombre === 'bot_ultimos_mensajes') {
    const ids = new Set(args.p_ids as unknown[]);
    const ultimo = new Map<unknown, Fila>();
    for (const m of tablas.messages ?? []) {
      if (!ids.has(m.conversation_id)) continue;
      const previo = ultimo.get(m.conversation_id);
      if (!previo || ms(m.created_at) > ms(previo.created_at)) ultimo.set(m.conversation_id, m);
    }
    const data = [...ultimo.values()].map((m) => ({
      conversation_id: m.conversation_id,
      content: String(m.content ?? '').slice(0, 400),
      created_at: m.created_at,
    }));
    return { data, error: null };
  }

  if (nombre === 'bot_conteos_mes') {
    const desde = ms(args.p_desde);
    const hasta = args.p_hasta === null ? Number.POSITIVE_INFINITY : ms(args.p_hasta);
    const lleno = (v: unknown) => typeof v === 'string' && v.replace(/^[ \t\r\n]+|[ \t\r\n]+$/g, '') !== '';
    const filas = (tablas.conversations ?? []).filter(
      (c) => c.variant === 'sales_bot' && c.is_test !== true && ms(c.created_at) >= desde && ms(c.created_at) < hasta,
    );
    const data = [
      {
        conversaciones: filas.length,
        con_datos: filas.filter((c) => c.bot_status === 'with_contact' || lleno(c.visitor_phone) || lleno(c.visitor_email)).length,
        cotizaciones: filas.filter((c) => lleno(c.quoted_service)).length,
      },
    ];
    return { data, error: null };
  }

  return { data: null, error: { code: 'PGRST202' } };
}

export function crearDbAdminFalsa(tablas: Tablas, opciones: OpcionesDbFalsa = {}): SupabaseClient {
  return {
    from: (nombre: string) => new Consulta(tablas, nombre, opciones),
    rpc: (nombre: string, args: Record<string, unknown> = {}) => Promise.resolve(rpc(tablas, opciones, nombre, args)),
  } as unknown as SupabaseClient;
}
