import { NextRequest, NextResponse } from 'next/server'
import { generateWeeklyReports } from '@/lib/reports/weekly'

// Chamada pelo n8n toda segunda de manhã. Protegida por segredo (a rota é pública no middleware).
// Gera os rascunhos da semana anterior (segunda a domingo) e devolve os links para o aviso.
export async function POST(request: NextRequest) {
  const secret = process.env.REPORTS_CRON_SECRET
  if (!secret) {
    return NextResponse.json({ error: 'REPORTS_CRON_SECRET não configurado no servidor.' }, { status: 503 })
  }
  if (request.headers.get('x-cron-secret') !== secret) {
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 })
  }

  try {
    const body = await request.json().catch(() => ({}))
    const instagram = Array.isArray(body?.instagram) ? body.instagram : []
    const result = await generateWeeklyReports(instagram)
    const origin = process.env.NEXT_PUBLIC_SITE_URL || 'https://dashboard.impulsionaimarketing.com.br'
    return NextResponse.json({
      period: result.period,
      created: result.created.map((r) => ({
        client_name: r.client_name,
        report_id: r.report_id,
        link: `${origin}/relatorio/${r.token}`,
        edit_link: `${origin}/relatorios/${r.report_id}`,
      })),
      skipped: result.skipped,
    })
  } catch (error) {
    console.error('[reports/weekly]', error)
    return NextResponse.json({ error: 'Erro ao gerar os relatórios semanais.' }, { status: 500 })
  }
}
