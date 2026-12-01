import { NextRequest, NextResponse } from 'next/server'

// Dispara a sincronização de tráfego pago (Meta + Google) no n8n.
// O fluxo "Tráfego pago - sincronizar" responde na hora e grava os dados em segundo plano;
// a página acompanha o fim da execução olhando a tabela ads_sync_runs.
const DEFAULT_URL = 'https://n8n.impulsionaimarketing.com.br/webhook/ads/sync'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}))
    // Não usar WEBHOOK_URL aqui: é o endpoint das notificações, outro fluxo.
    const webhookUrl = process.env.ADS_SYNC_WEBHOOK_URL || DEFAULT_URL

    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'update_ads_data',
        date_range: body.date_range,
        platform: body.platform,
        client_id: body.client_id,
        timestamp: new Date().toISOString(),
      }),
      signal: AbortSignal.timeout(20000),
    })

    if (!response.ok) {
      const errorText = await response.text().catch(() => '')
      console.error('[ads-sync] n8n respondeu', response.status, errorText.slice(0, 300))
      return NextResponse.json(
        { error: `O n8n recusou o pedido (${response.status}). Confira se o fluxo "Tráfego pago - sincronizar" está ativo.` },
        { status: 502 },
      )
    }

    return NextResponse.json({ success: true, startedAt: new Date().toISOString() })
  } catch (error) {
    console.error('[ads-sync] erro ao chamar o n8n:', error)
    return NextResponse.json({ error: 'Não consegui falar com o n8n. Tente de novo em instantes.' }, { status: 502 })
  }
}
