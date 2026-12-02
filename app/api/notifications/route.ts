import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getCurrentUserId } from '@/lib/auth/current-user'

// Lista as notificações do usuário logado (mais recentes primeiro) e quantas não foram lidas
export async function GET() {
  const userId = await getCurrentUserId()
  if (!userId) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })

  const supabase = await createClient()
  const [{ data, error }, { count }] = await Promise.all([
    supabase
      .from('user_notifications')
      .select('id, type, title, body, url, read_at, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(30),
    supabase.from('user_notifications').select('id', { count: 'exact', head: true }).eq('user_id', userId).is('read_at', null),
  ])
  if (error) return NextResponse.json({ notifications: [], unread: 0, error: error.message })
  return NextResponse.json({ notifications: data || [], unread: count || 0 })
}
