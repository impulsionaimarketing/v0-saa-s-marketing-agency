import type { CalendarEventStatus, CalendarEventType } from '@/lib/data/calendar'

export const EVENT_TYPES: Record<CalendarEventType, { label: string; color: string }> = {
  publicacao: { label: 'Publicação', color: '#CC3334' },
  story: { label: 'Story', color: '#E8833A' },
  reuniao: { label: 'Reunião', color: '#3B82F6' },
  prazo: { label: 'Prazo / entrega', color: '#EAB308' },
  demanda: { label: 'Demanda', color: '#8B5CF6' },
  compromisso: { label: 'Compromisso', color: '#14B8A6' },
  data_comemorativa: { label: 'Data comemorativa', color: '#EC4899' },
  pagamento: { label: 'Pagamento / contrato', color: '#22C55E' },
}

export const EVENT_STATUS: Record<CalendarEventStatus, string> = {
  pendente: 'Pendente',
  roteiro: 'Roteiro',
  arte: 'Arte / produção',
  aprovacao: 'Aprovação',
  agendado: 'Agendado',
  concluido: 'Concluído / postado',
}

export const SOURCE_LABEL: Record<string, string> = {
  manual: 'Avulso',
  demanda: 'Demandas',
  producao: 'Produção',
  publicacao: 'Publicações',
  cobranca: 'Cobranças',
}
