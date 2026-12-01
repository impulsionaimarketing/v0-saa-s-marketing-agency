"use server"

import { createClient } from "@/lib/supabase/server"

// Seguidores do Instagram de todos os clientes ativos, para o bloco "Instagram" da aba Tráfego.
// Mesma fonte do relatório: o fluxo do n8n "Instagram - consultar seguidores" (o site não guarda token).
// O Instagram só informa o saldo diário dos últimos 30 dias, então a janela da variação é limitada a isso.

const URL_SEGUIDORES = "https://n8n.impulsionaimarketing.com.br/webhook/instagram/seguidores"
const DAY = 86400000
const CHUNK = 10 // o fluxo aceita até 10 contas por pedido

export interface InstagramCard {
  client_id: string
  client_name: string
  account_id: string
  username: string
  followers: number | null  // null: o Instagram não devolveu dados desta conta
  gained: number | null     // saldo na janela (novos seguidores - quem deixou de seguir)
}

export interface InstagramOverview {
  ok: boolean
  cards: InstagramCard[]
  since: string | null
  windowDays: number
  clamped: boolean          // o período pedido era maior que os 30 dias que o Instagram informa
  error?: string
}

const cache = new Map<string, { at: number; value: InstagramOverview }>()

const todayBahia = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bahia" }).format(new Date())
const iso = (d: Date) => d.toISOString().slice(0, 10)

export async function getInstagramOverview(start: string, end: string): Promise<InstagramOverview> {
  const secret = process.env.REPORTS_CRON_SECRET
  const empty: InstagramOverview = { ok: false, cards: [], since: null, windowDays: 0, clamped: false }
  if (!secret) return { ...empty, error: "REPORTS_CRON_SECRET não está configurado no servidor." }

  // Janela: do início pedido (no máximo 29 dias atrás) até o fim pedido (no máximo hoje)
  const today = new Date(todayBahia() + "T00:00:00Z")
  const limit = new Date(today.getTime() - 29 * DAY)
  let from = new Date(start + "T00:00:00Z")
  let to = new Date(end + "T00:00:00Z")
  if (to > today) to = today
  const clamped = from < limit
  if (clamped) from = limit
  if (to < from) to = from
  const since = iso(from)
  const until = iso(new Date(to.getTime() + DAY)) // o dia final do Instagram é exclusivo
  const windowDays = Math.round((to.getTime() - from.getTime()) / DAY) + 1

  const key = `${since}|${until}`
  const hit = cache.get(key)
  if (hit && Date.now() - hit.at < 10 * 60 * 1000) return hit.value

  try {
    const supabase = await createClient()
    const { data, error } = await supabase
      .from("clients")
      .select("id, name, instagram_accounts")
      .eq("contract_status", "Ativo")
    if (error) return { ...empty, error: "Erro ao ler os clientes." }

    const cards: InstagramCard[] = []
    for (const c of data || []) {
      let accounts: any[] = c.instagram_accounts || []
      if (typeof accounts === "string") {
        try { accounts = JSON.parse(accounts) } catch { accounts = [] }
      }
      for (const a of accounts) {
        if (a && a.account_id) {
          cards.push({
            client_id: c.id, client_name: c.name, account_id: String(a.account_id),
            username: a.username || String(a.account_id), followers: null, gained: null,
          })
        }
      }
    }
    if (!cards.length) {
      const value = { ...empty, ok: true, since, windowDays, clamped }
      return value
    }

    // Pede em lotes de 10 contas, em paralelo
    const url = process.env.INSTAGRAM_FOLLOWERS_WEBHOOK_URL || URL_SEGUIDORES
    const batches: InstagramCard[][] = []
    for (let i = 0; i < cards.length; i += CHUNK) batches.push(cards.slice(i, i + CHUNK))
    let failure: string | null = null
    const answers = await Promise.all(
      batches.map(async (batch) => {
        try {
          const res = await fetch(url, {
            method: "POST",
            headers: { "Content-Type": "application/json", "x-cron-secret": secret },
            body: JSON.stringify({ accounts: batch.map((b) => ({ account_id: b.account_id, username: b.username })), since, until }),
            signal: AbortSignal.timeout(40000),
          })
          if (res.status === 404) failure = 'O fluxo "Instagram - consultar seguidores" não está ativo no n8n.'
          else if (res.status === 401) failure = "O segredo do fluxo no n8n é diferente do REPORTS_CRON_SECRET da Vercel."
          else if (!res.ok) failure = `O n8n respondeu ${res.status}.`
          else return ((await res.json())?.instagram as any[]) || []
        } catch {
          failure = "Não consegui falar com o n8n."
        }
        return [] as any[]
      }),
    )
    const found = new Map<string, any>()
    for (const list of answers) for (const a of list) found.set(String(a.account_id), a)
    for (const c of cards) {
      const a = found.get(c.account_id)
      if (a && Number.isFinite(Number(a.followers))) {
        c.followers = Number(a.followers)
        c.gained = Number.isFinite(Number(a.gained)) ? Number(a.gained) : null
        if (a.username) c.username = a.username
      }
    }

    const value: InstagramOverview = { ok: !failure || cards.some((c) => c.followers != null), cards, since, windowDays, clamped, error: failure || undefined }
    if (!failure) cache.set(key, { at: Date.now(), value })
    return value
  } catch (e) {
    console.error("[instagram-overview]", e)
    return { ...empty, error: "Erro ao buscar os seguidores." }
  }
}
