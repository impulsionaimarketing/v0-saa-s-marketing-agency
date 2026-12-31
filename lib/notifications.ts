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
  /** Rotina que se repete: sem conseguir gravar o aviso (e a trava de repetição), não manda push */
  once?: boolean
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
    // 23505 = aviso de prazo já registrado: não repete nem o push
    if (error) {
      if (error.code === '23505') return
      console.error('[notifications] Erro ao gravar:', error.message)
      if (input.once) return
    }
  } catch (e) {
    console.error('[notifications] Erro ao gravar:', e)
    if (input.once) return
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

// Cliente respondeu pelo link de aprovação: um aviso resumido por responsável.
// Respostas seguidas no mesmo link somam no aviso ainda não lido, em vez de criar vários.
export async function notifyClientDecisions(
  tag: string,
  decisions: { productionId: string; approved: boolean }[],
  author?: string,
): Promise<void> {
  if (decisions.length === 0) return
  try {
    const supabase = await createClient()
    const { data: rows } = await supabase
      .from('productions')
      .select('id, responsible_id, client_id')
      .in('id', decisions.map((d) => d.productionId))

    const byUser = new Map<string, { approved: number; changes: number; clientId: string | null }>()
    for (const row of rows || []) {
      if (!row.responsible_id) continue
      const total = byUser.get(row.responsible_id) || { approved: 0, changes: 0, clientId: row.client_id }
      if (decisions.find((d) => d.productionId === row.id)?.approved) total.approved++
      else total.changes++
      byUser.set(row.responsible_id, total)
    }

    for (const [userId, total] of byUser) {
      const { data: client } = total.clientId
        ? await supabase.from('clients').select('name').eq('id', total.clientId).maybeSingle()
        : { data: null }

      const { data: unread } = await supabase
        .from('user_notifications')
        .select('id, body')
        .eq('user_id', userId)
        .eq('tag', tag)
        .is('read_at', null)

      for (const previous of unread || []) {
        total.approved += Number(/(\d+) aprovad/.exec(previous.body || '')?.[1] || 0)
        total.changes += Number(/(\d+) com ajuste/.exec(previous.body || '')?.[1] || 0)
        await supabase.from('user_notifications').delete().eq('id', previous.id)
      }

      const summary = [
        total.approved ? `${total.approved} aprovado${total.approved > 1 ? 's' : ''}` : '',
        total.changes ? `${total.changes} com ajuste` : '',
      ]
        .filter(Boolean)
        .join(', ')

      await notifyUser(userId, {
        type: total.changes ? 'client_changes' : 'client_approved',
        title: total.changes ? 'Cliente pediu ajustes ✏️' : 'Cliente aprovou ✅',
        body: [summary, client?.name, author && author !== 'Cliente' ? `por ${author}` : ''].filter(Boolean).join(' · '),
        url: '/producao',
        tag,
      })
    }
  } catch (error) {
    console.error('[notifications] Erro ao avisar decisão do cliente:', error)
  }
}
