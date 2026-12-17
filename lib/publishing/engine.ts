// Passo a passo da publicação no Instagram (Graph API).
// Sem acesso a banco nem a rede: quem chama entrega o `graph` e o `save`, o que permite testar tudo.
//
// O Instagram publica em duas etapas: cria um "container" com o link da mídia, espera o
// processamento terminar (vídeo pode levar minutos) e só então publica. Cada chamada de
// `advancePublication` anda o quanto der; o resto fica para a próxima rodada.

import { createHmac, timingSafeEqual } from "node:crypto"

export type Graph = (
  method: "GET" | "POST",
  path: string,
  params: Record<string, string>,
) => Promise<any>

export interface PublishState {
  step?: "children" | "container" | "publishing" | "sending"
  children?: string[]
  container?: string
  /** TikTok: código do envio, para consultar o andamento */
  publish_id?: string
  started_at?: string
  lock_until?: string | null
}

/** Perfis que vão junto: convite de collab e marcações (só o @, sem a arroba). */
export interface PublicationOptions {
  collaborators?: string[]
  user_tags?: string[]
  /** Só para platform "tiktok": rascunho ou direto, privacidade etc. */
  tiktok?: import("./tiktok").TikTokOptions
}

// Na imagem o Instagram exige a posição de cada marcação: distribui na parte de baixo
function userTags(names: string[], withPosition: boolean): string {
  return JSON.stringify(
    names.map((username, i) => ({
      username,
      ...(withPosition ? { x: Number(((i + 1) / (names.length + 1)).toFixed(3)), y: 0.8 } : {}),
    })),
  )
}

export interface EnginePublication {
  id: string
  client_id: string | null
  instagram_account_id: string | null
  /** Rede de destino. Ausente = instagram (agendamentos antigos). */
  platform?: "instagram" | "tiktok"
  tiktok_account_id?: string | null
  format: "reels" | "imagem" | "carrossel" | "story"
  caption: string | null
  media: { url: string; type: "video" | "image" }[]
  cover_url: string | null
  scheduled_at: string | null
  publish_state: PublishState | null
  options?: PublicationOptions | null
}

export interface Patch {
  status?: "publicando" | "publicada" | "falhou"
  publish_state?: PublishState | null
  external_id?: string
  post_url?: string
  published_at?: string
  error_message?: string | null
}

const MAX_PROCESSING_MS = 30 * 60 * 1000

