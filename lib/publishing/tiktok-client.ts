// Conversa real com o TikTok (OAuth e Content Posting API). Só roda no servidor.
// Diferente do Instagram, aqui o token fica no nosso banco (criptografado) e a chamada sai direto.

import { createClient } from "@/lib/supabase/server"
import { decryptToken, encryptToken } from "./tiktok-crypto"
import type { TikTokApi } from "./tiktok"

const API = "https://open.tiktokapis.com"
// Só rascunho por enquanto (Direct Post desligado no app). Quando o Direct Post
// for liberado, acrescentar ",video.publish" aqui.
export const TIKTOK_SCOPES = "user.info.basic,video.upload"
const REFRESH_MARGIN_MS = 5 * 60 * 1000

export function tiktokCredentials(): { clientKey: string; clientSecret: string } {
  const clientKey = process.env.TIKTOK_CLIENT_KEY
  const clientSecret = process.env.TIKTOK_CLIENT_SECRET
  if (!clientKey || !clientSecret) throw new Error("Faltam TIKTOK_CLIENT_KEY e TIKTOK_CLIENT_SECRET nas variáveis de ambiente do servidor.")
  return { clientKey, clientSecret }
}

export function tiktokRedirectUri(origin: string): string {
  return process.env.TIKTOK_REDIRECT_URI || `${origin}/api/tiktok/callback`
}

export const tiktokApi: TikTokApi = async (method, path, body, accessToken) => {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json; charset=UTF-8" },
    body: method === "POST" ? JSON.stringify(body ?? {}) : undefined,
    signal: AbortSignal.timeout(30000),
    cache: "no-store",
  })
  const json: any = await res.json().catch(() => null)
  if (!json) throw new Error(`O TikTok respondeu ${res.status} sem conteúdo.`)
  return json
}

export interface TikTokTokens {
  access_token: string
  refresh_token: string
  open_id?: string
  scope?: string
  expires_in: number
  refresh_expires_in?: number
}

async function tokenRequest(params: Record<string, string>): Promise<TikTokTokens> {
  const { clientKey, clientSecret } = tiktokCredentials()
  const res = await fetch(`${API}/v2/oauth/token/`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_key: clientKey, client_secret: clientSecret, ...params }),
    signal: AbortSignal.timeout(30000),
    cache: "no-store",
  })
  const json: any = await res.json().catch(() => null)
  if (!json?.access_token) {
    throw new Error(json?.error_description || json?.error || `O TikTok recusou a autorização (${res.status}).`)
  }
  return json
}

export const exchangeCode = (code: string, redirectUri: string) =>
  tokenRequest({ code, grant_type: "authorization_code", redirect_uri: redirectUri })

/** Dados da conta que acabou de conectar: nome, foto e @ (o @ vem da consulta de publicação). */
export async function fetchProfile(accessToken: string): Promise<{ display_name: string | null; avatar_url: string | null; username: string | null }> {
  let display_name: string | null = null
  let avatar_url: string | null = null
  let username: string | null = null
  try {
    const info = await tiktokApi("GET", "/v2/user/info/?fields=open_id,avatar_url,display_name", undefined, accessToken)
    display_name = info?.data?.user?.display_name ?? null
    avatar_url = info?.data?.user?.avatar_url ?? null
  } catch {}
  try {
    const creator = await tiktokApi("POST", "/v2/post/publish/creator_info/query/", {}, accessToken)
    username = creator?.data?.creator_username ?? null
  } catch {}
  return { display_name, avatar_url, username }
}

export function tokenColumns(t: TikTokTokens, now = Date.now()) {
  return {
    access_token_enc: encryptToken(t.access_token),
    refresh_token_enc: encryptToken(t.refresh_token),
    access_expires_at: new Date(now + t.expires_in * 1000).toISOString(),
    refresh_expires_at: t.refresh_expires_in ? new Date(now + t.refresh_expires_in * 1000).toISOString() : null,
    scope: t.scope ?? null,
    updated_at: new Date(now).toISOString(),
  }
}

/** Token válido da conta; renova (e grava) se estiver perto de vencer. */
export async function getTikTokAccess(accountId: string): Promise<{ accessToken: string; username: string | null }> {
  const supabase = await createClient()
  const { data: row, error } = await supabase.from("tiktok_accounts").select("*").eq("id", accountId).maybeSingle()
  if (error) throw new Error(error.message)
  if (!row) throw new Error("A conta de TikTok escolhida não está mais conectada.")

  if (new Date(row.access_expires_at).getTime() - Date.now() > REFRESH_MARGIN_MS) {
    return { accessToken: decryptToken(row.access_token_enc), username: row.username }
  }
  if (row.refresh_expires_at && new Date(row.refresh_expires_at).getTime() < Date.now()) {
    throw new Error("O acesso do TikTok venceu. Conecte a conta de novo.")
  }
  const fresh = await tokenRequest({ grant_type: "refresh_token", refresh_token: decryptToken(row.refresh_token_enc) })
  await supabase.from("tiktok_accounts").update(tokenColumns(fresh)).eq("id", accountId)
  return { accessToken: fresh.access_token, username: row.username }
}
