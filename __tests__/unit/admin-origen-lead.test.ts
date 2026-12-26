import { FUENTES_LEAD } from '@/lib/bot/estado';
import { etiquetaOrigenLead } from '@/lib/admin/origenLead';

describe('etiquetaOrigenLead', () => {
  it('traduce cada fuente conocida', () => {
    expect(etiquetaOrigenLead('sales_bot')).toBe('Robot de ventas');
    expect(etiquetaOrigenLead('contact_form')).toBe('Formulario');
    expect(etiquetaOrigenLead('budget_calculator')).toBe('Calculadora');
    expect(etiquetaOrigenLead('chatbot')).toBe('Chat anterior');
    expect(etiquetaOrigenLead('manual')).toBe('Manual');
  });

  it('nulo, indefinido o vacío dan «Sin dato»', () => {
    expect(etiquetaOrigenLead(null)).toBe('Sin dato');
    expect(etiquetaOrigenLead(undefined)).toBe('Sin dato');
    expect(etiquetaOrigenLead('')).toBe('Sin dato');
  });

  it('un valor desconocido se devuelve tal cual', () => {
    expect(etiquetaOrigenLead('fuente_nueva')).toBe('fuente_nueva');
  });

  it('cada fuente de la base tiene etiqueta propia y distinta', () => {
    const etiquetas = FUENTES_LEAD.map((f) => etiquetaOrigenLead(f));
    for (const [i, f] of FUENTES_LEAD.entries()) expect(etiquetas[i]).not.toBe(f);
    expect(new Set(etiquetas).size).toBe(FUENTES_LEAD.length);
    expect(etiquetas).not.toContain('Sin dato');
  });
});
