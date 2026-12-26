/** El doble de la base entiende `neq` dentro de `or()` con la semántica de SQL. */
import { crearDbAdminFalsa } from '../helpers/dbBotAdmin';

const leads = () => [{ id: 'a', source: null }, { id: 'b', source: 'sales_bot' }, { id: 'c', source: 'manual' }, { id: 'd' }];

async function ids(expr: string): Promise<string[]> {
  const { data } = await crearDbAdminFalsa({ leads: leads() }).from('leads').select('id').or(expr);
  return ((data as { id: string }[]) ?? []).map((f) => f.id);
}

describe('dbBotAdmin: or() con neq', () => {
  it('neq solo deja las filas con valor distinto: nulo y ausente no cumplen (como NULL <> x en SQL)', async () => {
    expect(await ids('source.neq.sales_bot')).toEqual(['c']);
  });

  it('el filtro real del panel (is.null + neq) deja nulos, ausentes y otras fuentes', async () => {
    expect(await ids('source.is.null,source.neq.sales_bot')).toEqual(['a', 'c', 'd']);
  });

  it('un operador desconocido dentro de or() sigue lanzando', () => {
    expect(() => crearDbAdminFalsa({ leads: leads() }).from('leads').select('id').or('source.gt.x')).toThrow(/operador no soportado/);
  });
});
