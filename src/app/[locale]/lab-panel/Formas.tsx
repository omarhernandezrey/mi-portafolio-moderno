'use client';

import React, { useState } from 'react';
import { ChevronRight, Mail, Plus, Search } from 'lucide-react';
import {
  AdminButton,
  AdminButtonLink,
  AdminCard,
  Checkbox,
  DataTable,
  DetailList,
  FilterBar,
  FormActions,
  FormSection,
  Input,
  KpiStrip,
  PageHeader,
  Pagination,
  Panel,
  PriorityBadge,
  Segmented,
  Select,
  StatCard,
  StatusBadge,
  Switch,
  Textarea,
  type Column,
} from '@/components/admin/ui';

/**
 * Las tres formas de página del panel, con datos de PRUEBA: lista, formulario
 * y detalle. Son la referencia de composición para las vistas reales; viven
 * solo en el laboratorio de desarrollo.
 *
 *   /lab-panel?forma=lista | formulario | detalle
 */

const BASE = '/es/lab-panel';

interface ClientePrueba {
  id: string;
  nombre: string;
  correo: string;
  servicio: string;
  estado: string;
  prioridad: string;
  fecha: string;
  monto: string;
}

const CLIENTES: ClientePrueba[] = [
  { id: 'p1', nombre: 'Cliente de prueba A', correo: 'a@ejemplo.test', servicio: 'Sitio corporativo', estado: 'new', prioridad: 'urgent', fecha: '14 dic 2026', monto: '$ 4.200.000' },
  { id: 'p2', nombre: 'Cliente de prueba B', correo: 'b@ejemplo.test', servicio: 'Tienda en línea', estado: 'contacted', prioridad: 'high', fecha: '11 dic 2026', monto: '$ 1.850.000' },
  { id: 'p3', nombre: 'Cliente de prueba C', correo: 'c@ejemplo.test', servicio: 'Panel a medida', estado: 'in_progress', prioridad: 'medium', fecha: '9 dic 2026', monto: '$ 960.000' },
  { id: 'p4', nombre: 'Cliente de prueba D', correo: 'd@ejemplo.test', servicio: 'Mantenimiento', estado: 'paid', prioridad: 'low', fecha: '2 dic 2026', monto: '$ 12.400.000' },
  { id: 'p5', nombre: 'Cliente de prueba E', correo: 'e@ejemplo.test', servicio: 'Consulta general', estado: 'lost', prioridad: 'low', fecha: '28 nov 2026', monto: '$ 0' },
];

const COLUMNAS: Column<ClientePrueba>[] = [
  { id: 'nombre', header: 'Cliente', mobile: 'primary', cell: (c) => <span className="font-semibold">{c.nombre}</span> },
  { id: 'correo', header: 'Correo', mobile: 'meta', cell: (c) => <span className="text-admin-muted">{c.correo}</span> },
  { id: 'servicio', header: 'Servicio', cell: (c) => c.servicio },
  { id: 'estado', header: 'Estado', cell: (c) => <StatusBadge status={c.estado} size="sm" /> },
  { id: 'prioridad', header: 'Prioridad', cell: (c) => <PriorityBadge priority={c.prioridad} /> },
  { id: 'fecha', header: 'Recibido', cell: (c) => <span className="admin-num text-xs text-admin-muted">{c.fecha}</span> },
  { id: 'monto', header: 'Presupuesto', align: 'right', cell: (c) => c.monto },
];

const ESTADOS = [
  { value: '', label: 'Todos los estados' },
  { value: 'new', label: 'Nuevo' },
  { value: 'contacted', label: 'Contactado' },
  { value: 'paid', label: 'Pagado' },
];

