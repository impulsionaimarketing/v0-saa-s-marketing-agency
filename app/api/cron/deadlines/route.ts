import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { notifyUser, formatDeadline } from '@/lib/notifications'

// Rodada diária (Vercel Cron): avisa o responsável de tarefas que vencem hoje/amanhã ou já venceram.
// Protegida por CRON_SECRET (a Vercel manda "Authorization: Bearer <CRON_SECRET>").
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  }

  const ymd = (d: Date) =>
    new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bahia', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)
  const today = ymd(new Date())
  const tomorrow = ymd(new Date(Date.now() + 24 * 3600 * 1000))

  const supabase = await createClient()
  const { data: demands, error } = await supabase
    .from('demands')
    .select('id, name, responsible_id, deadline, status')
    .not('responsible_id', 'is', null)
    .not('deadline', 'is', null)
    .not('status', 'in', '("Aprovado","Publicado")')
    .lte('deadline', tomorrow)
    .gte('deadline', ymd(new Date(Date.now() - 14 * 24 * 3600 * 1000)))
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  let sent = 0
  for (const d of demands || []) {
    const day = String(d.deadline).slice(0, 10)
    const overdue = day < today
    const when = overdue ? `venceu em ${formatDeadline(day)}` : day === today ? 'vence hoje' : 'vence amanhã'
    await notifyUser(d.responsible_id, {
      type: overdue ? 'task_overdue' : 'task_due',
      title: overdue ? 'Tarefa atrasada ⚠️' : 'Prazo chegando ⏰',
      body: `${d.name}\n${when.charAt(0).toUpperCase() + when.slice(1)}`,
      url: '/demandas',
      // uma vez por tarefa e por situação (amanhã/hoje/atrasada)
      tag: `${overdue ? 'atrasada' : day === today ? 'hoje' : 'amanha'}-${d.id}`,
    })
    sent++
  }
  return NextResponse.json({ success: true, checked: sent })
}
