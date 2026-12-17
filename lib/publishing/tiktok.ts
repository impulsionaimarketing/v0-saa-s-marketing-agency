// Passo a passo da publicação no TikTok (Content Posting API).
// Sem banco nem rede: quem chama entrega `api`, `accessToken` e `save`, o que permite testar tudo.
//
// Dois modos:
//  - "rascunho": o TikTok guarda o conteúdo na caixa de entrada do app da conta e a pessoa só abre e posta.
//  - "direto": publica sozinho. Enquanto o app não passa na auditoria do TikTok, só sai como "só eu".
// As mídias são lidas pelo próprio TikTok a partir do link (PULL_FROM_URL), que precisa ser de um
// endereço verificado no painel do TikTok for Developers.

import type { EnginePublication, Patch } from "./engine"

export type TikTokMode = "rascunho" | "direto"

export interface TikTokOptions {
  mode?: TikTokMode
  /** PUBLIC_TO_EVERYONE | MUTUAL_FOLLOW_FRIENDS | FOLLOWER_OF_CREATOR | SELF_ONLY */
  privacy?: string
  disable_comment?: boolean
  /** Fotos: deixa o TikTok escolher uma música */
  auto_add_music?: boolean
}

export type TikTokApi = (method: "GET" | "POST", path: string, body: unknown, accessToken: string) => Promise<any>

export const TIKTOK_SELF_ONLY = "SELF_ONLY"

export interface TikTokPublication extends EnginePublication {
  tiktok_account_id?: string | null
}

