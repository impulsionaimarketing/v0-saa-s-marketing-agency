import { NextResponse, type NextRequest } from "next/server"
import { signedToken, verifySignedToken } from "@/lib/publishing/tiktok-crypto"
import { TIKTOK_SCOPES, tiktokCredentials, tiktokRedirectUri } from "@/lib/publishing/tiktok-client"
import { tiktokPage } from "../page-html"

export const dynamic = "force-dynamic"

// Abre a autorização do TikTok. O link é gerado no painel (assinado, vale 7 dias) e pode ser
// enviado ao cliente, que não precisa ter login no sistema.
export async function GET(request: NextRequest) {
  const clientId = verifySignedToken("connect", request.nextUrl.searchParams.get("t"))
  if (!clientId) {
    return tiktokPage("Link vencido", "Este link de conexão não vale mais. Peça um novo para a Impulsionaí.", 400)
  }
  let clientKey: string
  try {
    clientKey = tiktokCredentials().clientKey
  } catch (e: any) {
    return tiktokPage("Conexão indisponível", "A conexão com o TikTok ainda não foi configurada. Avise a Impulsionaí.", 500)
  }
  const url = new URL("https://www.tiktok.com/v2/auth/authorize/")
  url.searchParams.set("client_key", clientKey)
  url.searchParams.set("scope", TIKTOK_SCOPES)
  url.searchParams.set("response_type", "code")
  url.searchParams.set("redirect_uri", tiktokRedirectUri(request.nextUrl.origin))
  url.searchParams.set("state", signedToken("state", clientId, 15 * 60 * 1000))
  return NextResponse.redirect(url)
}