/** Lista: cabecera con la acción principal, cinta de KPI, filtros, tabla y paginación. */
export function FormaLista() {
  return (
    <div className="space-y-4 lg:space-y-5">
      <PageHeader
        title="Clientes (PRUEBA)"
        description="Forma de lista: la acción principal arriba, los indicadores del periodo, los filtros y la tabla con su paginación."
        actions={
          <AdminButtonLink href={`${BASE}?forma=formulario`} variant="primary" icon={<Plus size={18} className="shrink-0" />}>
            Nuevo cliente
          </AdminButtonLink>
        }
      />

      <KpiStrip label="Indicadores de prueba" columns={4}>
        <StatCard title="Recibidos este mes" value="14" trend={{ value: '+40 %', direction: 'up', label: 'frente al mes anterior' }} />
        <StatCard title="Sin responder" value="2" color="warning" description="Llevan más de 24 horas abiertos." />
        <StatCard title="Ganados" value="5" trend={{ value: '+1', direction: 'up', label: 'frente al mes anterior' }} />
        <StatCard title="Presupuesto abierto" value="$ 7,0 M" description="Suma de los que siguen en curso." />
      </KpiStrip>

      <FilterBar label="Filtrar clientes de prueba" onSubmit={(e) => e.preventDefault()}>
        <Input
          label="Buscar"
          hideLabel
          name="q"
          placeholder="Buscar por nombre, correo o empresa"
          startAdornment={<Search size={16} />}
          containerClassName="sm:min-w-64 sm:flex-1"
        />
        <Select label="Estado" hideLabel name="estado" defaultValue="" options={ESTADOS} containerClassName="sm:w-52" />
        <AdminButton type="submit">Filtrar</AdminButton>
      </FilterBar>

      <DataTable
        caption="Clientes de prueba"
        columns={COLUMNAS}
        rows={CLIENTES}
        rowKey={(c) => c.id}
        actions={(c) => (
          <AdminButtonLink href={`${BASE}?forma=detalle`} size="sm" aria-label={`Abrir ${c.nombre}`}>
            Abrir
            <ChevronRight size={16} aria-hidden="true" className="shrink-0" />
          </AdminButtonLink>
        )}
        footer={<Pagination page={2} totalPages={7} total={64} pageSize={10} basePath={BASE} query={{ forma: 'lista' }} />}
      />
    </div>
  );
}

/** Formulario: vuelta a la lista, secciones con su encabezado y un único pie de acciones. */
export function FormaFormulario() {
  const [seguimiento, setSeguimiento] = useState(true);
  const [avisar, setAvisar] = useState(false);
  const [prioridad, setPrioridad] = useState<'low' | 'medium' | 'high' | 'urgent'>('medium');

  return (
    <div className="space-y-4 lg:space-y-5">
      <PageHeader
        back={{ href: `${BASE}?forma=lista`, label: 'Clientes' }}
        title="Nuevo cliente (PRUEBA)"
        description="Forma de formulario: una sola superficie, secciones separadas por filetes y las acciones al pie."
      />

      <AdminCard padding="large">
        <form className="space-y-5" onSubmit={(e) => e.preventDefault()} noValidate>
          <FormSection title="Contacto" description="Cómo ubicar a la persona que escribe.">
            <Input label="Nombre" name="nombre" placeholder="Nombre y apellido" required autoComplete="name" />
            <Input label="Correo" name="correo" type="email" placeholder="nombre@dominio.com" required autoComplete="email" />
            <Input label="Teléfono" name="telefono" type="tel" placeholder="300 000 0000" hint="Con indicativo si no es de Colombia." autoComplete="tel" />
            <Input label="Empresa" name="empresa" placeholder="Nombre de la empresa" autoComplete="organization" />
          </FormSection>

          <FormSection title="Proyecto" description="Lo que pide y con cuánto cuenta.">
            <Select
              label="Servicio"
              name="servicio"
              placeholder="Elige un servicio"
              defaultValue=""
              options={[
                { value: 'sitio', label: 'Sitio corporativo' },
                { value: 'tienda', label: 'Tienda en línea' },
                { value: 'panel', label: 'Panel a medida' },
              ]}
            />
            <Input label="Presupuesto" name="presupuesto" inputMode="numeric" placeholder="0" endAdornment="COP" />
            <Textarea
              label="Notas"
              name="notas"
              rows={4}
              placeholder="Contexto de la conversación, plazos, referencias."
              containerClassName="sm:col-span-2"
            />
          </FormSection>

          <FormSection title="Seguimiento" description="Qué pasa después de guardar." columns={1}>
            {/* El caso más ancho del panel: cuatro segmentos, como la
                prioridad del alta de ticket. Aquí se mide que quepa a 320 px. */}
            <div className="space-y-1.5">
              <span className="block text-label font-medium text-admin-ink">Prioridad</span>
              <Segmented
                ariaLabel="Prioridad"
                value={prioridad}
                onChange={setPrioridad}
                options={[
                  { value: 'low', label: 'Baja' },
                  { value: 'medium', label: 'Media' },
                  { value: 'high', label: 'Alta' },
                  { value: 'urgent', label: 'Urgente' },
                ]}
              />
            </div>
            <Switch checked={seguimiento} onChange={setSeguimiento} label="Programar recordatorio" hint="Te avisa en 48 horas si no hay respuesta." />
            <Checkbox checked={avisar} onChange={(e) => setAvisar(e.target.checked)} label="Enviar correo de bienvenida al cliente" />
          </FormSection>

          <FormActions note="Los campos con asterisco son obligatorios.">
            <AdminButtonLink href={`${BASE}?forma=lista`}>Cancelar</AdminButtonLink>
            <AdminButton type="submit" variant="primary">
              Guardar cliente
            </AdminButton>
          </FormActions>
        </form>
      </AdminCard>
    </div>
  );
}

