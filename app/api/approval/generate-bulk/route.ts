import { createClient } from '@/lib/supabase/server'
import { markSentToClient } from '@/lib/approval/send'
import { type NextRequest, NextResponse } from 'next/server'

export async function POST(req: NextRequest) {
  try {
    const { productionIds } = await req.json()

    if (!productionIds || !Array.isArray(productionIds) || productionIds.length === 0) {
      return NextResponse.json({ error: 'productionIds obrigatório' }, { status: 400 })
    }

    const supabase = await createClient()

    // Um link mostra tudo o que está nele: nunca misturar clientes
    const { data: selected, error: selectedError } = await supabase
      .from('productions')
      .select('id, client_id')
      .in('id', productionIds)

    if (selectedError || !selected || selected.length !== new Set(productionIds).size) {
      return NextResponse.json({ error: 'Não foi possível conferir os conteúdos.' }, { status: 400 })
    }
    if (new Set(selected.map((p) => p.client_id)).size > 1) {
      return NextResponse.json({ error: 'Escolha conteúdos de um cliente só.' }, { status: 400 })
    }

    const { data, error } = await supabase
      .from('approval_links')
      .insert({ production_ids: productionIds })
      .select('token')
      .single()

    if (error || !data?.token) {
      console.error('[generate-bulk]', error)
      return NextResponse.json({ error: 'Erro ao gerar token' }, { status: 500 })
    }

    await markSentToClient(supabase, productionIds, ['Planejamento', 'Captação', 'Edição', 'Solicitou Ajuste'])

    const base = process.env.NEXT_PUBLIC_APP_URL || 'https://dashboard.impulsionaimarketing.com.br'
    return NextResponse.json({ url: `${base}/aprovacao/${data.token}` })
  } catch {
    return NextResponse.json({ error: 'Erro interno' }, { status: 500 })
  }
}
