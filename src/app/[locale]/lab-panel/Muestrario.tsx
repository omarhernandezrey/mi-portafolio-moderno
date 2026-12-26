'use client';

import React, { useState } from 'react';
import { ExternalLink, Inbox, Plus, Search, Trash2 } from 'lucide-react';
import {
  AdminButton,
  AdminCard,
  Checkbox,
  DataTable,
  Dialog,
  EmptyState,
  ErrorState,
  Input,
  Pagination,
  PriorityBadge,
  RowActionItem,
  RowActionsMenu,
  Select,
  StatusBadge,
  CountBadge,
  Switch,
  TabPanel,
  Tabs,
  Textarea,
  type Column,
} from '@/components/admin/ui';

/**
 * Muestrario de primitivos del panel. Vive solo en el laboratorio de
 * desarrollo: cada fila y cada cifra es de PRUEBA y está rotulada como tal.
 */

interface FilaPrueba {
  id: string;
  nombre: string;
  correo: string;
  estado: string;
  prioridad: string;
  monto: string;
  fecha: string;
}

const FILAS: FilaPrueba[] = [
  { id: 'p1', nombre: 'Cliente de prueba A', correo: 'a@ejemplo.test', estado: 'new', prioridad: 'urgent', monto: '$ 4.200.000', fecha: '2026-12-14' },
  { id: 'p2', nombre: 'Cliente de prueba B', correo: 'b@ejemplo.test', estado: 'contacted', prioridad: 'high', monto: '$ 1.850.000', fecha: '2026-12-11' },
  { id: 'p3', nombre: 'Cliente de prueba C', correo: 'c@ejemplo.test', estado: 'in_progress', prioridad: 'medium', monto: '$ 960.000', fecha: '2026-12-09' },
  { id: 'p4', nombre: 'Cliente de prueba D', correo: 'd@ejemplo.test', estado: 'paid', prioridad: 'low', monto: '$ 12.400.000', fecha: '2026-12-02' },
  { id: 'p5', nombre: 'Cliente de prueba E', correo: 'e@ejemplo.test', estado: 'lost', prioridad: 'low', monto: '$ 0', fecha: '2026-11-28' },
];

const COLUMNAS: Column<FilaPrueba>[] = [
  { id: 'nombre', header: 'Cliente', mobile: 'primary', cell: (f) => <span className="font-semibold">{f.nombre}</span> },
  { id: 'correo', header: 'Correo', mobile: 'meta', cell: (f) => <span className="text-admin-muted">{f.correo}</span> },
  { id: 'estado', header: 'Estado', cell: (f) => <StatusBadge status={f.estado} size="sm" /> },
  { id: 'prioridad', header: 'Prioridad', cell: (f) => <PriorityBadge priority={f.prioridad} /> },
  { id: 'fecha', header: 'Fecha', cell: (f) => <span className="font-mono text-xs tabular-nums text-admin-muted">{f.fecha}</span> },
  { id: 'monto', header: 'Monto', align: 'right', cell: (f) => f.monto },
];

const PESTANAS = [
  { id: 'filas', label: 'Con filas', count: FILAS.length },
  { id: 'vacia', label: 'Vacía', count: 0 },
  { id: 'cargando', label: 'Cargando' },
  { id: 'error', label: 'Error' },
] as const;

const ESTADOS = ['new', 'contacted', 'followed_up', 'in_progress', 'paid', 'cold', 'lost', 'archived', 'open', 'waiting_client', 'closed', 'draft', 'sent', 'cancelled'];

function Seccion({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-sm font-semibold text-admin-ink">{titulo}</h2>
      {children}
    </section>
  );
}

