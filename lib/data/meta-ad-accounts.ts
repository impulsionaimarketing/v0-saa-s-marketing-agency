"use server"

// Contas de anúncios do Meta que o nosso acesso enxerga (sugestões no cadastro do cliente).
// Quem consulta a API é o n8n (fluxo "Meta - listar contas de anúncio"), que guarda o token.

const LIST_URL = "https://n8n.impulsionaimarketing.com.br/webhook/meta/contas-anuncio"

export interface MetaAdAccount {
  account_id: string          // só números, sem "act_"
  name: string | null
  status: string | null
  active: boolean
  currency: string | null
  business_id: string | null  // business dono da conta (é o que o cadastro chama de Business Manager)
  business_name: string | null
}

let cache: { at: number; accounts: MetaAdAccount[] } | null = null

export async function listMetaAdAccounts(): Promise<{ ok: boolean; accounts: MetaAdAccount[]; error?: string }> {
  if (cache && Date.now() - cache.at < 5 * 60 * 1000) return { ok: true, accounts: cache.accounts }

  const secret = process.env.REPORTS_CRON_SECRET
  if (!secret) return { ok: false, accounts: [], error: "REPORTS_CRON_SECRET não está configurado no servidor." }
  try {
    const res = await fetch(process.env.META_AD_ACCOUNTS_WEBHOOK_URL || LIST_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-cron-secret": secret },
      body: "{}",
      signal: AbortSignal.timeout(25000),
    })
    if (!res.ok) {
      return { ok: false, accounts: [], error: `O n8n respondeu ${res.status}. Confira se o fluxo "Meta - listar contas de anúncio" está ativo.` }
    }
    const body = await res.json()
    const accounts: MetaAdAccount[] = Array.isArray(body?.accounts) ? body.accounts : []
    cache = { at: Date.now(), accounts }
    return { ok: true, accounts }
  } catch {
    return { ok: false, accounts: [], error: "Não consegui falar com o n8n." }
  }
}
