import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getCurrentUserId } from '@/lib/auth/current-user'

// Marca uma notificação (id) ou todas (all: true) como lidas
export async function POST(request: NextRequest) {
  const userId = await getCurrentUserId()
  if (!userId) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })

  const { id, all } = await request.json().catch(() => ({}))
  const supabase = await createClient()
  let query = supabase.from('user_notifications').update({ read_at: new Date().toISOString() }).eq('user_id', userId).is('read_at', null)
  if (!all) {
    if (!id) return NextResponse.json({ error: 'Informe id ou all' }, { status: 400 })
    query = query.eq('id', id)
  }
  const { error } = await query
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ success: true })
}
