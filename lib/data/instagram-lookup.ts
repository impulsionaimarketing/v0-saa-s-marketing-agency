"use server"

// Descobre o ID da conta profissional do Instagram a partir do @.
// Quem consulta a API é o n8n (fluxo "Instagram - buscar ID pelo @"), que guarda o token.

const DEFAULT_URL = "https://n8n.impulsionaimarketing.com.br/webhook/instagram/buscar-id"

export interface InstagramLookup {
  ok: boolean
  id?: string
  username?: string
  name?: string | null
  followers?: number | null
  error?: string
}

// ---------- Contas já ligadas ao acesso (sugestões enquanto digita) ----------
const LIST_URL = "https://n8n.impulsionaimarketing.com.br/webhook/instagram/contas"

export interface ConnectedInstagram {
  id: string
  username: string | null
  name: string | null
  page: string | null
  followers: number | null
}

// Guarda a lista por alguns minutos: o formulário pede uma vez ao abrir, não a cada tecla
let listCache: { at: number; accounts: ConnectedInstagram[] } | null = null

export async function listConnectedInstagram(): Promise<{ ok: boolean; accounts: ConnectedInstagram[]; error?: string }> {
  if (listCache && Date.now() - listCache.at < 5 * 60 * 1000) return { ok: true, accounts: listCache.accounts }

  const secret = process.env.REPORTS_CRON_SECRET
  if (!secret) return { ok: false, accounts: [], error: "REPORTS_CRON_SECRET não está configurado no servidor." }
  try {
    const res = await fetch(process.env.INSTAGRAM_LIST_WEBHOOK_URL || LIST_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-cron-secret": secret },
      body: "{}",
      signal: AbortSignal.timeout(25000),
    })
    if (!res.ok) {
      return { ok: false, accounts: [], error: `O n8n respondeu ${res.status}. Confira se o fluxo "Instagram - listar contas conectadas" está ativo.` }
    }
    const body = await res.json()
    const accounts: ConnectedInstagram[] = Array.isArray(body?.accounts) ? body.accounts : []
    listCache = { at: Date.now(), accounts }
    return { ok: true, accounts }
  } catch {
    return { ok: false, accounts: [], error: "Não consegui falar com o n8n." }
  }
}

export async function lookupInstagramId(rawUsername: string): Promise<InstagramLookup> {
  const secret = process.env.REPORTS_CRON_SECRET
  if (!secret) return { ok: false, error: "REPORTS_CRON_SECRET não está configurado no servidor." }

  const username = String(rawUsername || "").trim()
  if (!username) return { ok: false, error: "Digite o @ do Instagram." }

  try {
    const res = await fetch(process.env.INSTAGRAM_LOOKUP_WEBHOOK_URL || DEFAULT_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-cron-secret": secret },
      body: JSON.stringify({ username }),
      signal: AbortSignal.timeout(25000),
    })
    if (!res.ok) {
      return { ok: false, error: `O n8n respondeu ${res.status}. Confira se o fluxo "Instagram - buscar ID pelo @" está ativo.` }
    }
    const body = await res.json()
    if (!body?.found) return { ok: false, error: body?.error || "Não encontrei esse perfil." }
    return { ok: true, id: String(body.id), username: body.username, name: body.name ?? null, followers: body.followers ?? null }
  } catch (e) {
    return { ok: false, error: "Não consegui falar com o n8n. Tente de novo em instantes." }
  }
}
