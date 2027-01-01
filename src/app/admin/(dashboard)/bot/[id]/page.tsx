import Link from 'next/link';
import { notFound } from 'next/navigation';
import { MessagesSquare } from 'lucide-react';
import { DetailList, EmptyState, PageHeader, Panel } from '@/components/admin/ui';
import ChatBubble from '@/components/admin/ui/ChatBubble';
import LeadActions from '@/components/admin/LeadActions';
import SincronizarAvisos from '@/components/admin/SincronizarAvisos';
import AccionesConversacion from '@/components/admin/bot/AccionesConversacion';
import BandejaEnVivo from '@/components/admin/bot/BandejaEnVivo';
import TarjetasMensaje from '@/components/admin/bot/TarjetasMensaje';
import { EtiquetaEstado, EtiquetaTemperatura, fechaHora } from '@/components/admin/bot/etiquetas';
import { getAdminRole, nivelAalActual } from '@/lib/admin/auth';
import { recibeEventosEnVivo } from '@/lib/admin/mfa';
import { hasMinRole } from '@/lib/admin/roles';
import { detalleConversacion, esUuid, marcarLeida } from '@/lib/bot/admin';
import { enlaceWhatsAppCliente } from '@/lib/bot/avisosTelegram';
import { tieneContacto } from '@/lib/bot/mensajeEstado';
import { lineasResumen } from '@/lib/bot/resumen';
import { supabaseServer } from '@/lib/supabaseServer';

export const dynamic = 'force-dynamic';

const NOMBRE_DISPOSITIVO: Record<string, string> = { mobile: 'Celular', desktop: 'Computador' };

export default async function ConversacionBotPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!esUuid(id)) notFound();

  const [detalle, rol, aal] = await Promise.all([
    detalleConversacion(supabaseServer, id),
    getAdminRole(),
    nivelAalActual(),
  ]);
  if (!detalle) notFound();

  // Solo si está sin leer: reescribir read_at en cada visita no aporta nada.
  if (detalle.conversacion.noLeida) {
    try {
      await marcarLeida(supabaseServer, id, detalle.conversacion.ultimoMensajeClienteAt);
    } catch {
      console.error('[bot] detalle: no se pudo marcar como leída');
    }
  }

  const { conversacion: c, mensajes, lead } = detalle;
  const puedeEditar = rol !== null && hasMinRole(rol, 'assistant');
  // Borrar no se deshace: solo owner (la ruta DELETE exige lo mismo).
  const puedeBorrar = rol !== null && hasMinRole(rol, 'owner');
  const resumen = lineasResumen(c);

  return (
    <div className="space-y-4 lg:space-y-5">
      {/* Se monta cuando `marcarLeida` ya corrió; el sello cambia si llega un mensaje nuevo del cliente. */}
      <SincronizarAvisos sello={`${c.id}:${c.ultimoMensajeClienteAt ?? ''}`} />
      <PageHeader
        back={{ href: '/admin/bot', label: 'la bandeja' }}
        title={c.visitorName ?? 'Cliente sin nombre'}
        description={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <EtiquetaEstado estado={c.botStatus} />
            <EtiquetaTemperatura temperatura={c.temperature} />
            <span>
              Empezó: <span className="admin-num">{fechaHora(c.createdAt)}</span> · Última actividad:{' '}
              <span className="admin-num">{fechaHora(c.ultimaActividad)}</span>
            </span>
          </span>
        }
        actions={<BandejaEnVivo conversacionId={c.id} enVivo={recibeEventosEnVivo(rol, aal)} />}
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start lg:gap-5">
        <div className="min-w-0">
          <Panel title="Transcripción">
            {mensajes.length === 0 ? (
              <EmptyState
                icon={<MessagesSquare size={20} aria-hidden="true" />}
                title="Sin mensajes"
                description="La conversación se abrió, pero aún no tiene mensajes guardados."
              />
            ) : (
              <ol className="space-y-5">
                {mensajes.map((m, i) => (
                  <li key={`${m.createdAt}-${i}`}>
                    <ChatBubble
                      role={m.role === 'user' ? 'client' : 'system'}
                      senderName={m.role === 'user' ? (c.visitorName ?? 'Cliente') : 'Bot'}
                      content={m.content}
                      timestamp={fechaHora(m.createdAt)}
                    />
                    <TarjetasMensaje tarjetas={m.tarjetas} />
                  </li>
                ))}
              </ol>
            )}
          </Panel>
        </div>

        <div className="min-w-0 space-y-4 lg:space-y-5">
          <Panel title="Acciones">
            <AccionesConversacion
              conversacionId={c.id}
              enlaceWhatsApp={enlaceWhatsAppCliente(c)}
              tieneLead={lead !== null}
              puedeBorrar={puedeBorrar}
            />
          </Panel>

          <Panel title="Cliente" padding="none">
            <DetailList
              items={[
                { label: 'Nombre', value: c.visitorName },
                {
                  label: 'Celular',
                  value: c.visitorPhone ? (
                    <a
                      href={`tel:${c.visitorPhone.replace(/[^\d+]/g, '')}`}
                      className="admin-num inline-flex min-h-11 items-center text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                    >
                      {c.visitorPhone}
                    </a>
                  ) : null,
                },
                {
                  label: 'Correo',
                  value: c.visitorEmail ? (
                    <a
                      href={`mailto:${c.visitorEmail}`}
                      className="inline-flex min-h-11 max-w-full items-center break-all text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                    >
                      {c.visitorEmail}
                    </a>
                  ) : null,
                },
                { label: 'Negocio', value: c.businessType },
                { label: 'Dispositivo', value: c.device ? (NOMBRE_DISPOSITIVO[c.device] ?? c.device) : null },
                { label: 'Página de entrada', value: c.startPage ? <span className="break-all">{c.startPage}</span> : null },
              ]}
            />
          </Panel>

          <Panel title="Cotización y resumen">
            <div className="space-y-3">
              {c.summary && <p className="text-sm leading-relaxed text-admin-ink">{c.summary}</p>}
              {resumen.length > 0 ? (
                <ul className="space-y-1.5 text-sm text-text-muted">
                  {resumen.map((linea) => (
                    <li key={linea}>{linea}</li>
                  ))}
                </ul>
              ) : (
                !c.summary && <p className="text-sm text-text-muted">Sin dato</p>
              )}
            </div>
          </Panel>

          <Panel title="Lead">
            {lead ? (
              <div className="space-y-3">
                <LeadActions leadId={lead.id} currentStatus={lead.status} canEdit={puedeEditar} />
                <Link
                  href={`/admin/leads/${lead.id}`}
                  className="inline-flex min-h-11 items-center text-sm font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                >
                  Ver el lead completo
                </Link>
              </div>
            ) : tieneContacto(c) ? (
              // El lead se busca por `conversation_id`. Antes del lead propio por conversación (#19) los datos se
              // guardaban en un lead existente del mismo contacto, sin enlace; también queda así si se borra el lead.
              <div className="space-y-3">
                <p className="text-sm leading-relaxed text-text-muted">
                  Esta conversación no tiene un lead enlazado. El cliente sí dejó sus datos: están en «Cliente».
                </p>
                <Link
                  href="/admin/leads"
                  className="inline-flex min-h-11 items-center text-sm font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                >
                  Buscar en Leads
                </Link>
              </div>
            ) : (
              <p className="text-sm text-text-muted">Sin lead: el cliente aún no dejó celular o correo.</p>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}
