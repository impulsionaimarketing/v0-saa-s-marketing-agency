import { NextRequest, NextResponse } from 'next/server'
import { sendDailySummaries } from '@/lib/task-reminders'

// Reserva do resumo do dia (Vercel Cron, entre 8h e 9h): só sai para quem não recebeu às 7h.
// Protegida por CRON_SECRET (a Vercel manda "Authorization: Bearer <CRON_SECRET>").
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  }

  try {
    return NextResponse.json({ success: true, checked: await sendDailySummaries() })
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : String(error) }, { status: 500 })
  }
}
