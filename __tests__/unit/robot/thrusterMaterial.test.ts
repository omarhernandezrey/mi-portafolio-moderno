import {
  AdditiveBlending,
  BoxGeometry,
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  Uint16BufferAttribute,
} from 'three';
import {
  ATRIBUTO_EJE,
  crearLlamaPropulsor,
  geometriaConEje,
  intensidadLlama,
  largoLlama,
} from '@/lib/robot/thrusterMaterial';

describe('intensidadLlama', () => {
  it('es determinista y está acotada', () => {
    expect(intensidadLlama(1, 3.21, false)).toBe(intensidadLlama(1, 3.21, false));
    for (let t = 0; t < 20; t += 0.013) {
      const v = intensidadLlama(1.4, t, false);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(2);
    }
  });

  it('con empuje 0 la llama se apaga y escala con el empuje', () => {
    expect(intensidadLlama(0, 1.7, false)).toBe(0);
    expect(intensidadLlama(1.4, 0.5, true)).toBeGreaterThan(intensidadLlama(0.7, 0.5, true));
  });

  it('parpadea entre 8 y 14 Hz', () => {
    const dt = 0.001;
    let cruces = 0;
    let previo = intensidadLlama(1, 0, false) - 1;
    for (let t = dt; t <= 1; t += dt) {
      const v = intensidadLlama(1, t, false) - 1;
      if (previo < 0 !== v < 0) cruces++;
      previo = v;
    }
    // Cada ciclo cruza el reposo dos veces (el jitter añade algún cruce extra).
    expect(cruces / 2).toBeGreaterThanOrEqual(6);
    expect(cruces / 2).toBeLessThanOrEqual(24);
  });

  it('con reducir solo hay un pulso suave y lento', () => {
    let min = Infinity;
    let max = -Infinity;
    for (let t = 0; t < 10; t += 0.01) {
      const v = intensidadLlama(1, t, true);
      min = Math.min(min, v);
      max = Math.max(max, v);
    }
    expect(max - min).toBeLessThanOrEqual(0.2);
    // Cambio máximo entre fotogramas (60 fps) mucho menor que el del parpadeo.
    expect(Math.abs(intensidadLlama(1, 0.5 + 1 / 60, true) - intensidadLlama(1, 0.5, true))).toBeLessThan(0.01);
  });

  it('sanea entradas no finitas', () => {
    expect(Number.isFinite(intensidadLlama(NaN, NaN, false))).toBe(true);
    expect(Number.isFinite(intensidadLlama(Infinity, Infinity, true))).toBe(true);
  });
});

describe('crearLlamaPropulsor', () => {
  function escena() {
    const g = new Group();
    const llama = new MeshStandardMaterial({ name: 'RB_Energia_Cian' });
    const casco = new MeshStandardMaterial({ name: 'RB_Blanco_Carcasa' });
    const a = new Mesh(new BoxGeometry(), llama);
    const b = new Mesh(new BoxGeometry(), casco);
    g.add(a, b);
    return { g, a, b, llama, casco };
  }

  it('copia y parchea solo los materiales RB_Energia*, y los restaura al liberar', () => {
    const { g, a, b, llama, casco } = escena();
    const l = crearLlamaPropulsor(g);
    const copia = a.material as MeshStandardMaterial;
    expect(copia).not.toBe(llama);
    expect(copia.blending).toBe(AdditiveBlending);
    expect(copia.depthWrite).toBe(false);
    expect(copia.transparent).toBe(true);
    expect(b.material).toBe(casco);
    expect(llama.blending).not.toBe(AdditiveBlending);
    l.actualizar(1, 1, false);
    const spy = jest.spyOn(copia, 'dispose');
    l.dispose();
    expect(a.material).toBe(llama);
    expect(spy).toHaveBeenCalled();
  });
});

describe('largoLlama', () => {
  it('crece con la intensidad, acotado y saneado', () => {
    expect(largoLlama(1)).toBeGreaterThan(1.5);
    expect(largoLlama(2)).toBeGreaterThan(largoLlama(1));
    expect(largoLlama(10)).toBeLessThanOrEqual(3);
    expect(largoLlama(0)).toBeGreaterThan(0);
    expect(Number.isFinite(largoLlama(NaN))).toBe(true);
  });

  it('con reducir el largo apenas cambia entre fotogramas', () => {
    const a = largoLlama(intensidadLlama(1, 0.5, true));
    const b = largoLlama(intensidadLlama(1, 0.5 + 1 / 60, true));
    expect(Math.abs(a - b)).toBeLessThan(0.02);
  });
});

describe('geometriaConEje', () => {
  // Dos penachos (huesos 0 y 1): uv.y = 1 en la tobera y 0 en la punta, como llega del glTF.
  function penachos() {
    const g = new BufferGeometry();
    const pos = [0, 1, 0, 0, 0.5, 0, /* hueso 1 */ 0, 1, -1, 0, 1, -1.4];
    const uv = [0, 1, 0, 0, 0, 1, 0, 0];
    const idx = [0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];
    const w = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];
    g.setAttribute('position', new Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
    g.setAttribute('skinIndex', new Uint16BufferAttribute(idx, 4));
    g.setAttribute('skinWeight', new Float32BufferAttribute(w, 4));
    return g;
  }

  it('da a cada vértice el eje tobera→punta de su propio penacho, sin tocar la original', () => {
    const original = penachos();
    const g = geometriaConEje(original);
    expect(g).not.toBe(original);
    expect(original.getAttribute(ATRIBUTO_EJE)).toBeUndefined();
    const e = g.getAttribute(ATRIBUTO_EJE);
    expect([e.getX(0), e.getY(0), e.getZ(0)].map((x) => +x.toFixed(4))).toEqual([0, -0.5, 0]);
    expect([e.getX(3), e.getY(3), e.getZ(3)].map((x) => +x.toFixed(4))).toEqual([0, 0, -0.4]);
  });

  it('sin UV deja el eje a cero', () => {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute([0, 0, 0], 3));
    const e = geometriaConEje(g).getAttribute(ATRIBUTO_EJE);
    expect(e.getY(0)).toBe(0);
  });

  it('crearLlamaPropulsor sustituye la geometría y la restaura al liberar', () => {
    const geo = penachos();
    const m = new Mesh(geo, new MeshStandardMaterial({ name: 'RB_Energia_Azul' }));
    const g = new Group();
    g.add(m);
    const l = crearLlamaPropulsor(g);
    expect(m.geometry).not.toBe(geo);
    expect(m.geometry.getAttribute(ATRIBUTO_EJE)).toBeDefined();
    l.dispose();
    expect(m.geometry).toBe(geo);
  });
});