export function validateForTikTok(p: {
  tiktok_account_id?: string | null
  format: EnginePublication["format"]
  media: EnginePublication["media"]
  caption?: string | null
  options?: { tiktok?: TikTokOptions | null } | null
}): string | null {
  if (!p.tiktok_account_id) return "Escolha uma conta de TikTok conectada ao cliente."
  if (p.format === "story") return "O TikTok não tem Story. Use Reels (vídeo), Imagem ou Carrossel."
  if (!p.media.length) return "Adicione o vídeo/imagem antes de agendar."
  if (p.media.some((m) => !/^https:\/\//i.test(m.url))) return "A mídia precisa ter um link público https."
  if (p.format === "reels" && (p.media.length !== 1 || p.media[0].type !== "video")) return "O vídeo do TikTok é um arquivo só."
  if (p.format === "imagem" && (p.media.length !== 1 || p.media[0].type !== "image")) return "O formato Imagem aceita exatamente uma imagem."
  if (p.format === "carrossel") {
    if (p.media.some((m) => m.type !== "image")) return "No TikTok o carrossel é só de fotos (sem vídeo)."
    if (p.media.length < 2 || p.media.length > 35) return "Carrossel do TikTok: de 2 a 35 fotos."
  }
  if (p.media.some((m) => m.type === "image" && !/\.(jpe?g|webp)(\?|$)/i.test(m.url))) return "O TikTok só aceita foto JPG ou WebP. Envie a imagem de novo por aqui."
  if (p.media.some((m) => m.type === "video" && !/\.(mp4|mov|webm)(\?|$)/i.test(m.url))) return "O TikTok só aceita vídeo MP4, MOV ou WebM."
  const limit = p.format === "reels" ? 2200 : 4000
  if ((p.caption || "").length > limit) return `A legenda passou de ${limit} caracteres.`
  return null
}

/** Só a primeira linha vira título da foto (limite de 90 do TikTok); o resto vai na descrição. */
export function photoTitle(caption: string): string {
  return (caption.split("\n")[0] || "").trim().slice(0, 90)
}

function failure(e: any, fallback: string): Error {
  return new Error(String(e?.message || fallback))
}

/** Respostas da API vêm com { error: { code, message } }; "ok" é sucesso. */
export function assertOk(res: any, context: string): any {
  const code = res?.error?.code
  if (code && code !== "ok") {
    const friendly: Record<string, string> = {
      unaudited_client_can_only_post_to_private_accounts: "O app do TikTok ainda não passou na auditoria: só publica em conta privada. Use o modo rascunho ou espere a aprovação.",
      spam_risk_too_many_posts: "O TikTok bloqueou por limite de posts do dia nesta conta.",
      spam_risk_too_many_pending_share: "Há rascunhos demais esperando no app da conta (limite de 5 por dia).",
      access_token_invalid: "O acesso do TikTok expirou. Conecte a conta de novo.",
      scope_not_authorized: "A conta não autorizou este tipo de publicação. Conecte de novo aceitando todas as permissões.",
      url_ownership_unverified: "O endereço dos arquivos ainda não foi verificado no TikTok for Developers.",
      file_format_check_failed: "O TikTok recusou o formato do arquivo.",
      picture_size_check_failed: "O TikTok recusou o tamanho da foto.",
      privacy_level_option_mismatch: "A privacidade escolhida não está liberada para esta conta.",
    }
    throw new Error(`${friendly[code] || `${context}: ${res.error.message || code}`}`)
  }
  return res
}

async function init(p: TikTokPublication, api: TikTokApi, token: string, privacy: string): Promise<string> {
  const opts = p.options?.tiktok || {}
  const caption = p.caption || ""
  const direct = opts.mode === "direto"
  const first = p.media[0]

  if (p.format === "reels") {
    const source_info = { source: "PULL_FROM_URL", video_url: first.url }
    const res = direct
      ? await api("POST", "/v2/post/publish/video/init/", {
          post_info: { title: caption, privacy_level: privacy, disable_comment: !!opts.disable_comment },
          source_info,
        }, token)
      : await api("POST", "/v2/post/publish/inbox/video/init/", { source_info }, token)
    return String(assertOk(res, "Falha ao enviar o vídeo ao TikTok").data?.publish_id)
  }

  const res = await api("POST", "/v2/post/publish/content/init/", {
    post_info: {
      title: photoTitle(caption),
      description: caption,
      ...(direct ? { privacy_level: privacy, disable_comment: !!opts.disable_comment, auto_add_music: opts.auto_add_music !== false } : {}),
    },
    source_info: { source: "PULL_FROM_URL", photo_cover_index: 0, photo_images: p.media.map((m) => m.url) },
    post_mode: direct ? "DIRECT_POST" : "MEDIA_UPLOAD",
    media_type: "PHOTO",
  }, token)
  return String(assertOk(res, "Falha ao enviar as fotos ao TikTok").data?.publish_id)
}

/** Privacidade aceita pela conta: a pedida, se liberada; senão a mais restrita que existir. */
export function pickPrivacy(wanted: string | undefined, allowed: string[]): string {
  if (wanted && allowed.includes(wanted)) return wanted
  if (allowed.includes(TIKTOK_SELF_ONLY)) return TIKTOK_SELF_ONLY
  if (allowed.length) return allowed[0]
  return TIKTOK_SELF_ONLY
}

export interface TikTokDeps {
  api: TikTokApi
  accessToken: () => Promise<string>
  /** @ da conta, para montar o link do post (opcional) */
  username?: string | null
}

const MAX_PROCESSING_MS = 30 * 60 * 1000

/** Anda a publicação o quanto der; o que faltar fica para a próxima rodada. */
export async function advanceTikTok(
  p: TikTokPublication,
  deps: TikTokDeps,
  save: (patch: Patch) => Promise<void>,
): Promise<"published" | "processing" | "failed"> {
  const state: any = { ...(p.publish_state || {}) }
  const opts = p.options?.tiktok || {}
  const direct = opts.mode === "direto"

  try {
    if (state.step === "sending") {
      // A rodada anterior parou no envio: não dá para saber se o TikTok recebeu. Nunca repetir sozinho.
      throw new Error("O envio ao TikTok foi interrompido. Confira o app do TikTok antes de reagendar.")
    }
    const token = await deps.accessToken()

    if (!state.publish_id) {
      const invalid = validateForTikTok(p)
      if (invalid) throw new Error(invalid)

      let privacy = TIKTOK_SELF_ONLY
      if (direct) {
        // Obrigatório antes de cada post direto: quais privacidades a conta aceita agora
        const info = assertOk(await deps.api("POST", "/v2/post/publish/creator_info/query/", {}, token), "Falha ao consultar a conta no TikTok")
        privacy = pickPrivacy(opts.privacy, info.data?.privacy_level_options || [])
      }
      await save({ status: "publicando", publish_state: { step: "sending", started_at: new Date().toISOString() }, error_message: null })
      const publish_id = await init(p, deps.api, token, privacy)
      if (!publish_id || publish_id === "undefined") throw new Error("O TikTok não devolveu o código do envio.")
      state.publish_id = publish_id
      state.started_at = new Date().toISOString()
      delete state.step
      await save({ status: "publicando", publish_state: { publish_id, started_at: state.started_at }, error_message: null })
    }

    const res = assertOk(await deps.api("POST", "/v2/post/publish/status/fetch/", { publish_id: state.publish_id }, token), "Falha ao consultar o envio no TikTok")
    const status: string = res.data?.status
    if (status === "FAILED") throw new Error(`O TikTok recusou: ${res.data?.fail_reason || "motivo não informado"}`)

    const done = direct ? status === "PUBLISH_COMPLETE" : status === "SEND_TO_USER_INBOX" || status === "PUBLISH_COMPLETE"
    if (!done) {
      if (state.started_at && Date.now() - new Date(state.started_at).getTime() > MAX_PROCESSING_MS) {
        throw new Error("O TikTok não terminou de processar a mídia em 30 minutos.")
      }
      return "processing"
    }

    const postId = (res.data?.publicaly_available_post_id || res.data?.publicly_available_post_id || [])[0]
    await save({
      status: "publicada",
      publish_state: null,
      external_id: String(postId || state.publish_id),
      post_url: postId && deps.username ? `https://www.tiktok.com/@${deps.username}/video/${postId}` : undefined,
      published_at: new Date().toISOString(),
      error_message: null,
    })
    return "published"
  } catch (e: any) {
    await save({ status: "falhou", publish_state: null, error_message: failure(e, "Erro no TikTok").message.slice(0, 500) })
    return "failed"
  }
}
