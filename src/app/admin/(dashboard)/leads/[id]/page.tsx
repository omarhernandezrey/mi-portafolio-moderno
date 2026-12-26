import React from 'react';
import { FileText, MessageSquare } from 'lucide-react';
import { notFound } from 'next/navigation';
import IndustrySelector from '@/components/admin/IndustrySelector';
import LeadActions from '@/components/admin/LeadActions';
import OnboardingLinkButton from '@/components/admin/OnboardingLinkButton';
import {
  AdminButtonLink,
  DetailList,
  EmptyState,
  PageHeader,
  Panel,
  StatusBadge,
} from '@/components/admin/ui';
import ChatBubble from '@/components/admin/ui/ChatBubble';
import { supabaseServer } from '@/lib/supabaseServer';
import { getAdminRole } from '@/lib/admin/auth';
import { hasMinRole, type AdminRole } from '@/lib/admin/roles';
import { leadVisibleParaRol } from '@/lib/admin/leadsVisibles';

export const dynamic = 'force-dynamic';

async function getLeadDetail(id: string, role: AdminRole) {
  const { data: lead, error: leadErr } = await supabaseServer
    .from('leads')
    .select('*')
    .eq('id', id)
    .single();

  if (leadErr || !lead) return null;
  // Antes de pedir `messages`: lo que no se puede ver no se lee.
  if (!leadVisibleParaRol(lead, role)) return null;

  let messages: ChatMessage[] = [];
  if (lead.conversation_id) {
    const { data: msgs } = await supabaseServer
      .from('messages')
      .select('*')
      .eq('conversation_id', lead.conversation_id)
      .order('created_at', { ascending: true });
    messages = (msgs as ChatMessage[]) || [];
  }

  return { lead, messages };
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  created_at: string;
}

const enlaceClases =
  'inline-flex min-h-11 max-w-full items-center break-all text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40';

function fechaHora(value: string) {
  return new Date(value).toLocaleString('es-CO', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Bogota',
  });
}

export default async function LeadDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // El rol va antes de consultar y falla cerrado: sin rol se trata como viewer.
  const role = (await getAdminRole()) ?? 'viewer';
  const data = await getLeadDetail(id, role);

  if (!data) notFound();

  const { lead, messages } = data;
  const canWrite = hasMinRole(role, 'assistant');

  return (
    <div className="space-y-4 lg:space-y-5">
      <PageHeader
        back={{ href: '/admin/leads', label: 'Leads' }}
        title={lead.name || 'Lead sin identificar'}
        description={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <StatusBadge status={lead.status} size="sm" />
            <span>
              Recibido el <span className="admin-num">{fechaHora(lead.created_at)}</span>
            </span>
          </span>
        }
        actions={
          <AdminButtonLink
            href={`/proposal/${lead.id}`}
            variant="primary"
            icon={<FileText size={18} aria-hidden="true" className="shrink-0" />}
          >
            Generar propuesta
          </AdminButtonLink>
        }
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start lg:gap-5">
        <div className="min-w-0 space-y-4 lg:space-y-5">
          <Panel title="Transcripción" description="Conversación con el bot que originó este lead.">
            {messages.length > 0 ? (
              <ol className="max-h-[70vh] space-y-5 overflow-y-auto">
                {messages.map((msg) => (
                  <li key={msg.id}>
                    <ChatBubble
                      role={msg.role}
                      senderName={msg.role === 'user' ? (lead.name || 'Visitante') : 'Bot'}
                      content={msg.content}
                      timestamp={new Date(msg.created_at).toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Bogota' })}
                    />
                  </li>
                ))}
              </ol>
            ) : (
              <EmptyState
                icon={<MessageSquare size={20} aria-hidden="true" />}
                title="Sin mensajes"
                description="Este lead no tiene una conversación vinculada."
              />
            )}
          </Panel>

          {lead.notes && (
            <Panel title="Notas">
              <p className="max-w-prose whitespace-pre-line break-words text-sm leading-relaxed text-admin-ink">
                {lead.notes}
              </p>
            </Panel>
          )}
        </div>

        <div className="min-w-0 space-y-4 lg:space-y-5">
          <Panel title="Ficha" padding="none">
            <DetailList
              items={[
                {
                  label: 'Correo',
                  value: lead.email ? (
                    <a href={`mailto:${lead.email}`} className={enlaceClases}>
                      {lead.email}
                    </a>
                  ) : null,
                },
                {
                  label: 'Teléfono',
                  value: lead.phone ? (
                    <a href={`tel:${String(lead.phone).replace(/[^\d+]/g, '')}`} className={`${enlaceClases} admin-num`}>
                      {lead.phone}
                    </a>
                  ) : null,
                },
                { label: 'Organización', value: lead.company },
                { label: 'Servicio', value: lead.service_requested },
                { label: 'Presupuesto', value: lead.budget ? <span className="admin-num">{lead.budget}</span> : null },
                { label: 'Plazo', value: lead.timeline },
                { label: 'ID', value: <span className="admin-num break-all text-xs">{lead.id}</span> },
              ]}
            />
          </Panel>

          <Panel title="Industria">
            <IndustrySelector leadId={lead.id} currentIndustry={(lead as { industry?: string }).industry} canEdit={canWrite} />
          </Panel>

          <Panel title="Estado del lead">
            <LeadActions leadId={lead.id} currentStatus={lead.status} canEdit={canWrite} />
          </Panel>

          {canWrite && (
            <Panel title="Onboarding del cliente">
              <OnboardingLinkButton leadId={lead.id} />
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}
