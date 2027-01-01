export const LEAD_STATUSES = [
  'new',
  'contacted',
  'followed_up',
  'paid',
  'cold',
  'lost',
  'archived',
] as const;

export type LeadStatus = (typeof LEAD_STATUSES)[number];

export const LEAD_STATUS_OPTIONS: ReadonlyArray<{ value: LeadStatus; label: string }> = [
  { value: 'new', label: 'Nuevo' },
  { value: 'contacted', label: 'Contactado' },
  { value: 'followed_up', label: 'En seguimiento' },
  { value: 'paid', label: 'Pagado' },
  { value: 'cold', label: 'Frío' },
  { value: 'lost', label: 'Perdido' },
  { value: 'archived', label: 'Archivado' },
];

/** Estados con los que se da de alta un lead a mano; mismas etiquetas que el filtro y los badges. */
const LEAD_STATUSES_ALTA: ReadonlyArray<LeadStatus> = ['new', 'contacted', 'cold'];
export const LEAD_STATUS_ALTA_OPTIONS = LEAD_STATUS_OPTIONS.filter((o) =>
  LEAD_STATUSES_ALTA.includes(o.value)
);

export function isLeadStatus(value: unknown): value is LeadStatus {
  return typeof value === 'string' && (LEAD_STATUSES as readonly string[]).includes(value);
}

export type LeadType = 'client' | 'recruiter' | 'other';

export interface Lead {
  id: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  company: string | null;
  type: LeadType | string | null;
  service_requested: string | null;
  budget: string | null;
  timeline: string | null;
  status: LeadStatus | string | null;
  industry: string | null;
  notes: string | null;
  conversation_id: string | null;
  /** De dónde llegó el lead; opcional porque hay lecturas que piden columnas sueltas. */
  source?: string | null;
  created_at: string;
  updated_at?: string | null;
}

export const TICKET_STATUSES = [
  'open',
  'in_progress',
  'waiting_client',
  'closed',
] as const;

export type TicketStatus = (typeof TICKET_STATUSES)[number];

export function isTicketStatus(value: unknown): value is TicketStatus {
  return typeof value === 'string' && (TICKET_STATUSES as readonly string[]).includes(value);
}

export const TICKET_STATUS_OPTIONS: ReadonlyArray<{ value: TicketStatus; label: string }> = [
  { value: 'open', label: 'Abierto' },
  { value: 'in_progress', label: 'En proceso' },
  { value: 'waiting_client', label: 'Esperando cliente' },
  { value: 'closed', label: 'Cerrado' },
];

export const TICKET_PRIORITIES = ['low', 'medium', 'high', 'urgent'] as const;
export type TicketPriority = (typeof TICKET_PRIORITIES)[number];

export interface Ticket {
  id: string;
  title: string;
  status: TicketStatus | string;
  priority: TicketPriority | string;
  lead_id: string | null;
  assigned_to: string | null;
  created_at: string;
  updated_at: string;
  lead?: {
    id?: string;
    name?: string | null;
    email?: string | null;
    company?: string | null;
    service_requested?: string | null;
    source?: string | null;
  } | null;
}

export interface TicketMessage {
  id: string;
  ticket_id: string;
  sender: 'admin' | 'client';
  content: string;
  attachments?: string[] | null;
  created_at: string;
}

export const INVOICE_STATUSES = ['draft', 'sent', 'paid', 'cancelled'] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

export interface Invoice {
  id: string;
  lead_id: string | null;
  number: string;
  status: InvoiceStatus | string;
  total: number;
  subtotal?: number;
  currency: string;
  due_date: string | null;
  pdf_url: string | null;
  notes: string | null;
  created_at: string;
}

export interface PaginatedResult<T> {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export const DEFAULT_PAGE_SIZE = 20;
