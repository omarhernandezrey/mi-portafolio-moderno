import { fechaHora } from '@/lib/admin/fechaHora';
import { fechaHora as fechaHoraReexportada } from '@/components/admin/bot/etiquetas';

describe('fechaHora', () => {
  it('dice «Sin fecha» cuando no hay valor', () => {
    expect(fechaHora(null)).toBe('Sin fecha');
  });

  it('formatea una fecha ISO en hora de Bogotá', () => {
    // 21:05 UTC = 16:05 en Bogotá (UTC-5, sin horario de verano).
    const texto = fechaHora('2025-12-13T21:05:00.000Z');
    expect(texto).toContain('13');
    expect(texto).toMatch(/4:05/);
  });

  it('etiquetas.tsx sigue exportándola', () => {
    expect(fechaHoraReexportada).toBe(fechaHora);
  });
});
