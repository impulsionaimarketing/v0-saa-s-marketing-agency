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
