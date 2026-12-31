import { setVapidDetails, sendNotification } from 'web-push'
import { createClient } from '@/lib/supabase/server'

// Envio de notificações push (Web Push / VAPID). Módulo só de servidor:
// não é "use server" de propósito, para não virar uma ação chamável pelo navegador.

export interface PushPayload {
  title: string
  body: string
  url?: string
  tag?: string
  type?: string // define o ícone colorido no service worker
}

let configured = false

// Remove aspas e espaços que costumam vir junto ao colar a variável na Vercel
const clean = (value?: string) => (value || '').trim().replace(/^["']+|["']+$/g, '').trim()

function configure(): boolean {
  const publicKey = clean(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY)
  const privateKey = clean(process.env.VAPID_PRIVATE_KEY)
  if (!publicKey || !privateKey) {
    console.warn('[push] Chaves VAPID não configuradas; notificações desativadas.')
    return false
  }
  if (!configured) {
    setVapidDetails(clean(process.env.VAPID_SUBJECT) || 'https://impulsionaimarketing.com.br', publicKey, privateKey)
    configured = true
  }
  return true
}

export interface PushResult {
  sent: number
  total: number
  errors: string[]
}

// Envia para todos os aparelhos do usuário e devolve o detalhe (usado pelo botão "Enviar teste")
export async function sendPushToUserDetailed(userId: string, payload: PushPayload): Promise<PushResult> {
  const result: PushResult = { sent: 0, total: 0, errors: [] }
  try {
    if (!configure()) {
      result.errors.push('Chaves de notificação (VAPID) ausentes ou inválidas no servidor.')
      return result
    }
    const supabase = await createClient()
    const { data: subs, error } = await supabase
      .from('push_subscriptions')
      .select('id, endpoint, p256dh, auth')
      .eq('user_id', userId)
    if (error) {
      result.errors.push('Erro ao ler os aparelhos registrados: ' + error.message)
      return result
    }
    result.total = subs?.length ?? 0
    if (!subs || subs.length === 0) {
      result.errors.push('Nenhum aparelho registrado para o seu usuário.')
      return result
    }

    await Promise.all(
      subs.map(async (s: { id: string; endpoint: string; p256dh: string; auth: string }) => {
        try {
          await sendNotification(
            { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
            JSON.stringify(payload),
            { timeout: 10_000 },
          )
          result.sent++
        } catch (e: any) {
          // 404/410: o aparelho cancelou ou desinstalou o app
          if (e?.statusCode === 404 || e?.statusCode === 410) {
            await supabase.from('push_subscriptions').delete().eq('id', s.id)
            result.errors.push('Aparelho expirado (removido). Ative as notificações de novo.')
          } else {
            const detail = `HTTP ${e?.statusCode ?? '?'} ${String(e?.body || e?.message || '').slice(0, 200)}`
            console.error('[push] Erro ao enviar:', detail)
            result.errors.push(detail)
          }
        }
      }),
    )
  } catch (error: any) {
    console.error('[push] Erro geral:', error)
    result.errors.push(String(error?.message || error))
  }
  return result
}

export async function sendPushToUser(userId: string, payload: PushPayload): Promise<number> {
  return (await sendPushToUserDetailed(userId, payload)).sent
}
