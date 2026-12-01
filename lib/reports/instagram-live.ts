import { createClient } from "@/lib/supabase/server"
import type { FollowersSummary } from "@/lib/reports/followers"

// Seguidores do Instagram na hora de gerar o relatório (manual ou semanal).
// O site não guarda o token do Instagram: quem consulta a API é o n8n (fluxo "Instagram - consultar seguidores").
// Nunca derruba a geração do relatório: se algo falhar, o relatório sai sem a seção de seguidores
// e o motivo vai em `note`, que aparece só para a equipe (painel do rascunho), nunca para o cliente.

const DEFAULT_URL = "https://n8n.impulsionaimarketing.com.br/webhook/instagram/seguidores"
const DAY = 86400000

export interface FollowersResult {
  followers: FollowersSummary[]
  note?: string
}

export async function fetchInstagramFollowers(clientId: string, start: string, end: string): Promise<FollowersResult> {
  try {
    const secret = process.env.REPORTS_CRON_SECRET
    if (!secret) return { followers: [], note: "REPORTS_CRON_SECRET não está configurado no servidor." }

    // O Instagram só informa o saldo diário dos últimos 30 dias e o número de seguidores é o de agora:
    // para período antigo o número estaria errado, então a seção não entra.
    const today = new Date(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bahia" }).format(new Date()) + "T00:00:00Z")
    const endDate = new Date(end + "T00:00:00Z")
    const startDate = new Date(start + "T00:00:00Z")
    if (today.getTime() - endDate.getTime() > 3 * DAY || today.getTime() - startDate.getTime() > 30 * DAY) {
      return { followers: [], note: "Período antigo: o Instagram só informa o saldo dos últimos 30 dias, e o número de seguidores é o de hoje." }
    }

    const supabase = await createClient()
    const { data } = await supabase.from("clients").select("instagram_accounts").eq("id", clientId).maybeSingle()
    let accounts: any[] = data?.instagram_accounts || []
    if (typeof accounts === "string") {
      try { accounts = JSON.parse(accounts) } catch { accounts = [] }
    }
    accounts = accounts.filter((a) => a && a.account_id)
    if (!accounts.length) return { followers: [], note: "Este cliente não tem Instagram cadastrado." }

    const until = new Date(endDate.getTime() + DAY).toISOString().slice(0, 10) // o dia final do Instagram é exclusivo
    const res = await fetch(process.env.INSTAGRAM_FOLLOWERS_WEBHOOK_URL || DEFAULT_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-cron-secret": secret },
      body: JSON.stringify({ accounts: accounts.map((a) => ({ account_id: a.account_id, username: a.username })), since: start, until }),
      signal: AbortSignal.timeout(25000),
    })
    if (res.status === 404) {
      return { followers: [], note: 'O fluxo "Instagram - consultar seguidores" não está ativo no n8n.' }
    }
    if (res.status === 401) {
      return { followers: [], note: "O segredo do fluxo no n8n é diferente do REPORTS_CRON_SECRET da Vercel." }
    }
    if (!res.ok) return { followers: [], note: `O n8n respondeu ${res.status} ao buscar os seguidores.` }

    const body = await res.json()
    const dayBefore = new Date(startDate.getTime() - DAY).toISOString().slice(0, 10)
    const followers: FollowersSummary[] = (Array.isArray(body?.instagram) ? body.instagram : [])
      .filter((a: any) => Number.isFinite(Number(a.followers)))
      .map((a: any) => ({
        username: a.username,
        followers: Number(a.followers),
        previous: Number(a.followers) - (Number(a.gained) || 0),
        previous_date: dayBefore,
      }))
    if (!followers.length) {
      return {
        followers: [],
        note: "O Instagram não devolveu o saldo do período. A conta pode não estar ligada ao seu Business Manager, ou a credencial do n8n não tem a permissão de insights.",
      }
    }
    return { followers }
  } catch (e) {
    console.error("[reports] seguidores do Instagram:", e)
    return { followers: [], note: "Não consegui falar com o n8n para buscar os seguidores." }
  }
}
