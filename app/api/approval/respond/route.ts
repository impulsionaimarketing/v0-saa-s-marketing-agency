import { type NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { statusAfterClientDecision } from '@/lib/constants'
import { ensureStageTask } from '@/lib/data/production-flow'
import { notifyClientDecisions } from '@/lib/notifications'
import { PENDING_STATUSES, isLinkExpired, linkProductionIds } from '@/lib/approval/rules'

// Único caminho de resposta do cliente (rota pública): usado pelo link de aprovação
// (token) e pelo portal do cliente (clientId). Só grava em conteúdo que pertence
// ao link e que ainda está aguardando aprovação.

const MAX_ITEMS = 100
const MAX_ELEMENTS = 30
const MAX_COMMENT = 2000

const ELEMENT_LABELS: Record<string, string> = { capa: 'Capa', midia: 'Mídia', legenda: 'Legenda' }

type Element = { element: string | null; label: string | null; decision: 'aprovado' | 'reprovado'; comment: string }
type Item = { productionId: string; elements: Element[] }

function text(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}

function parseItems(raw: unknown): Item[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_ITEMS) return null
  const items: Item[] = []
  const seen = new Set<string>()

  for (const entry of raw) {
    const productionId = text(entry?.productionId, 64)
    if (!productionId || seen.has(productionId)) return null
    if (!Array.isArray(entry.elements) || entry.elements.length === 0 || entry.elements.length > MAX_ELEMENTS) return null

    const elements: Element[] = []
    for (const el of entry.elements) {
      if (el?.decision !== 'aprovado' && el?.decision !== 'reprovado') return null
      const comment = text(el.comment, MAX_COMMENT)
      if (el.decision === 'reprovado' && !comment) return null
      elements.push({
        element: text(el.element, 30) || null,
        label: text(el.label, 40) || null,
        decision: el.decision,
        comment,
      })
    }
    seen.add(productionId)
    items.push({ productionId, elements })
  }
  return items
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null)
    const items = parseItems(body?.items)
    const token = text(body?.token, 100)
    const clientId = text(body?.clientId, 64)

    if (!items || (!token && !clientId)) {
      return NextResponse.json({ error: 'Dados inválidos' }, { status: 400 })
    }

    const supabase = await createClient()
    const author = text(body.clientName, 80) || 'Cliente'

    // Quais conteúdos este link pode responder
    let allowed: Set<string> | null = null
    if (token) {
      const { data: link } = await supabase.from('approval_links').select('*').eq('token', token).maybeSingle()
      if (!link) return NextResponse.json({ error: 'Link inválido.' }, { status: 404 })
      if (isLinkExpired(link)) {
        return NextResponse.json({ error: 'Este link expirou. Peça um novo à agência.' }, { status: 410 })
      }
      allowed = new Set(linkProductionIds(link))
      if (items.some((item) => !allowed!.has(item.productionId))) {
        return NextResponse.json({ error: 'Conteúdo não pertence a este link.' }, { status: 403 })
      }
    }

    const results: { productionId: string; status: string | null; saved: boolean }[] = []
    const decided: { productionId: string; approved: boolean }[] = []

    for (const { productionId, elements } of items) {
      let query = supabase.from('productions').select('id, status').eq('id', productionId)
      if (!token) query = query.eq('client_id', clientId)
      const { data: current } = await query.maybeSingle()

      if (!current || !PENDING_STATUSES.includes(current.status)) {
        results.push({ productionId, status: current?.status ?? null, saved: false })
        continue
      }

      const approved = elements.every((el) => el.decision === 'aprovado')
      const newStatus = statusAfterClientDecision(current.status, approved)

      // Só muda se o status ainda for o mesmo: evita resposta em dobro
      const { data: claimed, error: updateError } = await supabase
        .from('productions')
        .update({ status: newStatus, updated_at: new Date().toISOString() })
        .eq('id', productionId)
        .eq('status', current.status)
        .select('id')

      if (updateError || !claimed || claimed.length === 0) {
        if (updateError) console.error('[approval/respond] erro ao atualizar status:', updateError)
        results.push({ productionId, status: current.status, saved: false })
        continue
      }

      const { error: approvalError } = await supabase.from('production_approvals').insert(
        elements.map((el) => ({
          production_id: productionId,
          element: el.element,
          action: el.decision,
          comment: el.comment || null,
          approved_by: author,
        })),
      )
      if (approvalError) console.error('[approval/respond] erro ao salvar aprovação:', approvalError)

      const comments = elements
        .filter((el) => el.decision === 'reprovado')
        .map((el) => {
          const label = el.label || (el.element ? ELEMENT_LABELS[el.element] || el.element : '')
          return {
            production_id: productionId,
            author_name: author,
            comment: label ? `[${label}] ${el.comment}` : el.comment,
            is_client: true,
          }
        })

      if (comments.length > 0) {
        const { error: commentError } = await supabase.from('production_comments').insert(comments)
        if (commentError) {
          console.error('[approval/respond] erro ao salvar comentário:', commentError)
          // Sem o texto do ajuste a equipe não sabe o que mudar: desfaz para o cliente tentar de novo
          if (approvalError) {
            await supabase.from('productions').update({ status: current.status }).eq('id', productionId)
            results.push({ productionId, status: current.status, saved: false })
            continue
          }
        }
      }

      await ensureStageTask(productionId, newStatus)
      results.push({ productionId, status: newStatus, saved: true })
      decided.push({ productionId, approved })
    }

    await notifyClientDecisions(token ? `aprovacao-${token}` : `aprovacao-${clientId}`, decided, author)

    return NextResponse.json({ results })
  } catch (error) {
    console.error('[approval/respond]', error)
    return NextResponse.json({ error: 'Erro interno' }, { status: 500 })
  }
}