export function Muestrario() {
  const [pestana, setPestana] = useState<string>('filas');
  const [dialogo, setDialogo] = useState(false);
  const [activo, setActivo] = useState(true);
  const [acepta, setAcepta] = useState(false);

  return (
    <div className="space-y-8">
      <Seccion titulo="Tabla (PRUEBA)">
        <Tabs items={PESTANAS} activeId={pestana} onChange={setPestana} ariaLabel="Estados de la tabla de prueba" />
        <TabPanel tabId="filas" activeId={pestana}>
          <DataTable
            caption="Clientes de prueba"
            columns={COLUMNAS}
            rows={FILAS}
            rowKey={(f) => f.id}
            onRowClick={() => undefined}
            actions={(f) => (
              <RowActionsMenu label={f.nombre}>
                <RowActionItem icon={<ExternalLink size={16} />} onClick={() => undefined}>
                  Abrir
                </RowActionItem>
                <RowActionItem tone="danger" icon={<Trash2 size={16} />} onClick={() => undefined}>
                  Eliminar
                </RowActionItem>
              </RowActionsMenu>
            )}
          />
          <AdminCard padding="none" className="mt-3">
            <Pagination page={2} totalPages={7} total={64} pageSize={10} basePath="/es/lab-panel" />
          </AdminCard>
        </TabPanel>
        <TabPanel tabId="vacia" activeId={pestana}>
          <DataTable
            caption="Tabla vacía de prueba"
            columns={COLUMNAS}
            rows={[]}
            rowKey={(f) => f.id}
            empty={
              <EmptyState
                icon={<Inbox size={20} />}
                title="Todavía no hay registros"
                description="Cuando llegue el primero aparecerá aquí. Este es el estado vacío del panel."
                action={
                  <AdminButton variant="primary" icon={<Plus size={18} className="shrink-0" />}>
                    Crear registro
                  </AdminButton>
                }
              />
            }
          />
        </TabPanel>
        <TabPanel tabId="cargando" activeId={pestana}>
          <DataTable caption="Tabla cargando" columns={COLUMNAS} rows={[]} rowKey={(f) => f.id} loading />
        </TabPanel>
        <TabPanel tabId="error" activeId={pestana}>
          <ErrorState />
        </TabPanel>
      </Seccion>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
        <Seccion titulo="Formulario">
          <AdminCard padding="normal">
            <form className="space-y-4" onSubmit={(e) => e.preventDefault()}>
              <Input label="Nombre" placeholder="Nombre del cliente" required />
              <Input
                label="Buscar"
                placeholder="Correo o empresa"
                startAdornment={<Search size={16} />}
                hint="Busca por correo, nombre o empresa."
              />
              <Input label="Correo" defaultValue="no-es-un-correo" error="Escribe un correo válido, como nombre@dominio.com." />
              <Select
                label="Estado"
                placeholder="Elige un estado"
                options={[
                  { value: 'new', label: 'Nuevo' },
                  { value: 'contacted', label: 'Contactado' },
                  { value: 'paid', label: 'Pagado' },
                ]}
              />
              <Textarea label="Notas" rows={3} placeholder="Contexto de la conversación" />
              <Switch checked={activo} onChange={setActivo} label="Visible en el sitio" hint="Se publica al guardar." />
              <Checkbox checked={acepta} onChange={(e) => setAcepta(e.target.checked)} label="Notificar al cliente" />
              <div className="flex flex-wrap gap-2 pt-1">
                <AdminButton type="submit" variant="primary">
                  Guardar cambios
                </AdminButton>
                <AdminButton type="button">Cancelar</AdminButton>
              </div>
            </form>
          </AdminCard>
        </Seccion>

        <div className="space-y-8">
          <Seccion titulo="Botones">
            <div className="flex flex-wrap items-center gap-2">
              <AdminButton variant="primary" icon={<Plus size={18} className="shrink-0" />}>
                Primario
              </AdminButton>
              <AdminButton>Secundario</AdminButton>
              <AdminButton variant="ghost">Fantasma</AdminButton>
              <AdminButton variant="danger" icon={<Trash2 size={18} className="shrink-0" />}>
                Eliminar
              </AdminButton>
              <AdminButton disabled>Deshabilitado</AdminButton>
              <AdminButton onClick={() => setDialogo(true)}>Abrir diálogo</AdminButton>
            </div>
          </Seccion>

          <Seccion titulo="Insignias de estado">
            <div className="flex flex-wrap gap-2">
              {ESTADOS.map((e) => (
                <StatusBadge key={e} status={e} />
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              {['urgent', 'high', 'medium', 'low'].map((p) => (
                <PriorityBadge key={p} priority={p} />
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-2xs font-semibold uppercase tracking-[0.06em] text-text-muted">
                Contador de prueba
              </span>
              <CountBadge count={3} label="3 de prueba" />
              <CountBadge count={12} label="12 de prueba" />
              <CountBadge count={128} label="128 de prueba" />
            </div>
          </Seccion>
        </div>
      </div>

      <Dialog
        open={dialogo}
        onClose={() => setDialogo(false)}
        title="Eliminar el registro de prueba"
        description="Esta acción no se puede deshacer. El registro deja de aparecer en el panel."
        size="sm"
        footer={
          <>
            <AdminButton onClick={() => setDialogo(false)}>Conservar</AdminButton>
            <AdminButton variant="danger" onClick={() => setDialogo(false)}>
              Eliminar registro
            </AdminButton>
          </>
        }
      />
    </div>
  );
}
