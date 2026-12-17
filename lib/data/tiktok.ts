"use server"

import { headers } from "next/headers"
import { createClient } from "@/lib/supabase/server"
import { signedToken } from "@/lib/publishing/tiktok-crypto"

export interface TikTokAccount {
  id: string
  client_id: string | null
  client_name: string | null
  username: string | null
  display_name: string | null
  avatar_url: string | null
  /** o acesso de longo prazo venceu: precisa conectar de novo */
  expired: boolean
}

const COLUMNS = "id, client_id, username, display_name, avatar_url, refresh_expires_at"

/** Contas conectadas (nunca devolve token). Com clientId, só as daquele cliente. */
export async function listTikTokAccounts(clientId?: string): Promise<TikTokAccount[]> {
  const supabase = await createClient()
  let query = supabase.from("tiktok_accounts").select(COLUMNS).order("created_at", { ascending: false })
  if (clientId) query = query.eq("client_id", clientId)
  const [accounts, clients] = await Promise.all([query, supabase.from("clients").select("id, name")])
  if (accounts.error) return []
  const names = new Map<string, string>((clients.data || []).map((c: any) => [c.id, c.name]))
  return ((accounts.data || []) as any[]).map((a) => ({
    id: a.id,
    client_id: a.client_id,
    client_name: a.client_id ? names.get(a.client_id) ?? null : null,
    username: a.username,
    display_name: a.display_name,
    avatar_url: a.avatar_url,
    expired: !!a.refresh_expires_at && new Date(a.refresh_expires_at).getTime() < Date.now(),
  }))
}

/** O que falta configurar no servidor para a conexão funcionar. */
export async function getTikTokSetup(): Promise<{ ready: boolean; missing: string[] }> {
  const missing: string[] = []
  if (!process.env.TIKTOK_CLIENT_KEY) missing.push("TIKTOK_CLIENT_KEY")
  if (!process.env.TIKTOK_CLIENT_SECRET) missing.push("TIKTOK_CLIENT_SECRET")
  if (!process.env.TIKTOK_TOKEN_KEY && !process.env.REPORTS_CRON_SECRET) missing.push("TIKTOK_TOKEN_KEY")
  const supabase = await createClient()
  const table = await supabase.from("tiktok_accounts").select("id").limit(1)
  if (table.error) missing.push("scripts/add-tiktok.sql")
  return { ready: missing.length === 0, missing }
}

/** Link para o cliente (ou você) autorizar a conta no TikTok. Vale 7 dias. */
export async function createTikTokConnectLink(clientId: string): Promise<{ url?: string; error?: string }> {
  try {
    const h = await headers()
    const host = h.get("x-forwarded-host") || h.get("host")
    const proto = h.get("x-forwarded-proto") || "https"
    if (!host) return { error: "Não consegui descobrir o endereço do site." }
    const token = signedToken("connect", clientId, 7 * 24 * 3600 * 1000)
    return { url: `${proto}://${host}/api/tiktok/connect?t=${encodeURIComponent(token)}` }
  } catch (e: any) {
    return { error: e.message }
  }
}

export async function disconnectTikTok(id: string): Promise<{ ok: boolean; error?: string }> {
  const supabase = await createClient()
  const { error } = await supabase.from("tiktok_accounts").delete().eq("id", id)
  return error ? { ok: false, error: error.message } : { ok: true }
}
