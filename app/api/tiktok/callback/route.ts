import type { NextRequest } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { verifySignedToken } from "@/lib/publishing/tiktok-crypto"
import { exchangeCode, fetchProfile, tiktokRedirectUri, tokenColumns } from "@/lib/publishing/tiktok-client"
import { tiktokPage } from "../page-html"

export const dynamic = "force-dynamic"

// Volta do TikTok com o código de autorização: troca por token e guarda (criptografado).
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams
  if (params.get("error")) {
    return tiktokPage("Conexão cancelada", "A conta não foi conectada porque a autorização não foi concluída. Se foi sem querer, abra o link de novo.")
  }
  const clientId = verifySignedToken("state", params.get("state"))
  const code = params.get("code")
  if (!clientId || !code) {
    return tiktokPage("Link vencido", "Não consegui confirmar esta conexão. Peça um novo link para a Impulsionaí.", 400)
  }
  try {
    const tokens = await exchangeCode(code, tiktokRedirectUri(request.nextUrl.origin))
    if (!tokens.open_id) throw new Error("O TikTok não informou qual conta foi conectada.")
    const profile = await fetchProfile(tokens.access_token)

    const supabase = await createClient()
    const { error } = await supabase.from("tiktok_accounts").upsert(
      {
        client_id: clientId,
        open_id: tokens.open_id,
        username: profile.username,
        display_name: profile.display_name,
        avatar_url: profile.avatar_url,
        ...tokenColumns(tokens),
      },
      { onConflict: "open_id" },
    )
    if (error) {
      throw new Error(/tiktok_accounts/.test(error.message) ? "Falta rodar scripts/add-tiktok.sql no Supabase." : error.message)
    }
    const who = profile.username ? `@${profile.username}` : profile.display_name || "A conta"
    return tiktokPage("Conta conectada", `${who} está conectada. Pode fechar esta página.`)
  } catch (e: any) {
    console.error("[tiktok/callback]", e)
    return tiktokPage("Não consegui conectar", String(e?.message || "Erro desconhecido") + " Avise a Impulsionaí.", 500)
  }
}
