import { createClient } from '@/lib/supabase/server'
import { sendPushToUser } from '@/lib/push'

// Módulo só de servidor (sem "use server"): grava o aviso na central do sino e dispara o push.

export type NotificationType =
  | 'task_assigned'
  | 'task_due'
  | 'task_overdue'
  | 'client_approved'
  | 'client_changes'
  | 'info'

export interface NotifyInput {
  type: NotificationType
  title: string
  body?: string
  url?: string
  tag?: string
}

// Avisa um usuário: guarda no sino e manda push. Nunca lança erro (aviso não pode quebrar a ação principal).
export async function notifyUser(userId: string | null | undefined, input: NotifyInput): Promise<void> {
  if (!userId) return
  try {
    const supabase = await createClient()
    const { error } = await supabase.from('user_notifications').insert({
      user_id: userId,
      type: input.type,
      title: input.title,
      body: input.body || null,
      url: input.url || null,
      tag: input.tag || null,
    })
    // 23505 = aviso de prazo já registrado hoje: não repete nem o push
    if (error) {
      if (error.code === '23505') return
      console.error('[notifications] Erro ao gravar:', error.message)
    }
  } catch (e) {
    console.error('[notifications] Erro ao gravar:', e)
  }
  await sendPushToUser(userId, {
    title: input.title,
    body: input.body || '',
    url: input.url || '/demandas',
    tag: input.tag,
    type: input.type,
  })
}

export function formatDeadline(deadline?: string | null): string {
  if (!deadline) return ''
  const [y, m, d] = String(deadline).slice(0, 10).split('-')
  return y && m && d ? `${d}/${m}` : ''
}

// Aviso de tarefa atribuída a um colaborador
export async function notifyDemandAssigned(demand: {
  id: string
  name: string
  client_id?: string | null
  responsible_id?: string | null
  deadline?: string | null
}): Promise<void> {
  if (!demand.responsible_id) return
  try {
    let clientName = ''
    if (demand.client_id) {
      const supabase = await createClient()
      const { data } = await supabase.from('clients').select('name').eq('id', demand.client_id).maybeSingle()
      clientName = data?.name || ''
    }
    // Título = a própria tarefa; embaixo, cliente e prazo
    const parts = [clientName]
    const prazo = formatDeadline(demand.deadline)
    if (prazo) parts.push(`📅 até ${prazo}`)
    await notifyUser(demand.responsible_id, {
      type: 'task_assigned',
      title: `📌 ${demand.name}`,
      body: parts.filter(Boolean).join(' · ') || 'Tarefa atribuída a você',
      url: '/demandas',
      tag: `demanda-${demand.id}`,
    })
  } catch (error) {
    console.error('[notifications] Erro ao avisar tarefa:', error)
  }
}

// Cliente respondeu a um conteúdo no portal de aprovação: avisa o responsável
export async function notifyClientDecision(productionId: string, allApproved: boolean): Promise<void> {
  try {
    const supabase = await createClient()
    const { data: p } = await supabase
      .from('productions')
      .select('id, title, notes, type, responsible_id, client_id')
      .eq('id', productionId)
      .maybeSingle()
    if (!p?.responsible_id) return
    let clientName = ''
    if (p.client_id) {
      const { data } = await supabase.from('clients').select('name').eq('id', p.client_id).maybeSingle()
      clientName = data?.name || ''
    }
    const content = p.title || p.notes || p.type || 'Conteúdo'
    await notifyUser(p.responsible_id, {
      type: allApproved ? 'client_approved' : 'client_changes',
      title: allApproved ? 'Cliente aprovou ✅' : 'Cliente pediu ajustes ✏️',
      body: [content, clientName].filter(Boolean).join(' · '),
      url: '/producao',
    })
  } catch (error) {
    console.error('[notifications] Erro ao avisar decisão do cliente:', error)
  }
}
