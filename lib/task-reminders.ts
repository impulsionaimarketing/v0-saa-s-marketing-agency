import { createClient } from '@/lib/supabase/server'
import { deadlineTime } from '@/lib/day'
import { formatDeadline, notifyUser } from '@/lib/notifications'

// Avisos de prazo das demandas: resumo do dia às 7h e aviso na hora marcada.
// Módulo só de servidor. Quem chama é a rodada de 2 em 2 minutos do n8n
// (/api/publications/tick); a etiqueta (tag) única no banco impede repetição.

// Depois das 7h30 o resumo só sai pela rodada diária da Vercel, que é a reserva
const SUMMARY_FROM = '07:00'
const SUMMARY_UNTIL = '07:30'
/** Se a rotina ficar parada, um aviso com mais atraso que isso já não ajuda */
const ALERT_WINDOW_MS = 15 * 60 * 1000
const DAY_MS = 24 * 3600 * 1000
const MAX_LINES = 5
const MAX_NAME = 60

interface OpenTask {
  id: string
  name: string
  client_id: string | null
  responsible_id: string
  /** Horário da Bahia, sem fuso: "2026-12-30T14:00:00" */
  deadline: string
}

/** Relógio da Bahia no mesmo formato do prazo: "2026-12-30T07:00" */
function bahiaTime(date: Date): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Bahia', dateStyle: 'short', timeStyle: 'short' })
    .format(date)
    .replace(' ', 'T')
}

const shortName = (name: string) => {
  const clean = name.trim()
  return clean.length > MAX_NAME ? `${clean.slice(0, MAX_NAME - 1).trimEnd()}…` : clean
}

const count = (total: number, one: string, many: string) => `${total} ${total === 1 ? one : many}`

function buildSummary(tasks: OpenTask[], today: string) {
  const isToday = (task: OpenTask) => task.deadline.slice(0, 10) === today
  // Com horário primeiro, na ordem do dia; sem horário no fim
  const forToday = tasks
    .filter(isToday)
    .sort((a, b) => (deadlineTime(a.deadline) || '99').localeCompare(deadlineTime(b.deadline) || '99'))
  const late = tasks.filter((task) => !isToday(task)).sort((a, b) => b.deadline.localeCompare(a.deadline))

  const listed = forToday.length > 0 ? forToday : late
  const lines = listed.slice(0, MAX_LINES).map((task) => {
    const when = forToday.length > 0 ? deadlineTime(task.deadline) : formatDeadline(task.deadline)
    return [when, shortName(task.name)].filter(Boolean).join(' ')
  })
  if (listed.length > MAX_LINES) lines.push(`e mais ${listed.length - MAX_LINES}`)

  const lateText = late.length > 0 ? count(late.length, 'atrasada', 'atrasadas') : ''
  const title =
    forToday.length > 0
      ? `☀️ ${[count(forToday.length, 'tarefa hoje', 'tarefas hoje'), lateText].filter(Boolean).join(', ')}`
      : `⚠️ ${count(late.length, 'tarefa atrasada', 'tarefas atrasadas')}`

  return { type: forToday.length > 0 ? ('task_due' as const) : ('task_overdue' as const), title, body: lines.join('\n') }
}

/** Um aviso por pessoa com as tarefas de hoje e as atrasadas. Sai no máximo uma vez por dia. */
export async function sendDailySummaries(now = new Date()): Promise<number> {
  const today = bahiaTime(now).slice(0, 10)
  const tomorrow = bahiaTime(new Date(now.getTime() + DAY_MS)).slice(0, 10)

  const supabase = await createClient()
  const { data, error } = await supabase
    .from('demands')
    .select('id, name, client_id, responsible_id, deadline')
    .not('responsible_id', 'is', null)
    .not('status', 'in', '("Aprovado","Publicado")')
    .lt('deadline', tomorrow)
  if (error) throw new Error(error.message)

  const byUser = new Map<string, OpenTask[]>()
  for (const task of (data || []) as OpenTask[]) {
    byUser.set(task.responsible_id, [...(byUser.get(task.responsible_id) || []), task])
  }

  await Promise.all(
    [...byUser].map(([userId, tasks]) =>
      notifyUser(userId, { ...buildSummary(tasks, today), url: '/demandas', tag: `resumo-${today}`, once: true }),
    ),
  )
  return byUser.size
}

/** Avisa na hora marcada. Mudar o horário da tarefa gera um aviso novo. */
async function sendTaskAlerts(now: Date): Promise<number> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('demands')
    .select('id, name, client_id, responsible_id, deadline')
    .not('responsible_id', 'is', null)
    .not('status', 'in', '("Aprovado","Publicado")')
    .gte('deadline', bahiaTime(new Date(now.getTime() - ALERT_WINDOW_MS)))
    .lte('deadline', bahiaTime(now))
  if (error) throw new Error(error.message)

  const tasks = ((data || []) as OpenTask[]).filter((task) => deadlineTime(task.deadline))
  if (tasks.length === 0) return 0

  const clientIds = [...new Set(tasks.map((task) => task.client_id).filter((id): id is string => !!id))]
  const { data: clients } = clientIds.length
    ? await supabase.from('clients').select('id, name').in('id', clientIds)
    : { data: [] }
  const clientName = new Map((clients || []).map((client) => [client.id as string, client.name as string]))

  await Promise.all(
    tasks.map((task) =>
      notifyUser(task.responsible_id, {
        type: 'task_due',
        title: `⏰ ${task.name.trim()}`,
        body: [`Agora, ${deadlineTime(task.deadline)}`, clientName.get(task.client_id || '')].filter(Boolean).join(' · '),
        url: '/demandas',
        tag: `hora-${task.id}-${task.deadline.slice(0, 16)}`,
        once: true,
      }),
    ),
  )
  return tasks.length
}

export async function runTaskReminders(now = new Date()): Promise<void> {
  const time = bahiaTime(now).slice(11)
  if (time >= SUMMARY_FROM && time < SUMMARY_UNTIL) await sendDailySummaries(now)
  await sendTaskAlerts(now)
}