export function validateForInstagram(p: {
  instagram_account_id?: string | null
  format: EnginePublication["format"]
  media: EnginePublication["media"]
  caption?: string | null
  options?: PublicationOptions | null
}): string | null {
  const collaborators = p.options?.collaborators || []
  const tags = p.options?.user_tags || []
  if ([...collaborators, ...tags].some((n) => !/^[a-z0-9._]{1,30}$/i.test(n))) return "Confira os @: use só letras, números, ponto e sublinhado."
  if (collaborators.length && p.format === "story") return "Story não aceita collab. Use a marcação de perfil."
  if (collaborators.length > 3) return "O Instagram aceita no máximo 3 perfis em collab."
  if (tags.length > 20) return "Marque no máximo 20 perfis."
  if (tags.length && p.format === "carrossel" && !p.media.some((m) => m.type === "image")) return "No carrossel, a marcação vai na primeira imagem: inclua ao menos uma."
  if (!p.instagram_account_id) return "Escolha uma conta de Instagram com ID cadastrado no cliente."
  if (!p.media.length) return "Adicione o vídeo/imagem antes de agendar."
  if (p.media.some((m) => !/^https:\/\//i.test(m.url))) return "A mídia precisa ter um link público https."
  if (p.format === "reels" && (p.media.length !== 1 || p.media[0].type !== "video")) return "Reels aceita exatamente um vídeo."
  if (p.format === "imagem" && (p.media.length !== 1 || p.media[0].type !== "image")) return "O formato Imagem aceita exatamente uma imagem."
  if (p.format === "story" && p.media.length !== 1) return "Story aceita um arquivo por publicação."
  if (p.format === "carrossel" && (p.media.length < 2 || p.media.length > 10)) return "Carrossel precisa de 2 a 10 arquivos."
  if (p.media.some((m) => m.type === "image" && !/\.jpe?g(\?|$)/i.test(m.url))) return "O Instagram só aceita imagem JPG. Envie a imagem de novo por aqui."
  if ((p.caption || "").length > 2200) return "A legenda passou de 2.200 caracteres."
  return null
}

// Assinatura do agendamento. A tabela aceita escrita com a chave pública do Supabase, então só
// publicamos o que o próprio site (que tem o segredo) agendou, exatamente como foi agendado.
export function signPublication(p: Omit<EnginePublication, "publish_state">, secret: string): string {
  const data = JSON.stringify([
    p.id,
    p.client_id,
    p.instagram_account_id,
    p.format,
    p.caption || "",
    p.media.map((m) => [m.url, m.type]),
    p.cover_url || "",
    p.scheduled_at ? new Date(p.scheduled_at).getTime() : 0,
    // só entra quando existe, para não invalidar o que já estava agendado
    ...(p.options?.collaborators?.length || p.options?.user_tags?.length
      ? [[p.options.collaborators || [], p.options.user_tags || []]]
      : []),
    ...(p.platform === "tiktok" ? [["tiktok", p.tiktok_account_id || "", p.options?.tiktok || {}]] : []),
  ])
  return createHmac("sha256", secret).update(data).digest("hex")
}

export function signatureMatches(p: Omit<EnginePublication, "publish_state">, signature: string | null, secret: string): boolean {
  if (!signature) return false
  const a = Buffer.from(signature)
  const b = Buffer.from(signPublication(p, secret))
  return a.length === b.length && timingSafeEqual(a, b)
}

function mediaParams(m: { url: string; type: "video" | "image" }): Record<string, string> {
  return m.type === "video" ? { video_url: m.url } : { image_url: m.url }
}

async function createContainers(p: EnginePublication, graph: Graph): Promise<PublishState> {
  const path = `${p.instagram_account_id}/media`
  const started_at = new Date().toISOString()
  const caption = p.caption || ""
  const first = p.media[0]
  const tags = p.options?.user_tags || []
  const collab: Record<string, string> = p.options?.collaborators?.length
    ? { collaborators: JSON.stringify(p.options.collaborators) }
    : {}

  if (p.format === "carrossel") {
    const tagged = tags.length ? p.media.findIndex((m) => m.type === "image") : -1
    const children: string[] = []
    for (const [index, m] of p.media.entries()) {
      const r = await graph("POST", path, {
        ...mediaParams(m),
        ...(m.type === "video" ? { media_type: "VIDEO" } : {}),
        is_carousel_item: "true",
        ...(index === tagged ? { user_tags: userTags(tags, true) } : {}),
      })
      children.push(String(r.id))
    }
    return { step: "children", children, started_at }
  }

  let params: Record<string, string>
  if (p.format === "reels") {
    params = { media_type: "REELS", video_url: first.url, caption, share_to_feed: "true" }
    if (p.cover_url) params.cover_url = p.cover_url
  } else if (p.format === "story") {
    params = { media_type: "STORIES", ...mediaParams(first) }
  } else {
    params = { image_url: first.url, caption }
  }
  if (tags.length) params.user_tags = userTags(tags, p.format !== "reels" && first.type === "image")
  if (p.format !== "story") Object.assign(params, collab)
  const r = await graph("POST", path, params)
  return { step: "container", container: String(r.id), started_at }
}

async function containerStatus(id: string, graph: Graph): Promise<"ready" | "processing"> {
  const r = await graph("GET", id, { fields: "status_code,status" })
  if (r.status_code === "FINISHED") return "ready"
  if (r.status_code === "ERROR" || r.status_code === "EXPIRED") {
    throw new Error(`O Instagram recusou a mídia: ${r.status || r.status_code}`)
  }
  if (r.status_code === "PUBLISHED") throw new Error("Esta mídia já consta como publicada. Confira o perfil antes de reagendar.")
  return "processing"
}

/** Anda a publicação o quanto der. `save` grava cada avanço antes do passo seguinte. */
export async function advancePublication(
  p: EnginePublication,
  graph: Graph,
  save: (patch: Patch) => Promise<void>,
): Promise<"published" | "processing" | "failed"> {
  let state: PublishState = { ...(p.publish_state || {}) }
  const persist = async (next: PublishState) => {
    state = next
    await save({ status: "publicando", publish_state: next, error_message: null })
  }

  try {
    if (state.step === "publishing") {
      // A rodada anterior parou no meio do envio: não dá para saber se saiu. Nunca repetir sozinho.
      throw new Error("A publicação foi interrompida no envio. Confira o perfil no Instagram antes de reagendar.")
    }
    if (!state.step) {
      const invalid = validateForInstagram(p)
      if (invalid) throw new Error(invalid)
      await persist({ ...state, ...(await createContainers(p, graph)) })
    }

    const expired = state.started_at && Date.now() - new Date(state.started_at).getTime() > MAX_PROCESSING_MS
    const wait = () => {
      if (expired) throw new Error("O Instagram não terminou de processar a mídia em 30 minutos.")
      return "processing" as const
    }

    if (state.step === "children") {
      for (const child of state.children || []) {
        if ((await containerStatus(child, graph)) !== "ready") return wait()
      }
      const r = await graph("POST", `${p.instagram_account_id}/media`, {
        media_type: "CAROUSEL",
        children: (state.children || []).join(","),
        caption: p.caption || "",
        ...(p.options?.collaborators?.length ? { collaborators: JSON.stringify(p.options.collaborators) } : {}),
      })
      await persist({ ...state, step: "container", container: String(r.id) })
    }

    if ((await containerStatus(state.container!, graph)) !== "ready") return wait()

    await persist({ ...state, step: "publishing" })
    const published = await graph("POST", `${p.instagram_account_id}/media_publish`, { creation_id: state.container! })
    const mediaId = String(published.id)

    let post_url: string | undefined
    try {
      post_url = (await graph("GET", mediaId, { fields: "permalink" })).permalink
    } catch {
      // o post já saiu; sem o link não é falha
    }
    await save({
      status: "publicada",
      publish_state: null,
      external_id: mediaId,
      post_url,
      published_at: new Date().toISOString(),
      error_message: null,
    })
    return "published"
  } catch (e: any) {
    await save({ status: "falhou", publish_state: null, error_message: String(e?.message || e).slice(0, 500) })
    return "failed"
  }
}
