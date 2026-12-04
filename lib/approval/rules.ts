// Regras do link de aprovação, compartilhadas entre as páginas públicas e as rotas.

export const PENDING_STATUSES = ['Aprovação da Ideia', 'Aprovação do Cliente']
export const APPROVED_STATUSES = ['Aprovado', 'Captação', 'Programado', 'Publicado']
export const ADJUSTING_STATUS = 'Solicitou Ajuste'

export const LINK_VALID_DAYS = 30

type ApprovalLinkRow = {
  production_id?: string | null
  production_ids?: string[] | null
  created_at?: string | null
  expires_at?: string | null
}

export function isLinkExpired(link: ApprovalLinkRow): boolean {
  if (link.expires_at) return new Date(link.expires_at).getTime() < Date.now()
  if (!link.created_at) return false
  return Date.now() - new Date(link.created_at).getTime() > LINK_VALID_DAYS * 24 * 60 * 60 * 1000
}

export function linkProductionIds(link: ApprovalLinkRow): string[] {
  const ids = [link.production_id, ...(Array.isArray(link.production_ids) ? link.production_ids : [])]
  return Array.from(new Set(ids.filter((id): id is string => Boolean(id))))
}
