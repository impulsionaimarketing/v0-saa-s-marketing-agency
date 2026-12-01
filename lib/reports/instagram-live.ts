import { createClient } from "@/lib/supabase/server"
import type { FollowersSummary } from "@/lib/reports/followers"

// Seguidores do Instagram na hora de gerar o relatório (manual ou semanal).
// O site não guarda o token do Instagram: quem consulta a API é o n8n (fluxo "Instagram - consultar seguidores").
// Nunca derruba a geração do relatório: se algo falhar, o relatório sai sem a seção de seguidores.

const DEFAULT_URL = "https://n8n.impulsionaimarketing.com.br/webhook/instagram/seguidores"
const DAY = 86400000

export async function fetchInstagramFollowers(clientId: string, start: string, end: string): Promise<FollowersSummary[]> {
  try {
    const secret = process.env.REPORTS_CRON_SECRET
    if (!secret) return []

    // O Instagram só informa o saldo diário dos últimos 30 dias e o número de seguidores é o de agora:
    // para período antigo o número estaria errado, então a seção não entra.
    const today = new Date(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bahia" }).format(new Date()) + "T00:00:00Z")
    const endDate = new Date(end + "T00:00:00Z")
    const startDate = new Date(start + "T00:00:00Z")
    if (today.getTime() - endDate.getTime() > 3 * DAY) return []
    if (today.getTime() - startDate.getTime() > 30 * DAY) return []

    const supabase = await createClient()
    const { data } = await supabase.from("clients").select("instagram_accounts").eq("id", clientId).maybeSingle()
    let accounts: any[] = data?.instagram_accounts || []
    if (typeof accounts === "string") {
      try { accounts = JSON.parse(accounts) } catch { accounts = [] }
    }
    accounts = accounts.filter((a) => a && a.account_id)
    if (!accounts.length) return []

    const until = new Date(endDate.getTime() + DAY).toISOString().slice(0, 10) // o dia final do Instagram é exclusivo
    const res = await fetch(process.env.INSTAGRAM_FOLLOWERS_WEBHOOK_URL || DEFAULT_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-cron-secret": secret },
      body: JSON.stringify({ accounts: accounts.map((a) => ({ account_id: a.account_id, username: a.username })), since: start, until }),
      signal: AbortSignal.timeout(25000),
    })
    if (!res.ok) return []
    const body = await res.json()
    const dayBefore = new Date(startDate.getTime() - DAY).toISOString().slice(0, 10)
    return (Array.isArray(body?.instagram) ? body.instagram : [])
      .filter((a: any) => Number.isFinite(Number(a.followers)))
      .map((a: any) => ({
        username: a.username,
        followers: Number(a.followers),
        previous: Number(a.followers) - (Number(a.gained) || 0),
        previous_date: dayBefore,
      }))
  } catch (e) {
    console.error("[reports] seguidores do Instagram:", e)
    return []
  }
}
