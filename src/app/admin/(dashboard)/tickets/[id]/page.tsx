"use client";

import React, { useState, useEffect, use } from 'react';
import { ArrowUpRight, CheckCircle2, Loader2, MessageSquare, Send } from 'lucide-react';
import { useAdminToast } from '@/hooks/useAdminToast';
import { adminFetch } from '@/lib/admin/client-fetch';
import {
  AdminButton,
  AdminButtonLink,
  DetailList,
  EmptyState,
  ErrorState,
  PageHeader,
  Panel,
  PriorityBadge,
  SkeletonRegion,
  Skeleton,
  StatusBadge,
  Textarea,
  adminButtonClasses,
} from '@/components/admin/ui';
import ChatBubble from '@/components/admin/ui/ChatBubble';
import type { Ticket, TicketMessage } from '@/lib/admin/types';

type TicketDetail = Ticket;

interface Props {
  params: Promise<{ id: string }>;
}

export default function TicketDetailPage({ params }: Props) {
  const { id } = use(params);
  const toast = useAdminToast();
  const [ticket, setTicket] = useState<TicketDetail | null>(null);
  const [messages, setMessages] = useState<TicketMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [newMessage, setNewMessage] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [canWrite, setCanWrite] = useState(false);

  useEffect(() => {
    async function fetchData() {
      try {
        const [ticketData, msgsData, me] = await Promise.all([
          adminFetch<TicketDetail>(`/api/tickets/${id}`),
          adminFetch<TicketMessage[]>(`/api/tickets/${id}/messages`),
          adminFetch<{ role: string }>('/api/admin/me'),
        ]);
        setTicket(ticketData);
        setMessages(msgsData);
        setCanWrite(me.role === 'assistant' || me.role === 'owner');
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Error desconocido');
        toast.error('Error al cargar el ticket');
      } finally {
        setLoading(false);
      }
    }
    fetchData();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- toast is stable enough; avoid refetch loops
  }, [id]);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMessage.trim() || sending) return;

    setSending(true);
    try {
      const msg = await adminFetch<TicketMessage>(`/api/tickets/${id}/messages`, {
        method: 'POST',
        body: JSON.stringify({
          sender: 'admin',
          content: newMessage,
        }),
      });
      setMessages([...messages, msg]);
      setNewMessage('');
      if (ticket) setTicket({ ...ticket, status: 'waiting_client' });
      toast.success('Mensaje enviado correctamente');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Error al enviar mensaje');
    } finally {
      setSending(false);
    }
  };

  const handleUpdateStatus = async (status: string) => {
    try {
      await adminFetch(`/api/tickets/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      if (ticket) setTicket({ ...ticket, status });
      const statusText = status === 'closed' ? 'cerrado' : 'reabierto';
      toast.success(`Ticket ${statusText} correctamente`);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Error al actualizar estado');
    }
  };

  if (loading) {
    return (
      <SkeletonRegion
        loading
        label="el ticket"
        className="space-y-4 lg:space-y-5"
        skeleton={
          <>
            <PageHeader back={{ href: '/admin/tickets', label: 'Tickets' }} title="Ticket" />
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-5">
              <Skeleton className="h-96 w-full rounded-card" />
              <Skeleton className="h-48 w-full rounded-card" />
            </div>
          </>
        }
      >
        {null}
      </SkeletonRegion>
    );
  }

  if (error || !ticket) {
    return (
      <div className="space-y-4 lg:space-y-5">
        <PageHeader back={{ href: '/admin/tickets', label: 'Tickets' }} title="No se pudo abrir el ticket" />
        <ErrorState title="No se pudo abrir el ticket" description={error || 'Ticket no encontrado'} />
      </div>
    );
  }

  const createdLabel = new Date(ticket.created_at).toLocaleDateString('es-CO', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'America/Bogota',
  });
  const updatedLabel = new Date(ticket.updated_at).toLocaleString('es-CO', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Bogota',
  });

  return (
    <div className="space-y-4 lg:space-y-5">
      <PageHeader
        back={{ href: '/admin/tickets', label: 'Tickets' }}
        title={ticket.title}
        description={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <StatusBadge status={ticket.status} size="sm" />
            <PriorityBadge priority={ticket.priority} />
            <span className="admin-num">#{ticket.id.slice(0, 8)}</span>
            <span>
              Actualizado <span className="admin-num">{updatedLabel}</span>
            </span>
          </span>
        }
        actions={
          canWrite ? (
            <AdminButton
              type="button"
              onClick={() => handleUpdateStatus(ticket.status === 'closed' ? 'open' : 'closed')}
              icon={
                ticket.status === 'closed' ? (
                  <ArrowUpRight size={18} className="shrink-0" />
                ) : (
                  <CheckCircle2 size={18} className="shrink-0" />
                )
              }
            >
              {ticket.status === 'closed' ? 'Reabrir ticket' : 'Cerrar ticket'}
            </AdminButton>
          ) : undefined
        }
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start lg:gap-5">
        <div className="min-w-0">
          <Panel
            title="Conversación"
            description={`${messages.length} ${messages.length === 1 ? 'mensaje' : 'mensajes'} en el hilo de soporte.`}
            padding="none"
          >
            <div
              className="max-h-[60vh] min-h-48 space-y-4 overflow-y-auto p-4 md:p-5"
              role="log"
              aria-live="polite"
              aria-label="Mensajes del ticket"
            >
              {messages.length === 0 ? (
                <EmptyState
                  icon={<MessageSquare size={20} aria-hidden="true" />}
                  title="Sin mensajes todavía"
                  description="La conversación con el cliente aparecerá aquí."
                />
              ) : (
                messages.map((msg) => {
                  const isAdmin = msg.sender === 'admin';
                  return (
                    <div key={msg.id} className="[&>div>div:last-child]:whitespace-pre-wrap [&>div>div:last-child]:break-words">
                      <ChatBubble
                        role={isAdmin ? 'admin' : 'client'}
                        senderName={isAdmin ? 'Omar Hernández' : ticket.lead?.name || 'Cliente'}
                        content={msg.content}
                        timestamp={new Date(msg.created_at).toLocaleTimeString('es-CO', {
                          hour: '2-digit',
                          minute: '2-digit',
                          timeZone: 'America/Bogota',
                        })}
                      />
                    </div>
                  );
                })
              )}
            </div>

            {ticket.status !== 'closed' && canWrite ? (
              <div className="border-t border-admin-line p-3 md:p-4">
                <form onSubmit={handleSendMessage} className="flex items-end gap-2">
                  <Textarea
                    value={newMessage}
                    onChange={(e) => setNewMessage(e.target.value)}
                    placeholder="Escribe una respuesta..."
                    aria-label="Escribe una respuesta"
                    rows={2}
                    containerClassName="min-w-0 flex-1"
                    className="max-h-40 resize-none"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleSendMessage(e);
                      }
                    }}
                  />
                  <button
                    type="submit"
                    disabled={sending || !newMessage.trim()}
                    aria-label="Enviar respuesta"
                    className={adminButtonClasses({ variant: 'primary', className: 'h-11 w-11 shrink-0 px-0' })}
                  >
                    {sending ? (
                      <Loader2 className="animate-spin" size={20} aria-hidden="true" />
                    ) : (
                      <Send size={20} aria-hidden="true" />
                    )}
                  </button>
                </form>
              </div>
            ) : (
              <p className="border-t border-admin-line px-4 py-3 text-center text-xs text-text-muted md:px-5">
                {ticket.status === 'closed'
                  ? 'Este ticket está cerrado. Reábrelo para responder.'
                  : 'No tienes permisos para responder en este ticket.'}
              </p>
            )}
          </Panel>
        </div>

        <div className="min-w-0 space-y-4 lg:space-y-5">
          <Panel title="Detalles del ticket" padding="none">
            <DetailList
              items={[
                { label: 'Estado', value: <StatusBadge status={ticket.status} size="sm" /> },
                { label: 'Prioridad', value: <PriorityBadge priority={ticket.priority} /> },
                { label: 'Creado', value: <span className="admin-num">{createdLabel}</span> },
                { label: 'Actualizado', value: <span className="admin-num">{updatedLabel}</span> },
              ]}
            />
          </Panel>

          {ticket.lead && (
            <Panel title="Cliente" padding="none">
              <DetailList
                items={[
                  { label: 'Nombre', value: ticket.lead.name || 'Sin nombre' },
                  { label: 'Correo', value: ticket.lead.email ? <span className="break-all">{ticket.lead.email}</span> : null },
                  { label: 'Empresa', value: ticket.lead.company },
                  { label: 'Servicio contratado', value: ticket.lead.service_requested },
                ]}
              />
              {ticket.lead.id && (
                <div className="border-t border-admin-line p-3 md:p-4">
                  <AdminButtonLink
                    href={`/admin/leads/${ticket.lead.id}`}
                    className="w-full"
                    icon={<ArrowUpRight size={18} className="shrink-0" />}
                  >
                    Ver perfil completo
                  </AdminButtonLink>
                </div>
              )}
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}
