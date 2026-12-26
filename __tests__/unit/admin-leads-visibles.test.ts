import { canAccessAdminPath } from '@/lib/admin/permissions';
import { ADMIN_ROLES, type AdminRole } from '@/lib/admin/roles';
import {
  FILTRO_SIN_LEADS_DEL_ROBOT,
  filtroLeadsVisibles,
  leadEmbebidoParaRol,
  leadVisibleParaRol,
  veLeadsDelRobot,
} from '@/lib/admin/leadsVisibles';

describe('leadsVisibles — quién ve los leads del robot', () => {
  it('veLeadsDelRobot: owner y assistant sí, viewer no', () => {
    expect(veLeadsDelRobot('owner')).toBe(true);
    expect(veLeadsDelRobot('assistant')).toBe(true);
    expect(veLeadsDelRobot('viewer')).toBe(false);
  });

  it('el predicado queda atado a la matriz de permisos de /admin/bot', () => {
    for (const rol of ADMIN_ROLES) {
      if (canAccessAdminPath('/admin/bot', rol)) {
        expect(veLeadsDelRobot(rol)).toBe(true);
      }
    }
  });

  it('filtroLeadsVisibles: null para owner y assistant; filtro exacto para viewer', () => {
    expect(filtroLeadsVisibles('owner')).toBeNull();
    expect(filtroLeadsVisibles('assistant')).toBeNull();
    expect(filtroLeadsVisibles('viewer')).toBe('source.is.null,source.neq.sales_bot');
    expect(FILTRO_SIN_LEADS_DEL_ROBOT).toBe('source.is.null,source.neq.sales_bot');
  });

  it('leadVisibleParaRol: el viewer no ve sales_bot; fuente nula, ausente u otra se ve siempre', () => {
    const viewer: AdminRole = 'viewer';
    expect(leadVisibleParaRol({ source: 'sales_bot' }, viewer)).toBe(false);
    expect(leadVisibleParaRol({ source: 'contact_form' }, viewer)).toBe(true);
    expect(leadVisibleParaRol({ source: null }, viewer)).toBe(true);
    expect(leadVisibleParaRol({}, viewer)).toBe(true);
    expect(leadVisibleParaRol({ source: 'sales_bot' }, 'assistant')).toBe(true);
    expect(leadVisibleParaRol({ source: 'sales_bot' }, 'owner')).toBe(true);
  });

  it('leadEmbebidoParaRol: nulo se queda nulo, oculto pasa a nulo, visible se devuelve', () => {
    const delRobot = { name: 'A', source: 'sales_bot' };
    const delFormulario = { name: 'B', source: 'contact_form' };
    expect(leadEmbebidoParaRol(null, 'viewer')).toBeNull();
    expect(leadEmbebidoParaRol(undefined, 'owner')).toBeNull();
    expect(leadEmbebidoParaRol(delRobot, 'viewer')).toBeNull();
    expect(leadEmbebidoParaRol(delFormulario, 'viewer')).toBe(delFormulario);
    expect(leadEmbebidoParaRol(delRobot, 'assistant')).toBe(delRobot);
  });
});
