/**
 * Cliente de Supabase falso, en memoria, con las operaciones que usa
 * `crearRepositorioSupabase`. Solo para pruebas: no toca la red.
 */
import type { SupabaseClient } from '@supabase/supabase-js';

export type FilaFalsa = Record<string, unknown>;
export type TablasFalsas = Record<string, FilaFalsa[]>;

type Filtro = (f: FilaFalsa) => boolean;

interface Resultado {
  data: unknown;
  error: { code: string } | null;
}

export interface OpcionesDbFalsa {
  /**
   * Columnas que la «base» todavía no tiene: un `insert` que las nombra responde `PGRST204`, como PostgREST.
   * Cada intento, con o sin error, queda en `intentos`.
   */
  columnasAusentes?: readonly string[];
  intentos?: { tabla: string; columnas: string[]; ok: boolean }[];
}

class Consulta implements PromiseLike<Resultado> {
  private filtros: Filtro[] = [];
  private modo: 'select' | 'insert' | 'update' = 'select';
  private carga: FilaFalsa = {};
  private orden: { col: string; asc: boolean } | null = null;
  private rango: [number, number] | null = null;
  private tope: number | null = null;
  private devolver = false;

  constructor(
    private readonly tablas: TablasFalsas,
    private readonly nombre: string,
    private readonly contador: { n: number },
    private readonly opciones: OpcionesDbFalsa = {},
  ) {}

  select(_cols?: string) {
    if (this.modo !== 'select') this.devolver = true;
    return this;
  }
  insert(fila: FilaFalsa) {
    this.modo = 'insert';
    this.carga = fila;
    return this;
  }
  update(fila: FilaFalsa) {
    this.modo = 'update';
    this.carga = fila;
    return this;
  }
  eq(col: string, v: unknown) {
    this.filtros.push((f) => f[col] === v);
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
  gte(col: string, v: string) {
    this.filtros.push((f) => String(f[col]) >= v);
    return this;
  }
  ilike(col: string, patron: string) {
    const lit = patron.replace(/\\([\\%_])/g, '$1').toLowerCase();
    this.filtros.push((f) => String(f[col] ?? '').toLowerCase() === lit);
    return this;
  }
  like(col: string, patron: string) {
    const lit = patron.replace(/^%|%$/g, '').replace(/\\([\\%_])/g, '$1');
    this.filtros.push((f) => String(f[col] ?? '').includes(lit));
    return this;
  }
  order(col: string, o: { ascending: boolean }) {
    this.orden = { col, asc: o.ascending };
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
  single() {
    return this.then((r) => {
      const filas = r.data as FilaFalsa[];
      return { data: filas[0] ?? null, error: null };
    }) as Promise<Resultado>;
  }

  then<A, B>(
    ok?: ((v: Resultado) => A | PromiseLike<A>) | null,
    ko?: ((e: unknown) => B | PromiseLike<B>) | null,
  ): Promise<A | B> {
    return Promise.resolve(this.ejecutar()).then(ok, ko);
  }

  private ejecutar(): Resultado {
    const tabla = (this.tablas[this.nombre] ??= []);
    if (this.modo === 'insert') {
      const ausente = (this.opciones.columnasAusentes ?? []).some((c) => c in this.carga);
      this.opciones.intentos?.push({ tabla: this.nombre, columnas: Object.keys(this.carga), ok: !ausente });
      if (ausente) return { data: null, error: { code: 'PGRST204' } };
      const n = ++this.contador.n;
      const fila = { id: `${this.nombre}-${n}`, created_at: new Date(1_800_000_000_000 + n).toISOString(), ...this.carga };
      tabla.push(fila);
      return { data: [fila], error: null };
    }
    let filas = tabla.filter((f) => this.filtros.every((p) => p(f)));
    if (this.modo === 'update') {
      for (const f of filas) Object.assign(f, this.carga);
      return { data: this.devolver ? filas : null, error: null };
    }
    if (this.orden) {
      const { col, asc } = this.orden;
      filas = [...filas].sort((a, b) => (String(a[col]) < String(b[col]) ? -1 : 1) * (asc ? 1 : -1));
    }
    if (this.rango) filas = filas.slice(this.rango[0], this.rango[1] + 1);
    if (this.tope !== null) filas = filas.slice(0, this.tope);
    return { data: filas, error: null };
  }
}

export function crearDbFalsa(tablas: TablasFalsas, opciones: OpcionesDbFalsa = {}): SupabaseClient {
  const contador = { n: 0 };
  return { from: (nombre: string) => new Consulta(tablas, nombre, contador, opciones) } as unknown as SupabaseClient;
}