const ACTIVIDAD = [
  { id: 'a1', cuando: '14 dic 2026 · 10:42', texto: 'Llegó por el formulario de contacto.' },
  { id: 'a2', cuando: '14 dic 2026 · 15:10', texto: 'Se le respondió por correo con la propuesta inicial.' },
  { id: 'a3', cuando: '16 dic 2026 · 09:05', texto: 'Pidió una llamada para revisar el alcance.' },
];

/** Detalle: vuelta, estado junto al título, contenido a la izquierda y ficha a la derecha. */
export function FormaDetalle() {
  return (
    <div className="space-y-4 lg:space-y-5">
      <PageHeader
        back={{ href: `${BASE}?forma=lista`, label: 'Clientes' }}
        title="Cliente de prueba A"
        description={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <StatusBadge status="new" size="sm" />
            <PriorityBadge priority="urgent" />
            <span>Recibido el 14 dic 2026</span>
          </span>
        }
        actions={
          <>
            <AdminButtonLink href="mailto:a@ejemplo.test" icon={<Mail size={18} className="shrink-0" />}>
              Escribirle
            </AdminButtonLink>
            <AdminButton variant="primary">Marcar como contactado</AdminButton>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start lg:gap-5">
        <div className="min-w-0 space-y-4 lg:space-y-5">
          <Panel title="Mensaje" description="Tal como lo escribió en el formulario.">
            <p className="max-w-prose text-sm leading-relaxed text-admin-ink">
              Texto de PRUEBA. Necesitamos renovar el sitio de la empresa antes de marzo: catálogo, formulario de
              cotización y una zona de clientes. Ya tenemos identidad visual y los textos principales.
            </p>
          </Panel>

          <Panel title="Actividad" description="Del más antiguo al más reciente." padding="none">
            <ol className="divide-y divide-admin-line">
              {ACTIVIDAD.map((a) => (
                <li key={a.id} className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-baseline sm:gap-4 md:px-5">
                  <time className="admin-num shrink-0 text-xs text-text-muted sm:w-44">{a.cuando}</time>
                  <span className="text-sm text-admin-ink">{a.texto}</span>
                </li>
              ))}
            </ol>
          </Panel>
        </div>

        <div className="min-w-0 space-y-4 lg:space-y-5">
          <Panel title="Ficha" padding="none">
            <DetailList
              items={[
                { label: 'Correo', value: 'a@ejemplo.test' },
                { label: 'Teléfono', value: null },
                { label: 'Empresa', value: 'Empresa de prueba' },
                { label: 'Servicio', value: 'Sitio corporativo' },
                { label: 'Presupuesto', value: <span className="admin-num">$ 4.200.000</span> },
              ]}
            />
          </Panel>

          <Panel title="Estado">
            <form className="space-y-3" onSubmit={(e) => e.preventDefault()}>
              <Select label="Etapa" name="etapa" defaultValue="new" options={ESTADOS.slice(1)} />
              <AdminButton type="submit" className="w-full">
                Guardar etapa
              </AdminButton>
            </form>
          </Panel>
        </div>
      </div>
    </div>
  );
}
