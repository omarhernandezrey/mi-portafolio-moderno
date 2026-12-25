import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, Globe, Mail, MessagesSquare, Phone, Smartphone, Store, User } from 'lucide-react';
import { EmptyState, PageHeader } from '@/components/admin/ui';
import ChatBubble from '@/components/admin/ui/ChatBubble';
import InfoItem from '@/components/admin/ui/InfoItem';
import LeadActions from '@/components/admin/LeadActions';
import AccionesConversacion from '@/components/admin/bot/AccionesConversacion';
import BandejaEnVivo from '@/components/admin/bot/BandejaEnVivo';
import { EtiquetaEstado, EtiquetaTemperatura, fechaHora } from '@/components/admin/bot/etiquetas';
import { getAdminRole, nivelAalActual } from '@/lib/admin/auth';
import { recibeEventosEnVivo } from '@/lib/admin/mfa';
import { hasMinRole } from '@/lib/admin/roles';
import { detalleConversacion, esUuid, marcarLeida } from '@/lib/bot/admin';
import { enlaceWhatsAppCliente } from '@/lib/bot/avisosTelegram';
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
  const resumen = lineasResumen(c);

  return (
    <div className="space-y-5 lg:space-y-6">
      <Link
        href="/admin/bot"
        className="inline-flex min-h-11 items-center gap-2 text-sm font-bold text-text-muted transition-colors hover:text-admin-ink"
      >
        <ArrowLeft size={16} aria-hidden="true" />
        Volver a la bandeja
      </Link>

      <PageHeader
        title={c.visitorName ?? 'Cliente sin nombre'}
        description={`Empezó: ${fechaHora(c.createdAt)} · Última actividad: ${fechaHora(c.ultimaActividad)}`}
        actions={<BandejaEnVivo conversacionId={c.id} enVivo={recibeEventosEnVivo(rol, aal)} />}
      />

      <div className="flex flex-wrap gap-2">
        <EtiquetaEstado estado={c.botStatus} />
        <EtiquetaTemperatura temperatura={c.temperature} />
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
        <section
          aria-labelledby="titulo-transcripcion"
          className="space-y-4 rounded-card border border-admin-line bg-card-bg p-4 sm:p-6"
        >
          <h2 id="titulo-transcripcion" className="text-base font-bold text-admin-ink">
            Transcripción
          </h2>
          {mensajes.length === 0 ? (
            <EmptyState
              icon={<MessagesSquare size={24} />}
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
                </li>
              ))}
            </ol>
          )}
        </section>

        <aside className="space-y-5">
          <section aria-labelledby="titulo-acciones" className="space-y-3 rounded-card border border-admin-line bg-card-bg p-4 sm:p-6">
            <h2 id="titulo-acciones" className="text-base font-bold text-admin-ink">
              Acciones
            </h2>
            <AccionesConversacion
              conversacionId={c.id}
              enlaceWhatsApp={enlaceWhatsAppCliente(c)}
              tieneLead={lead !== null}
              puedeBorrar={puedeEditar}
            />
          </section>

          <section aria-labelledby="titulo-cliente" className="rounded-card border border-admin-line bg-card-bg p-2 sm:p-3">
            <h2 id="titulo-cliente" className="px-2 pt-2 text-base font-bold text-admin-ink">
              Cliente
            </h2>
            <InfoItem icon={<User size={18} />} label="Nombre" value={c.visitorName ?? 'Sin dato'} />
            <InfoItem
              icon={<Phone size={18} />}
              label="Celular"
              value={c.visitorPhone ?? 'Sin dato'}
              isLink={Boolean(c.visitorPhone)}
              href={c.visitorPhone ? `tel:${c.visitorPhone.replace(/[^\d+]/g, '')}` : undefined}
            />
            <InfoItem
              icon={<Mail size={18} />}
              label="Correo"
              value={c.visitorEmail ?? 'Sin dato'}
              isLink={Boolean(c.visitorEmail)}
              href={c.visitorEmail ? `mailto:${c.visitorEmail}` : undefined}
            />
            <InfoItem icon={<Store size={18} />} label="Negocio" value={c.businessType ?? 'Sin dato'} />
            <InfoItem
              icon={<Smartphone size={18} />}
              label="Dispositivo"
              value={c.device ? (NOMBRE_DISPOSITIVO[c.device] ?? c.device) : 'Sin dato'}
            />
            <InfoItem icon={<Globe size={18} />} label="Página de entrada" value={c.startPage ?? 'Sin dato'} />
          </section>

          <section aria-labelledby="titulo-resumen" className="space-y-3 rounded-card border border-admin-line bg-card-bg p-4 sm:p-6">
            <h2 id="titulo-resumen" className="text-base font-bold text-admin-ink">
              Cotización y resumen
            </h2>
            {c.summary && <p className="text-sm leading-relaxed text-admin-ink">{c.summary}</p>}
            <ul className="space-y-1.5 text-sm text-text-muted">
              {resumen.map((linea) => (
                <li key={linea}>{linea}</li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="titulo-lead" className="space-y-3 rounded-card border border-admin-line bg-card-bg p-4 sm:p-6">
            <h2 id="titulo-lead" className="text-base font-bold text-admin-ink">
              Lead
            </h2>
            {lead ? (
              <>
                <LeadActions leadId={lead.id} currentStatus={lead.status} canEdit={puedeEditar} />
                <Link
                  href={`/admin/leads/${lead.id}`}
                  className="inline-flex min-h-11 items-center text-sm font-bold text-primary hover:underline"
                >
                  Ver el lead completo
                </Link>
              </>
            ) : (
              <p className="text-sm text-text-muted">Sin lead: el cliente aún no dejó celular o correo.</p>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
